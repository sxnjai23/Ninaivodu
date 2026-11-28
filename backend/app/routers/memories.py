from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.database import get_db
from app.models import Memory, User
from app.schemas import MemoryCreate, MemoryResponse, MemoryUpdate

router = APIRouter(prefix="/memories", tags=["memories"])


def memory_to_response(memory: Memory) -> dict:
    return {
        **{column.name: getattr(memory, column.name) for column in memory.__table__.columns if column.name != "tags"},
        "tags": memory.tags.split(",") if memory.tags else [],
    }


@router.get("/feed", response_model=list[MemoryResponse])
def feed(
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    memories = (
        db.query(Memory)
        .filter(or_(Memory.owner_id == current_user.id, Memory.is_private.is_(False)))
        .order_by(Memory.created_at.desc())
        .limit(limit)
        .all()
    )
    return [memory_to_response(memory) for memory in memories]


@router.post("", response_model=MemoryResponse, status_code=status.HTTP_201_CREATED)
def create_memory(
    payload: MemoryCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    memory = Memory(
        owner_id=current_user.id,
        title=payload.title,
        content=payload.content,
        media_url=payload.media_url,
        tags=",".join(payload.tags),
        is_private=payload.is_private,
    )
    db.add(memory)
    db.commit()
    db.refresh(memory)
    return memory_to_response(memory)


@router.get("/search", response_model=list[MemoryResponse])
def search_memories(
    q: str = Query(min_length=1),
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    pattern = f"%{q}%"
    memories = (
        db.query(Memory)
        .filter(
            or_(Memory.owner_id == current_user.id, Memory.is_private.is_(False)),
            or_(Memory.title.ilike(pattern), Memory.content.ilike(pattern), Memory.tags.ilike(pattern)),
        )
        .order_by(Memory.created_at.desc())
        .limit(limit)
        .all()
    )
    return [memory_to_response(memory) for memory in memories]


@router.get("/{memory_id}", response_model=MemoryResponse)
def get_memory(
    memory_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    memory = db.get(Memory, memory_id)
    if not memory or (memory.is_private and memory.owner_id != current_user.id):
        raise HTTPException(status_code=404, detail="Memory not found")
    return memory_to_response(memory)


@router.patch("/{memory_id}", response_model=MemoryResponse)
def update_memory(
    memory_id: int,
    payload: MemoryUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    memory = db.get(Memory, memory_id)
    if not memory or memory.owner_id != current_user.id:
        raise HTTPException(status_code=404, detail="Memory not found")
    values = payload.model_dump(exclude_unset=True)
    if "tags" in values:
        values["tags"] = ",".join(values["tags"])
    for field, value in values.items():
        setattr(memory, field, value)
    db.commit()
    db.refresh(memory)
    return memory_to_response(memory)


@router.delete("/{memory_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_memory(
    memory_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    memory = db.get(Memory, memory_id)
    if not memory or memory.owner_id != current_user.id:
        raise HTTPException(status_code=404, detail="Memory not found")
    db.delete(memory)
    db.commit()
