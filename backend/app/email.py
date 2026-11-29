import logging
import smtplib
import ssl
from email.message import EmailMessage

from app.config import settings

logger = logging.getLogger(__name__)


class EmailDeliveryError(Exception):
    pass


def send_verification_email(recipient: str, code: str) -> None:
    if not settings.smtp_host or not settings.smtp_from_email:
        raise EmailDeliveryError("Email verification is not configured on the server.")
    if bool(settings.smtp_username) != bool(settings.smtp_password):
        raise EmailDeliveryError("SMTP username and password must both be configured.")

    message = EmailMessage()
    message["Subject"] = "Your Ninaivodu verification code"
    message["From"] = settings.smtp_from_email
    message["To"] = recipient
    message.set_content(
        f"Your Ninaivodu verification code is {code}.\n\n"
        "It expires in 10 minutes. If you did not create an account, you can ignore this email."
    )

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
            logger.error("Verification email delivery failed (%s)", type(error).__name__)
        else:
            logger.error(
                "Verification email delivery failed (%s, SMTP status %s)",
                type(error).__name__,
                smtp_code,
            )
        raise EmailDeliveryError("Could not send the verification email. Please try again later.") from error
