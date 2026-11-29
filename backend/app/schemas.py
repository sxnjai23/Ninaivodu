from datetime import date, datetime, time
from typing import Any

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

ALLOWED_STREAK_EMOJIS = frozenset(
    {"🔥", "⭐", "❤️", "🌿", "💎", "🌙", "☀️", "⚡", "🎯", "🌸"}
)


class UserCreate(BaseModel):
    email: EmailStr
    display_name: str = Field(min_length=1, max_length=30)
    password: str = Field(min_length=8, max_length=128)

    @field_validator("display_name", mode="before")
    @classmethod
    def trim_display_name(cls, value: Any) -> Any:
        return value.strip() if isinstance(value, str) else value


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class EmailVerificationRequest(BaseModel):
    email: EmailStr
    code: str = Field(pattern=r"^\d{6}$")


class EmailVerificationResend(BaseModel):
    email: EmailStr


class PasswordResetConfirm(BaseModel):
    email: EmailStr
    code: str = Field(pattern=r"^\d{6}$")
    new_password: str = Field(min_length=8, max_length=128)


class UserUpdate(BaseModel):
    display_name: str | None = Field(default=None, min_length=1, max_length=150)
    bio: str | None = Field(default=None, max_length=1000)
    avatar_url: str | None = Field(default=None, max_length=500)

    @field_validator("display_name", mode="before")
    @classmethod
    def trim_display_name(cls, value: Any) -> Any:
        return value.strip() if isinstance(value, str) else value


class UserPreferencesUpdate(BaseModel):
    dark_theme: bool | None = None
    streak_emoji: str | None = Field(default=None, min_length=1, max_length=8)

    @field_validator("streak_emoji", mode="before")
    @classmethod
    def trim_streak_emoji(cls, value: Any) -> Any:
        return value.strip() if isinstance(value, str) else value

    @field_validator("streak_emoji")
    @classmethod
    def validate_streak_emoji(cls, value: str | None) -> str | None:
        if value is not None and value not in ALLOWED_STREAK_EMOJIS:
            raise ValueError("Choose a streak icon from the available options.")
        return value


class UserPreferencesResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    dark_theme: bool
    streak_emoji: str


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: EmailStr
    username: str
    display_name: str
    bio: str | None = None
    avatar_url: str | None = None
    created_at: datetime


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class MemoryCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    content: str = Field(min_length=1)
    media_url: str | None = Field(default=None, max_length=500)
    tags: list[str] = Field(default_factory=list)
    is_private: bool = True


class MemoryUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    content: str | None = Field(default=None, min_length=1)
    media_url: str | None = Field(default=None, max_length=500)
    tags: list[str] | None = None
    is_private: bool | None = None


class MemoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    owner_id: int
    title: str
    content: str
    media_url: str | None = None
    tags: list[str] = Field(default_factory=list)
    is_private: bool
    created_at: datetime
    updated_at: datetime


class NotificationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    body: str
    type: str
    is_read: bool
    created_at: datetime


class TaskCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    due_date: date
    due_time: time | None = None
    color: str = Field(default="mint", pattern="^(mint|blue|violet|peach)$")


class TaskUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    due_date: date | None = None
    due_time: time | None = None
    completed: bool | None = None
    color: str | None = Field(default=None, pattern="^(mint|blue|violet|peach)$")


class TaskResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    due_date: date
    due_time: time | None
    completed: bool
    color: str
    created_at: datetime
    updated_at: datetime


class DiaryEntryUpsert(BaseModel):
    title: str = Field(default="", max_length=200)
    content: str = Field(min_length=1, max_length=50000)

    @field_validator("content")
    @classmethod
    def content_must_not_be_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Diary content cannot be blank")
        return value


class DiaryEntryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    entry_date: date
    title: str
    content: str
    created_at: datetime
    updated_at: datetime


class DrawingPoint(BaseModel):
    x: float = Field(ge=0, le=1)
    y: float = Field(ge=0, le=1)


class DrawingStroke(BaseModel):
    points: list[DrawingPoint] = Field(min_length=1, max_length=5000)
    color: str = Field(default="#20211f", pattern=r"^#[0-9a-fA-F]{6}$")
    width: float = Field(default=0.012, ge=0.001, le=0.1)


class NoteTextItem(BaseModel):
    text: str = Field(min_length=1, max_length=500)
    x: float = Field(ge=0, le=1)
    y: float = Field(ge=0, le=1)
    font_size: float = Field(default=0.06, ge=0.02, le=0.15)
    color: str = Field(default="#20211f", pattern=r"^#[0-9a-fA-F]{6}$")


class NoteCreate(BaseModel):
    title: str = Field(default="Untitled note", max_length=200)
    content: str = Field(default="", max_length=100000)
    drawing: list[DrawingStroke] = Field(default_factory=list, max_length=500)
    text_items: list[NoteTextItem] = Field(default_factory=list, max_length=500)


class NoteUpdate(BaseModel):
    title: str | None = Field(default=None, max_length=200)
    content: str | None = Field(default=None, max_length=100000)
    drawing: list[DrawingStroke] | None = Field(default=None, max_length=500)
    text_items: list[NoteTextItem] | None = Field(default=None, max_length=500)


class NoteResponse(BaseModel):
    id: int
    title: str
    content: str
    drawing: list[DrawingStroke]
    text_items: list[NoteTextItem]
    created_at: datetime
    updated_at: datetime
