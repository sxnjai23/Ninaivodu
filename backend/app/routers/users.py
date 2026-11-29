import hashlib
import hmac
import io
import logging
import re
import secrets
import time
import uuid
import warnings
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.auth import create_access_token, get_current_user, hash_password, verify_password
from app.config import settings
from app.database import get_db
from app.email import EmailDeliveryError, send_password_reset_email, send_verification_email
from app.models import EmailVerification, PasswordReset, User, UserPreference
from app.schemas import (
    EmailVerificationRequest,
    EmailVerificationResend,
    PasswordResetConfirm,
    Token,
    UserCreate,
    UserLogin,
    UserPreferencesResponse,
    UserPreferencesUpdate,
    UserResponse,
    UserUpdate,
)

router = APIRouter(prefix="/auth", tags=["auth"])

logger = logging.getLogger(__name__)
AVATAR_DIR = Path(__file__).resolve().parents[2] / "avatar"
AVATAR_DIR.mkdir(parents=True, exist_ok=True)
MAX_AVATAR_UPLOAD_BYTES = 5 * 1024 * 1024
MAX_AVATAR_DIMENSION = 4096
MAX_AVATAR_PIXELS = 16_000_000
AVATAR_SIZE = (512, 512)
ALLOWED_AVATAR_FORMATS = {"JPEG", "PNG", "WEBP"}

OTP_EXPIRY_SECONDS = 10 * 60
OTP_RESEND_COOLDOWN_SECONDS = 60
OTP_MAX_ATTEMPTS = 5
PASSWORD_RESET_MESSAGE = "If an account exists for this email, password reset instructions will arrive shortly."


def normalize_avatar(content: bytes) -> bytes:
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(content)) as image:
                if image.format not in ALLOWED_AVATAR_FORMATS:
                    raise HTTPException(
                        status_code=415,
                        detail="Upload a JPEG, PNG, or WebP image.",
                    )
                if (
                    image.width > MAX_AVATAR_DIMENSION
                    or image.height > MAX_AVATAR_DIMENSION
                    or image.width * image.height > MAX_AVATAR_PIXELS
                ):
                    raise HTTPException(status_code=413, detail="Image dimensions are too large.")
                image.verify()

            with Image.open(io.BytesIO(content)) as image:
                image = ImageOps.exif_transpose(image)
                image.thumbnail(AVATAR_SIZE, Image.Resampling.LANCZOS)
                output = io.BytesIO()
                image.convert("RGBA").save(output, format="WEBP", quality=85, method=6)
                return output.getvalue()
    except HTTPException:
        raise
    except (Image.DecompressionBombError, Image.DecompressionBombWarning) as error:
        raise HTTPException(status_code=413, detail="Image dimensions are too large.") from error
    except (UnidentifiedImageError, OSError, ValueError) as error:
        raise HTTPException(
            status_code=415,
            detail="Upload a valid JPEG, PNG, or WebP image.",
        ) from error


def remove_stored_avatar(user_id: int, avatar_url: str | None) -> None:
    if not avatar_url:
        return
    filename = Path(avatar_url).name
    if not re.fullmatch(rf"{user_id}-[0-9a-f]{{32}}\.webp", filename):
        return
    try:
        (AVATAR_DIR / filename).unlink(missing_ok=True)
    except OSError as error:
        logger.error("Could not remove an obsolete avatar (%s)", type(error).__name__)


def hash_verification_code(email: str, code: str) -> str:
    message = f"{email}:{code}".encode()
    return hmac.new(settings.jwt_secret_key.encode(), message, hashlib.sha256).hexdigest()


def deliver_verification_code(email: str, code: str, db: Session) -> None:
    try:
        send_verification_email(email, code)
    except EmailDeliveryError as error:
        db.rollback()
        raise HTTPException(status_code=503, detail=str(error)) from error


