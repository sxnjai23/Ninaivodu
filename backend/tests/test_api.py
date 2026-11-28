import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app


@pytest.fixture
def client():
    test_engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    testing_session = sessionmaker(bind=test_engine, autocommit=False, autoflush=False)
    Base.metadata.create_all(bind=test_engine)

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


def register_and_login(client, email="nina@example.com", username="nina"):
    register = client.post(
        "/auth/register",
        json={
            "email": email,
            "username": username,
            "display_name": "Nina",
            "password": "secure-pass",
        },
    )
    assert register.status_code == 201

    login = client.post(
        "/auth/login",
        json={"email": email, "password": "secure-pass"},
    )
    assert login.status_code == 200
    return login.json()["access_token"]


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
        username="other",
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
