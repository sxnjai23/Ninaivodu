from io import BytesIO
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app
from app.routers import users as users_router


@pytest.fixture
def client(monkeypatch):
    test_engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    testing_session = sessionmaker(bind=test_engine, autocommit=False, autoflush=False)
    Base.metadata.create_all(bind=test_engine)
    verification_codes = {}
    monkeypatch.setattr(
        users_router,
        "send_verification_email",
        lambda email, code: verification_codes.__setitem__(email, code),
    )
    password_reset_codes = {}
    monkeypatch.setattr(
        users_router,
        "send_password_reset_email",
        lambda email, code: password_reset_codes.__setitem__(email, code),
    )
    app.state.test_verification_codes = verification_codes
    app.state.test_password_reset_codes = password_reset_codes

    def override_get_db():
        db = testing_session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=test_engine)
    test_engine.dispose()


def register_and_login(client, email="nina@example.com"):
    register = client.post(
        "/auth/register",
        json={
            "email": email,
            "display_name": "Nina",
            "password": "secure-pass",
        },
    )
    assert register.status_code == 201

    code = client.app.state.test_verification_codes[email]
    verified = client.post("/auth/verify-email", json={"email": email, "code": code})
    assert verified.status_code == 200

    login = client.post(
        "/auth/login",
        json={"email": email, "password": "secure-pass"},
    )
    assert login.status_code == 200
    return login.json()["access_token"]


def make_avatar_image():
    image = Image.new("RGB", (800, 400), color=(45, 106, 102))
    content = BytesIO()
    image.save(content, format="PNG")
    return content.getvalue()


def test_profile_avatar_upload_and_remove(client, monkeypatch, tmp_path):
    monkeypatch.setattr(users_router, "AVATAR_DIR", tmp_path)
    token = register_and_login(client, "avatar@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    uploaded = client.post(
        "/auth/me/avatar",
        headers=headers,
        files={"file": ("portrait.png", make_avatar_image(), "image/png")},
    )

    assert uploaded.status_code == 200
    avatar_url = uploaded.json()["avatar_url"]
    assert avatar_url.startswith("/avatar/")
    stored_image = tmp_path / Path(avatar_url).name
    assert stored_image.is_file()
    with Image.open(stored_image) as image:
        assert image.format == "WEBP"
        assert image.size == (512, 256)

    removed = client.delete("/auth/me/avatar", headers=headers)
    assert removed.status_code == 200
    assert removed.json()["avatar_url"] is None
    assert not stored_image.exists()


def test_profile_avatar_rejects_non_image_content(client):
    token = register_and_login(client, "invalid-avatar@example.com")
    response = client.post(
        "/auth/me/avatar",
        headers={"Authorization": f"Bearer {token}"},
        files={"file": ("fake.png", b"not an image", "image/png")},
    )
    assert response.status_code == 415


def test_registration_requires_email_verification(client):
    registration = client.post(
        "/auth/register",
        json={
            "email": "verify@example.com",
            "display_name": "Verify",
            "password": "secure-pass",
        },
    )
    assert registration.status_code == 201

    login = client.post(
        "/auth/login",
        json={"email": "verify@example.com", "password": "secure-pass"},
    )
    assert login.status_code == 403

    code = client.app.state.test_verification_codes["verify@example.com"]
    wrong_code = "000000" if code != "000000" else "000001"
    invalid = client.post(
        "/auth/verify-email",
        json={"email": "verify@example.com", "code": wrong_code},
    )
    assert invalid.status_code == 400

    verified = client.post(
        "/auth/verify-email",
        json={"email": "verify@example.com", "code": code},
    )
    assert verified.status_code == 200

    login = client.post(
        "/auth/login",
        json={"email": "verify@example.com", "password": "secure-pass"},
    )
    assert login.status_code == 200

    reused_code = client.post(
        "/auth/verify-email",
        json={"email": "verify@example.com", "code": code},
    )
    assert reused_code.status_code == 400


