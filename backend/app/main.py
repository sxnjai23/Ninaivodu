from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.config import settings
from app.database import Base, engine
from app.routers import diary, memories, notes, notifications, tasks, uploads, users

Base.metadata.create_all(bind=engine)

app = FastAPI(title=settings.app_name, version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory="uploads"), name="uploads")
app.mount("/avatar", StaticFiles(directory=str(users.AVATAR_DIR)), name="avatar")
app.include_router(users.router)
app.include_router(tasks.router)
app.include_router(diary.router)
app.include_router(memories.router)
app.include_router(notes.router)
app.include_router(notifications.router)
app.include_router(uploads.router)


@app.get("/health")
def health():
    return {"status": "ok"}
