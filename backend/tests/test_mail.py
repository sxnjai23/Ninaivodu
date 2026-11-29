import os, smtplib
from email.message import EmailMessage
from dotenv import load_dotenv

load_dotenv()
msg = EmailMessage()
msg["Subject"] = "Brevo test"
msg["From"] = os.getenv("MAIL_FROM_EMAIL")
msg["To"] = "sanjaijayabal.dev@gmail.com"
msg.set_content("It works!")

with smtplib.SMTP(os.getenv("SMTP_HOST"), int(os.getenv("SMTP_PORT")), timeout=15) as s:
    s.set_debuglevel(1)
    s.starttls()
    s.login(os.getenv("SMTP_USER"), os.getenv("SMTP_PASS"))
    s.send_message(msg)
print("Sent!")