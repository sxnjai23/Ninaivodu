import json

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.database import get_db
from app.models import Note, User
from app.schemas import NoteCreate, NoteResponse, NoteUpdate

router = APIRouter(prefix="/notes", tags=["notes"])


def note_to_response(note: Note) -> dict:
    canvas_data = json.loads(note.drawing_json)
    if isinstance(canvas_data, list):
        drawing = canvas_data
        text_items = []
    else:
        drawing = canvas_data.get("strokes", [])
        text_items = canvas_data.get("text_items", [])
    return {
        "id": note.id,
        "title": note.title,
        "content": note.content,
        "drawing": drawing,
        "text_items": text_items,
        "created_at": note.created_at,
        "updated_at": note.updated_at,
    }


@router.get("", response_model=list[NoteResponse])
def list_notes(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    notes = (
        db.query(Note)
        .filter(Note.owner_id == current_user.id)
        .order_by(Note.updated_at.desc(), Note.id.desc())
        .all()
    )
    return [note_to_response(note) for note in notes]


@router.post("", response_model=NoteResponse, status_code=status.HTTP_201_CREATED)
def create_note(
    payload: NoteCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    note = Note(
        owner_id=current_user.id,
        title=payload.title,
        content=payload.content,
        drawing_json=json.dumps(
            {
                "strokes": [stroke.model_dump() for stroke in payload.drawing],
                "text_items": [item.model_dump() for item in payload.text_items],
            },
            separators=(",", ":"),
        ),
    )
    db.add(note)
    db.commit()
    db.refresh(note)
    return note_to_response(note)


@router.get("/{note_id}", response_model=NoteResponse)
def get_note(
    note_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    note = db.query(Note).filter(Note.id == note_id, Note.owner_id == current_user.id).first()
    if not note:
        raise HTTPException(status_code=404, detail="Note not found")
    return note_to_response(note)


@router.patch("/{note_id}", response_model=NoteResponse)
def update_note(
    note_id: int,
    payload: NoteUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    note = db.query(Note).filter(Note.id == note_id, Note.owner_id == current_user.id).first()
    if not note:
        raise HTTPException(status_code=404, detail="Note not found")

    values = payload.model_dump(exclude_unset=True, exclude_none=True)
    if "drawing" in values or "text_items" in values:
        canvas_data = json.loads(note.drawing_json)
        if isinstance(canvas_data, list):
            current_drawing = canvas_data
            current_text_items = []
        else:
            current_drawing = canvas_data.get("strokes", [])
            current_text_items = canvas_data.get("text_items", [])
        drawing = values.pop("drawing", current_drawing)
        text_items = values.pop("text_items", current_text_items)
        values["drawing_json"] = json.dumps(
            {"strokes": drawing, "text_items": text_items},
            separators=(",", ":"),
        )
    for field, value in values.items():
        setattr(note, field, value)
    db.commit()
    db.refresh(note)
    return note_to_response(note)


@router.delete("/{note_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_note(
    note_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    note = db.query(Note).filter(Note.id == note_id, Note.owner_id == current_user.id).first()
    if not note:
        raise HTTPException(status_code=404, detail="Note not found")
    db.delete(note)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