def test_registration_name_is_limited_to_30_characters(client):
    accepted = client.post(
        "/auth/register",
        json={
            "email": "thirty@example.com",
            "display_name": "N" * 30,
            "password": "secure-pass",
        },
    )
    assert accepted.status_code == 201

    rejected = client.post(
        "/auth/register",
        json={
            "email": "thirty-one@example.com",
            "display_name": "N" * 31,
            "password": "secure-pass",
        },
    )
    assert rejected.status_code == 422


def test_registration_rejects_duplicate_email_case_insensitively(client):
    registration = client.post(
        "/auth/register",
        json={
            "email": "Same.Email@example.com",
            "display_name": "First",
            "password": "secure-pass",
        },
    )
    assert registration.status_code == 201

    duplicate = client.post(
        "/auth/register",
        json={
            "email": "same.email@EXAMPLE.com",
            "display_name": "Second",
            "password": "another-pass",
        },
    )
    assert duplicate.status_code == 409
    assert len(client.app.state.test_verification_codes) == 1


def test_password_reset_changes_password_and_is_single_use(client):
    email = "reset@example.com"
    register_and_login(client, email)
    request = client.post("/auth/forgot-password", json={"email": email.upper()})
    assert request.status_code == 200
    assert request.json()["message"] == (
        "If an account exists for this email, password reset instructions will arrive shortly."
    )
    code = client.app.state.test_password_reset_codes[email]

    reset = client.post(
        "/auth/reset-password",
        json={"email": email, "code": code, "new_password": "new-secure-pass"},
    )
    assert reset.status_code == 200
    assert reset.json()["message"] == "Password updated. You can now sign in."

    old_password_login = client.post(
        "/auth/login",
        json={"email": email, "password": "secure-pass"},
    )
    assert old_password_login.status_code == 401
    new_password_login = client.post(
        "/auth/login",
        json={"email": email, "password": "new-secure-pass"},
    )
    assert new_password_login.status_code == 200

    reused_code = client.post(
        "/auth/reset-password",
        json={"email": email, "code": code, "new_password": "another-secure-pass"},
    )
    assert reused_code.status_code == 400


def test_forgot_password_does_not_disclose_unknown_email(client):
    unknown_response = client.post(
        "/auth/forgot-password",
        json={"email": "unknown@example.com"},
    )
    register_and_login(client, "known@example.com")
    known_response = client.post(
        "/auth/forgot-password",
        json={"email": "known@example.com"},
    )

    assert unknown_response.status_code == known_response.status_code == 200
    assert unknown_response.json() == known_response.json()


def test_forgot_password_does_not_disclose_email_delivery_failure(client, monkeypatch):
    register_and_login(client, "mail-failure@example.com")

    def fail_delivery(email, code):
        raise users_router.EmailDeliveryError("provider unavailable")

    monkeypatch.setattr(users_router, "send_password_reset_email", fail_delivery)
    response = client.post(
        "/auth/forgot-password",
        json={"email": "mail-failure@example.com"},
    )

    assert response.status_code == 200
    assert response.json() == {
        "message": "If an account exists for this email, password reset instructions will arrive shortly."
    }


def test_verification_code_locks_after_five_incorrect_attempts(client):
    registration = client.post(
        "/auth/register",
        json={
            "email": "locked@example.com",
            "display_name": "Locked",
            "password": "secure-pass",
        },
    )
    assert registration.status_code == 201
    code = client.app.state.test_verification_codes["locked@example.com"]
    wrong_code = "000000" if code != "000000" else "000001"

    for _ in range(5):
        response = client.post(
            "/auth/verify-email",
            json={"email": "locked@example.com", "code": wrong_code},
        )
        assert response.status_code == 400

    locked = client.post(
        "/auth/verify-email",
        json={"email": "locked@example.com", "code": code},
    )
    assert locked.status_code == 429


