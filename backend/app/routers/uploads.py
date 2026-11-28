import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, UploadFile

from app.auth import get_current_user
from app.models import User

router = APIRouter(prefix="/uploads", tags=["uploads"])
UPLOAD_DIR = Path("uploads")
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
MAX_UPLOAD_SIZE = 10 * 1024 * 1024
ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp", "audio/mpeg", "video/mp4"}


@router.post("")
async def upload_file(
    file: UploadFile,
    current_user: User = Depends(get_current_user),
):
    if file.content_type not in ALLOWED_TYPES:
        raise HTTPException(status_code=415, detail="Unsupported file type")

    suffix = Path(file.filename or "").suffix.lower()
    filename = f"{current_user.id}-{uuid.uuid4().hex}{suffix}"
    destination = UPLOAD_DIR / filename
    size = 0
    with destination.open("wb") as output:
        while chunk := await file.read(1024 * 1024):
            size += len(chunk)
            if size > MAX_UPLOAD_SIZE:
                destination.unlink(missing_ok=True)
                raise HTTPException(status_code=413, detail="File exceeds 10 MB limit")
            output.write(chunk)

    return {"url": f"/uploads/{filename}", "filename": filename, "size": size, "content_type": file.content_type}
