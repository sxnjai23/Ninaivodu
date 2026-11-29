import json
from urllib.error import HTTPError

import pytest

from app import email as email_module
from app.email import EmailDeliveryError, send_password_reset_email, send_verification_email


class FakeResponse:
    status = 201

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc_value, traceback):
        return False


def configure_brevo_api(monkeypatch):
    monkeypatch.setattr(email_module.settings, "brevo_api_key", "test-api-key")
    monkeypatch.setattr(email_module.settings, "smtp_from_email", "verified@example.com")
    monkeypatch.setattr(email_module.settings, "smtp_host", "")


def test_sends_verification_email_using_brevo_api(monkeypatch):
    configure_brevo_api(monkeypatch)
    requests = []
    monkeypatch.setattr(
        email_module,
        "urlopen",
        lambda request, timeout: (requests.append((request, timeout)) or FakeResponse()),
    )

    send_verification_email("person@example.com", "123456")

    request, timeout = requests[0]
    headers = {name.lower(): value for name, value in request.header_items()}
    payload = json.loads(request.data)
    assert request.full_url == email_module.BREVO_EMAIL_API_URL
    assert timeout == 10
    assert headers["api-key"] == "test-api-key"
    assert payload["sender"] == {"name": "Ninaivedu", "email": "verified@example.com"}
    assert payload["to"] == [{"email": "person@example.com"}]
    assert "123456" in payload["textContent"]
    assert "123456" in payload["htmlContent"]
    assert "Verify your email" in payload["htmlContent"]
    assert "10 minutes" in payload["htmlContent"]


def test_brevo_api_error_returns_generic_delivery_error(monkeypatch):
    configure_brevo_api(monkeypatch)

    def reject_request(request, timeout):
        raise HTTPError(request.full_url, 401, "Unauthorized", {}, None)

    monkeypatch.setattr(email_module, "urlopen", reject_request)

    with pytest.raises(EmailDeliveryError, match="Could not send the email"):
        send_verification_email("person@example.com", "123456")


def test_sends_password_reset_using_brevo_with_distinct_content(monkeypatch):
    configure_brevo_api(monkeypatch)
    requests = []
    monkeypatch.setattr(
        email_module,
        "urlopen",
        lambda request, timeout: (requests.append(request) or FakeResponse()),
    )

    send_password_reset_email("person@example.com", "654321")

    payload = json.loads(requests[0].data)
    assert payload["subject"] == "Reset your Ninaivedu password"
    assert "654321" in payload["textContent"]
    assert "Reset your password" in payload["htmlContent"]
    assert "can only be used once" in payload["htmlContent"]