def test_verification_code_expires(client, monkeypatch):
    class Clock:
        current = 1_000_000

        @classmethod
        def time(cls):
            return cls.current

    monkeypatch.setattr(users_router, "time", Clock)
    registration = client.post(
        "/auth/register",
        json={
            "email": "expired@example.com",
            "display_name": "Expired",
            "password": "secure-pass",
        },
    )
    assert registration.status_code == 201
    code = client.app.state.test_verification_codes["expired@example.com"]

    Clock.current += users_router.OTP_EXPIRY_SECONDS
    expired = client.post(
        "/auth/verify-email",
        json={"email": "expired@example.com", "code": code},
    )
    assert expired.status_code == 400
    assert "expired" in expired.json()["detail"].lower()


def auth_headers(token: str):
    return {"Authorization": f"Bearer {token}"}


def test_health(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_register_login_profile_and_memory_flow(client):
    token = register_and_login(client)
    headers = auth_headers(token)

    profile = client.get("/auth/me", headers=headers)
    assert profile.status_code == 200
    assert profile.json()["display_name"] == "Nina"

    created = client.post(
        "/memories",
        headers=headers,
        json={
            "title": "First memory",
            "content": "A remembered moment",
            "tags": ["family", "happy"],
            "is_private": True,
        },
    )
    assert created.status_code == 201
    assert created.json()["tags"] == ["family", "happy"]

    feed = client.get("/memories/feed", headers=headers)
    assert feed.status_code == 200
    assert len(feed.json()) == 1

    search = client.get("/memories/search?q=remembered", headers=headers)
    assert search.status_code == 200
    assert len(search.json()) == 1


def test_profile_and_preferences_are_user_scoped(client):
    token = register_and_login(client)
    headers = auth_headers(token)

    updated_profile = client.patch(
        "/auth/me",
        headers=headers,
        json={"display_name": "Nina Doe", "bio": "Planning one day at a time."},
    )
    assert updated_profile.status_code == 200
    assert updated_profile.json()["display_name"] == "Nina Doe"
    assert updated_profile.json()["bio"] == "Planning one day at a time."

    defaults = client.get("/auth/me/preferences", headers=headers)
    assert defaults.status_code == 200
    assert defaults.json() == {"dark_theme": False, "streak_emoji": "🔥"}

    invalid_preferences = client.patch(
        "/auth/me/preferences",
        headers=headers,
        json={"streak_emoji": "💩"},
    )
    assert invalid_preferences.status_code == 422

    updated_preferences = client.patch(
        "/auth/me/preferences",
        headers=headers,
        json={"dark_theme": True, "streak_emoji": "🌙"},
    )
    assert updated_preferences.status_code == 200
    assert updated_preferences.json() == {"dark_theme": True, "streak_emoji": "🌙"}

    other_token = register_and_login(client, email="other@example.com")
    other_preferences = client.get(
        "/auth/me/preferences",
        headers=auth_headers(other_token),
    )
    assert other_preferences.json() == {"dark_theme": False, "streak_emoji": "🔥"}


def test_notification_flow(client):
    token = register_and_login(client)

    listed = client.get("/notifications", headers=auth_headers(token))
    assert listed.status_code == 200
    assert listed.json() == []


def test_task_crud_and_user_isolation(client):
    token = register_and_login(client)
    headers = auth_headers(token)

    created = client.post(
        "/tasks",
        headers=headers,
        json={
            "title": "Morning walk",
            "due_date": "2026-11-28",
            "due_time": "07:30:00",
            "color": "mint",
        },
    )
    assert created.status_code == 201
    task = created.json()
    assert task["title"] == "Morning walk"
    assert task["completed"] is False

    listed = client.get("/tasks?q=walk", headers=headers)
    assert [item["id"] for item in listed.json()] == [task["id"]]

    updated = client.patch(
        f"/tasks/{task['id']}",
        headers=headers,
        json={"completed": True},
    )
    assert updated.status_code == 200
    assert updated.json()["completed"] is True

    other_token = register_and_login(
        client,
        email="other@example.com",
    )
    hidden = client.get(f"/tasks/{task['id']}", headers=auth_headers(other_token))
    assert hidden.status_code == 404

    deleted = client.delete(f"/tasks/{task['id']}", headers=headers)
    assert deleted.status_code == 204
    missing = client.get(f"/tasks/{task['id']}", headers=headers)
    assert missing.status_code == 404


def test_task_endpoints_require_authentication(client):
    response = client.get("/tasks")
    assert response.status_code == 401


def test_notes_crud_drawings_and_user_isolation(client):
    token = register_and_login(client)
    headers = auth_headers(token)
    drawing = [
        {
            "color": "#2d6a66",
            "width": 0.012,
            "points": [{"x": 0.1, "y": 0.2}, {"x": 0.7, "y": 0.8}],
        }
    ]
    text_items = [
        {"text": "Remember", "x": 0.2, "y": 0.3, "font_size": 0.06, "color": "#20211f"}
    ]
    created = client.post(
        "/notes",
        headers=headers,
        json={
            "title": "Quick sketch",
            "content": "Remember this idea",
            "drawing": drawing,
            "text_items": text_items,
        },
    )
    assert created.status_code == 201
    note = created.json()
    assert note["drawing"] == drawing
    assert note["text_items"] == text_items

    listed = client.get("/notes", headers=headers)
    assert [item["id"] for item in listed.json()] == [note["id"]]

    updated = client.patch(
        f"/notes/{note['id']}",
        headers=headers,
        json={"content": "Updated thought", "drawing": [], "text_items": []},
    )
    assert updated.status_code == 200
    assert updated.json()["content"] == "Updated thought"
    assert updated.json()["drawing"] == []
    assert updated.json()["text_items"] == []

    invalid_drawing = client.post(
        "/notes",
        headers=headers,
        json={"drawing": [{"points": [{"x": 1.1, "y": 0.5}]}]},
    )
    assert invalid_drawing.status_code == 422

    other_token = register_and_login(client, email="other@example.com")
    hidden = client.get(f"/notes/{note['id']}", headers=auth_headers(other_token))
    assert hidden.status_code == 404

    deleted = client.delete(f"/notes/{note['id']}", headers=headers)
    assert deleted.status_code == 204
    assert client.get("/notes", headers=headers).json() == []


def test_local_frontend_cors_preflight(client):
    response = client.options(
        "/tasks",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "authorization",
        },
    )
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"