def deliver_password_reset_code(email: str, code: str, db: Session) -> None:
    try:
        send_password_reset_email(email, code)
    except EmailDeliveryError as error:
        db.rollback()
        logger.error("Password reset email could not be delivered (%s)", type(error).__name__)


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(payload: UserCreate, db: Session = Depends(get_db)):
    email = str(payload.email).lower()
    existing = db.query(User).filter(func.lower(User.email) == email).first()
    if existing:
        raise HTTPException(status_code=409, detail="Email is already registered")

    user = User(
        email=email,
        username=f"user_{secrets.token_hex(16)}",
        display_name=payload.display_name,
        hashed_password=hash_password(payload.password),
    )
    db.add(user)
    try:
        db.flush()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(status_code=409, detail="Email is already registered") from error

    now = int(time.time())
    code = f"{secrets.randbelow(1_000_000):06d}"
    db.add(
        EmailVerification(
            user_id=user.id,
            code_hash=hash_verification_code(email, code),
            expires_at=now + OTP_EXPIRY_SECONDS,
            sent_at=now,
        )
    )
    deliver_verification_code(email, code, db)
    db.commit()
    return {"message": "Verification code sent to your email."}


@router.post("/verify-email")
def verify_email(payload: EmailVerificationRequest, db: Session = Depends(get_db)):
    email = str(payload.email).lower()
    user = db.query(User).filter(User.email == email).first()
    verification = db.get(EmailVerification, user.id) if user else None
    if not verification:
        raise HTTPException(status_code=400, detail="Invalid or expired verification code")

    now = int(time.time())
    if verification.expires_at <= now:
        raise HTTPException(status_code=400, detail="Verification code expired. Request a new one.")
    if verification.failed_attempts >= OTP_MAX_ATTEMPTS:
        raise HTTPException(status_code=429, detail="Too many incorrect codes. Request a new one.")

    expected_hash = hash_verification_code(email, payload.code)
    if not hmac.compare_digest(verification.code_hash, expected_hash):
        verification.failed_attempts += 1
        db.commit()
        raise HTTPException(status_code=400, detail="Invalid or expired verification code")

    db.delete(verification)
    db.commit()
    return {"message": "Email verified. You can now sign in."}


@router.post("/resend-verification")
def resend_verification(payload: EmailVerificationResend, db: Session = Depends(get_db)):
    email = str(payload.email).lower()
    user = db.query(User).filter(User.email == email).first()
    verification = db.get(EmailVerification, user.id) if user else None
    if not verification:
        return {"message": "If your account needs verification, a code will be sent."}

    now = int(time.time())
    if now - verification.sent_at < OTP_RESEND_COOLDOWN_SECONDS:
        raise HTTPException(status_code=429, detail="Please wait before requesting another code.")

    code = f"{secrets.randbelow(1_000_000):06d}"
    verification.code_hash = hash_verification_code(email, code)
    verification.expires_at = now + OTP_EXPIRY_SECONDS
    verification.sent_at = now
    verification.failed_attempts = 0
    deliver_verification_code(email, code, db)
    db.commit()
    return {"message": "If your account needs verification, a code will be sent."}


@router.post("/forgot-password")
def forgot_password(payload: EmailVerificationResend, db: Session = Depends(get_db)):
    email = str(payload.email).lower()
    user = db.query(User).filter(func.lower(User.email) == email).first()
    if not user or db.get(EmailVerification, user.id):
        return {"message": PASSWORD_RESET_MESSAGE}

    now = int(time.time())
    reset = db.get(PasswordReset, user.id)
    if reset and now - reset.sent_at < OTP_RESEND_COOLDOWN_SECONDS:
        return {"message": PASSWORD_RESET_MESSAGE}

    code = f"{secrets.randbelow(1_000_000):06d}"
    if not reset:
        reset = PasswordReset(user_id=user.id)
        db.add(reset)
    reset.code_hash = hash_verification_code(email, code)
    reset.expires_at = now + OTP_EXPIRY_SECONDS
    reset.sent_at = now
    reset.failed_attempts = 0
    db.flush()
    deliver_password_reset_code(email, code, db)
    db.commit()
    return {"message": PASSWORD_RESET_MESSAGE}


