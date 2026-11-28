from fastapi.testclient import TestClient

from app.database import Base, engine
from app.main import app


client = TestClient(app)


def setup_function():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)


def register_and_login():
    register = client.post(
        "/auth/register",
        json={
            "email": "nina@example.com",
            "username": "nina",
            "display_name": "Nina",
            "password": "secure-pass",
        },
    )
    assert register.status_code == 201

    login = client.post(
        "/auth/login",
        json={"email": "nina@example.com", "password": "secure-pass"},
    )
    assert login.status_code == 200
    return login.json()["access_token"]


def auth_headers(token: str):
    return {"Authorization": f"Bearer {token}"}


def test_health():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_register_login_profile_and_memory_flow():
    token = register_and_login()
    headers = auth_headers(token)

    profile = client.get("/auth/me", headers=headers)
    assert profile.status_code == 200
    assert profile.json()["username"] == "nina"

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


def test_notification_flow():
    token = register_and_login()
    headers = auth_headers(token)

    listed = client.get("/notifications", headers=headers)
    assert listed.status_code == 200
    assert listed.json() == []