def test_capacitor_cors_preflight(client):
    response = client.options(
        "/auth/me",
        headers={
            "Origin": "https://localhost",
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "authorization",
        },
    )
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "https://localhost"


def test_diary_entry_create_update_list_delete_and_privacy(client):
    token = register_and_login(client)
    headers = auth_headers(token)
    date = "2026-11-29"

    created = client.put(
        f"/diary/{date}",
        headers=headers,
        json={"title": "A good day", "content": "Went for a long walk."},
    )
    assert created.status_code == 200
    entry = created.json()
    assert entry["entry_date"] == date
    assert entry["title"] == "A good day"

    updated = client.put(
        f"/diary/{date}",
        headers=headers,
        json={"title": "Sunday", "content": "Had lunch with my family."},
    )
    assert updated.status_code == 200
    assert updated.json()["id"] == entry["id"]
    assert updated.json()["content"] == "Had lunch with my family."

    listed = client.get("/diary", headers=headers)
    assert len(listed.json()) == 1

    other_token = register_and_login(
        client,
        email="other@example.com",
    )
    hidden = client.get(f"/diary/{date}", headers=auth_headers(other_token))
    assert hidden.status_code == 404

    deleted = client.delete(f"/diary/{date}", headers=headers)
    assert deleted.status_code == 204
    assert client.get("/diary", headers=headers).json() == []


def test_diary_rejects_blank_content(client):
    token = register_and_login(client)
    response = client.put(
        "/diary/2026-11-29",
        headers=auth_headers(token),
        json={"title": "Empty day", "content": "   "},
    )
    assert response.status_code == 422
