import smtplib
from email.message import EmailMessage
from app.core.config import get_settings

def send_password_reset_email(to_email: str, reset_token: str) -> bool:
    s = get_settings()
    if not s.smtp_host: return False
    link = f"{s.frontend_url.rstrip('/')}/reset-password?token={reset_token}"
    msg = EmailMessage(); msg["Subject"] = "ZeusPanel — Password reset"; msg["From"] = s.smtp_from; msg["To"] = to_email
    msg.set_content(f"Use this link within 30 minutes to reset your ZeusPanel password:\n\n{link}\n")
    with smtplib.SMTP(s.smtp_host, s.smtp_port, timeout=15) as smtp:
        smtp.starttls()
        if s.smtp_username: smtp.login(s.smtp_username, s.smtp_password)
        smtp.send_message(msg)
    return True
