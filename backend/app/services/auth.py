from datetime import datetime, timedelta, timezone
import uuid
from fastapi import Response
from sqlalchemy.orm import Session
from app.core.config import get_settings
from app.core.security import hash_token, generate_token, utcnow
from app.models.entities import AuthSession

COOKIE_NAME = "zeus_refresh"
COOKIE_PATH = "/api/v1/auth"

def create_session(db: Session, user_id: int, user_agent: str = "", ip_address: str = ""):
    settings = get_settings()
    raw = generate_token()
    session = AuthSession(id=str(uuid.uuid4()), user_id=user_id, refresh_token_hash=hash_token(raw), user_agent=user_agent[:300], ip_address=ip_address[:64], expires_at=utcnow() + timedelta(days=settings.refresh_token_expire_days))
    db.add(session); return session, raw

def set_refresh_cookie(response: Response, raw: str):
    settings = get_settings()
    response.set_cookie(COOKIE_NAME, raw, max_age=settings.refresh_token_expire_days * 86400, httponly=True, secure=settings.environment == "production", samesite="lax", path=COOKIE_PATH)
    response.set_cookie("zeus_session", "1", max_age=settings.refresh_token_expire_days * 86400, httponly=False, secure=settings.environment == "production", samesite="lax", path="/")

def clear_refresh_cookie(response: Response):
    response.delete_cookie(COOKIE_NAME, path=COOKIE_PATH); response.delete_cookie("zeus_session", path="/")

def token_matches(stored: datetime, now: datetime) -> bool:
    if stored.tzinfo is None: stored = stored.replace(tzinfo=timezone.utc)
    return stored > now
