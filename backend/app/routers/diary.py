from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.database import get_db
from app.models import DiaryEntry, User
from app.schemas import DiaryEntryResponse, DiaryEntryUpsert

router = APIRouter(prefix="/diary", tags=["diary"])


@router.get("", response_model=list[DiaryEntryResponse])
def list_diary_entries(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return (
        db.query(DiaryEntry)
        .filter(DiaryEntry.owner_id == current_user.id)
        .order_by(DiaryEntry.entry_date.desc())
        .all()
    )


@router.get("/{entry_date}", response_model=DiaryEntryResponse)
def get_diary_entry(
    entry_date: date,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    entry = (
        db.query(DiaryEntry)
        .filter(DiaryEntry.owner_id == current_user.id, DiaryEntry.entry_date == entry_date)
        .first()
    )
    if not entry:
        raise HTTPException(status_code=404, detail="Diary entry not found")
    return entry


@router.put("/{entry_date}", response_model=DiaryEntryResponse)
def save_diary_entry(
    entry_date: date,
    payload: DiaryEntryUpsert,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    entry = (
        db.query(DiaryEntry)
        .filter(DiaryEntry.owner_id == current_user.id, DiaryEntry.entry_date == entry_date)
        .first()
    )
    if entry:
        entry.title = payload.title.strip()
        entry.content = payload.content
    else:
        entry = DiaryEntry(
            owner_id=current_user.id,
            entry_date=entry_date,
            title=payload.title.strip(),
            content=payload.content,
        )
        db.add(entry)
    db.commit()
    db.refresh(entry)
    return entry


@router.delete("/{entry_date}", status_code=status.HTTP_204_NO_CONTENT)
def delete_diary_entry(
    entry_date: date,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    entry = (
        db.query(DiaryEntry)
        .filter(DiaryEntry.owner_id == current_user.id, DiaryEntry.entry_date == entry_date)
        .first()
    )
    if not entry:
        raise HTTPException(status_code=404, detail="Diary entry not found")
    db.delete(entry)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
