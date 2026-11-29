import hashlib
import hmac
import secrets
import time

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth import create_access_token, get_current_user, hash_password, verify_password
from app.config import settings
from app.database import get_db
from app.email import EmailDeliveryError, send_verification_email
from app.models import EmailVerification, User, UserPreference
from app.schemas import (
    EmailVerificationRequest,
    EmailVerificationResend,
    Token,
    UserCreate,
    UserLogin,
    UserPreferencesResponse,
    UserPreferencesUpdate,
    UserResponse,
    UserUpdate,
)

router = APIRouter(prefix="/auth", tags=["auth"])

OTP_EXPIRY_SECONDS = 10 * 60
OTP_RESEND_COOLDOWN_SECONDS = 60
OTP_MAX_ATTEMPTS = 5


def hash_verification_code(email: str, code: str) -> str:
    message = f"{email}:{code}".encode()
    return hmac.new(settings.jwt_secret_key.encode(), message, hashlib.sha256).hexdigest()


def deliver_verification_code(email: str, code: str, db: Session) -> None:
    try:
        send_verification_email(email, code)
    except EmailDeliveryError as error:
        db.rollback()
        raise HTTPException(status_code=503, detail=str(error)) from error


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(payload: UserCreate, db: Session = Depends(get_db)):
    email = str(payload.email).lower()
    existing = db.query(User).filter(User.email == email).first()
    if existing:
        raise HTTPException(status_code=409, detail="Email is already registered")

    user = User(
        email=email,
        username=f"user_{secrets.token_hex(16)}",
        display_name=payload.display_name,
        hashed_password=hash_password(payload.password),
    )
    db.add(user)
    db.flush()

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


@router.post("/login", response_model=Token)
def login(payload: UserLogin, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == str(payload.email).lower()).first()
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
