import json
import logging
import smtplib
import ssl
from email.message import EmailMessage
from html import escape
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from app.config import settings

logger = logging.getLogger(__name__)

BREVO_EMAIL_API_URL = "https://api.brevo.com/v3/smtp/email"


class EmailDeliveryError(Exception):
    pass


def _verification_email_html(code: str) -> str:
    safe_code = escape(code)
    return f"""\
<!doctype html>
<html lang="en">
  <body style="margin:0;padding:0;background-color:#f4f6f3;font-family:Arial,Helvetica,sans-serif;color:#20211f;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;">Your Ninaivedu verification code expires in 10 minutes.</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f6f3;">
      <tr>
        <td align="center" style="padding:36px 16px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e8ece7;border-radius:16px;">
            <tr>
              <td style="padding:36px 40px 32px;">
                <p style="margin:0 0 28px;color:#245b56;font-size:15px;font-weight:700;letter-spacing:2px;">NINAIVEDU</p>
                <h1 style="margin:0 0 12px;color:#20211f;font-size:26px;line-height:1.3;">Verify your email</h1>
                <p style="margin:0 0 26px;color:#656a66;font-size:16px;line-height:1.6;">Use this code to finish creating your account.</p>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f2f7f5;border:1px solid #d9e8e4;border-radius:12px;">
                  <tr>
                    <td align="center" style="padding:20px 12px;">
                      <span style="color:#245b56;font-size:34px;font-weight:700;letter-spacing:9px;">{safe_code}</span>
                    </td>
                  </tr>
                </table>
                <p style="margin:22px 0 0;color:#656a66;font-size:14px;line-height:1.6;">This code expires in <strong style="color:#20211f;">10 minutes</strong>. Enter it in Ninaivedu to verify your address.</p>
                <hr style="height:1px;margin:26px 0;border:0;background-color:#ecefe9;">
                <p style="margin:0;color:#858b87;font-size:13px;line-height:1.6;">If you did not request an account, you can safely ignore this email.</p>
              </td>
            </tr>
          </table>
          <p style="margin:20px 0 0;color:#858b87;font-size:12px;line-height:1.5;">A more mindful day, one step at a time.</p>
        </td>
      </tr>
    </table>
  </body>
</html>"""


def _password_reset_email_html(code: str) -> str:
    safe_code = escape(code)
    return f"""\
<!doctype html>
<html lang="en">
  <body style="margin:0;padding:0;background-color:#f4f6f3;font-family:Arial,Helvetica,sans-serif;color:#20211f;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;">Your Ninaivedu password reset code expires in 10 minutes.</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f6f3;">
      <tr>
        <td align="center" style="padding:36px 16px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e8ece7;border-radius:16px;">
            <tr>
              <td style="padding:36px 40px 32px;">
                <p style="margin:0 0 28px;color:#245b56;font-size:15px;font-weight:700;letter-spacing:2px;">NINAIVEDU</p>
                <h1 style="margin:0 0 12px;color:#20211f;font-size:26px;line-height:1.3;">Reset your password</h1>
                <p style="margin:0 0 26px;color:#656a66;font-size:16px;line-height:1.6;">Enter this code in Ninaivedu to choose a new password.</p>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f2f7f5;border:1px solid #d9e8e4;border-radius:12px;">
                  <tr>
                    <td align="center" style="padding:20px 12px;">
                      <span style="color:#245b56;font-size:34px;font-weight:700;letter-spacing:9px;">{safe_code}</span>
                    </td>
                  </tr>
                </table>
                <p style="margin:22px 0 0;color:#656a66;font-size:14px;line-height:1.6;">This code expires in <strong style="color:#20211f;">10 minutes</strong> and can only be used once.</p>
                <hr style="height:1px;margin:26px 0;border:0;background-color:#ecefe9;">
                <p style="margin:0;color:#858b87;font-size:13px;line-height:1.6;">If you did not request a password reset, you can safely ignore this email.</p>
              </td>
            </tr>
          </table>
          <p style="margin:20px 0 0;color:#858b87;font-size:12px;line-height:1.5;">A more mindful day, one step at a time.</p>
        </td>
      </tr>
    </table>
  </body>
</html>"""


def _send_email(recipient: str, subject: str, text_content: str, html_content: str) -> None:
    if not settings.smtp_from_email:
        raise EmailDeliveryError("Email delivery is not configured on the server.")

    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = settings.smtp_from_email
    message["To"] = recipient
    message.set_content(text_content)
    message.add_alternative(html_content, subtype="html")

    if settings.brevo_api_key:
        payload = {
            "sender": {"name": "Ninaivedu", "email": settings.smtp_from_email},
            "to": [{"email": recipient}],
            "subject": message["Subject"],
            "textContent": text_content,
            "htmlContent": html_content,
        }
        request = Request(
            BREVO_EMAIL_API_URL,
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "accept": "application/json",
                "api-key": settings.brevo_api_key,
                "content-type": "application/json",
            },
            method="POST",
        )
        try:
            with urlopen(request, timeout=10):
                return
        except HTTPError as error:
            logger.error("Email delivery failed (HTTP status %s)", error.code)
            raise EmailDeliveryError("Could not send the email. Please try again later.") from error
        except (OSError, URLError) as error:
            logger.error("Email delivery failed (%s)", type(error).__name__)
            raise EmailDeliveryError("Could not send the email. Please try again later.") from error

    if not settings.smtp_host:
        raise EmailDeliveryError("Email delivery is not configured on the server.")
    if bool(settings.smtp_username) != bool(settings.smtp_password):
        raise EmailDeliveryError("SMTP username and password must both be configured.")

    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as smtp:
            if settings.smtp_use_tls:
                smtp.starttls(context=ssl.create_default_context())
            if settings.smtp_username:
                smtp.login(settings.smtp_username, settings.smtp_password)
            smtp.send_message(message)
    except (OSError, smtplib.SMTPException) as error:
        smtp_code = getattr(error, "smtp_code", None)
        if smtp_code is None:
            logger.error("Email delivery failed (%s)", type(error).__name__)
        else:
            logger.error(
                "Email delivery failed (%s, SMTP status %s)",
                type(error).__name__,
                smtp_code,
            )
        raise EmailDeliveryError("Could not send the email. Please try again later.") from error


def send_verification_email(recipient: str, code: str) -> None:
    _send_email(
        recipient,
        "Your Ninaivedu verification code",
        (
            f"Your Ninaivedu verification code is {code}.\n\n"
            "Enter it in Ninaivedu to verify your email address. It expires in 10 minutes.\n\n"
            "If you did not create an account, you can ignore this email."
        ),
        _verification_email_html(code),
    )


def send_password_reset_email(recipient: str, code: str) -> None:
    _send_email(
        recipient,
        "Reset your Ninaivedu password",
        (
            f"Your Ninaivedu password reset code is {code}.\n\n"
            "Enter it in Ninaivedu to choose a new password. It expires in 10 minutes "
            "and can only be used once.\n\n"
            "If you did not request a password reset, you can ignore this email."
        ),
        _password_reset_email_html(code),
    )