@router.post("/reset-password")
def reset_password(payload: PasswordResetConfirm, db: Session = Depends(get_db)):
    email = str(payload.email).lower()
    user = db.query(User).filter(func.lower(User.email) == email).first()
    reset = db.get(PasswordReset, user.id) if user else None
    if not reset:
        raise HTTPException(status_code=400, detail="Invalid or expired reset code.")

    now = int(time.time())
    if reset.expires_at <= now:
        db.delete(reset)
        db.commit()
        raise HTTPException(status_code=400, detail="Reset code expired. Request a new one.")
    if reset.failed_attempts >= OTP_MAX_ATTEMPTS:
        raise HTTPException(status_code=429, detail="Too many incorrect codes. Request a new one.")

    expected_hash = hash_verification_code(email, payload.code)
    if not hmac.compare_digest(reset.code_hash, expected_hash):
        reset.failed_attempts += 1
        db.commit()
        raise HTTPException(status_code=400, detail="Invalid or expired reset code.")

    user.hashed_password = hash_password(payload.new_password)
    db.delete(reset)
    db.commit()
    return {"message": "Password updated. You can now sign in."}


@router.post("/login", response_model=Token)
def login(payload: UserLogin, db: Session = Depends(get_db)):
    user = db.query(User).filter(func.lower(User.email) == str(payload.email).lower()).first()
    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Incorrect email or password")
    if db.get(EmailVerification, user.id):
        raise HTTPException(status_code=403, detail="Please verify your email before signing in.")
    return Token(access_token=create_access_token(user.id))


@router.get("/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    return current_user


@router.patch("/me", response_model=UserResponse)
def update_me(
    payload: UserUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(current_user, field, value)
    db.commit()
    db.refresh(current_user)
    return current_user


@router.post("/me/avatar", response_model=UserResponse)
async def upload_my_avatar(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    content = await file.read(MAX_AVATAR_UPLOAD_BYTES + 1)
    if len(content) > MAX_AVATAR_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Avatar image must be 5 MB or smaller.")
    if not content:
        raise HTTPException(status_code=400, detail="Choose an image to upload.")

    normalized = normalize_avatar(content)
    filename = f"{current_user.id}-{uuid.uuid4().hex}.webp"
    new_avatar_url = f"/avatar/{filename}"
    AVATAR_DIR.mkdir(parents=True, exist_ok=True)
    destination = AVATAR_DIR / filename
    destination.write_bytes(normalized)
    previous_avatar_url = current_user.avatar_url
    current_user.avatar_url = new_avatar_url
    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        remove_stored_avatar(current_user.id, new_avatar_url)
        raise
    db.refresh(current_user)
    remove_stored_avatar(current_user.id, previous_avatar_url)
    return current_user


@router.delete("/me/avatar", response_model=UserResponse)
def delete_my_avatar(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    previous_avatar_url = current_user.avatar_url
    current_user.avatar_url = None
    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise
    db.refresh(current_user)
    remove_stored_avatar(current_user.id, previous_avatar_url)
    return current_user


@router.get("/me/preferences", response_model=UserPreferencesResponse)
def get_my_preferences(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    preferences = db.get(UserPreference, current_user.id)
    if not preferences:
        return UserPreferencesResponse(dark_theme=False, streak_emoji="🔥")
    return preferences


@router.patch("/me/preferences", response_model=UserPreferencesResponse)
def update_my_preferences(
    payload: UserPreferencesUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    preferences = db.get(UserPreference, current_user.id)
    if not preferences:
        preferences = UserPreference(user_id=current_user.id)
        db.add(preferences)

    for field, value in payload.model_dump(exclude_unset=True).items():
        if value is not None:
            setattr(preferences, field, value)
    db.commit()
    db.refresh(preferences)
    return preferences
