from datetime import timedelta
from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response
from sqlalchemy.orm import Session
from app.core.config import get_settings
from app.core.deps import get_current_user
from app.core.permissions import permissions_for
from app.core.security import hash_password, verify_password, create_access_token, generate_token, hash_token, utcnow
from app.database.session import get_db
from app.models.entities import User, AuthSession, PasswordResetToken
from app.schemas.common import RegisterRequest, LoginRequest, TokenResponse, UserOut, UserUpdate, PasswordChange, ForgotRequest, ResetRequest, SessionOut
from app.services.auth import create_session, set_refresh_cookie, clear_refresh_cookie, token_matches, COOKIE_NAME
from app.services.common import audit, valid_lang, notify_staff
from app.services.mailer import send_password_reset_email

router = APIRouter(prefix="/auth", tags=["Authentication"])

def token_for(user: User) -> TokenResponse:
    return TokenResponse(access_token=create_access_token(user.id, user.role), user=UserOut.model_validate(user))

@router.post("/register", response_model=TokenResponse, status_code=201)
def register(payload: RegisterRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    from app.routers.settings import get_setting_value
    if get_setting_value(db, "allow_registration", True) is False: raise HTTPException(403, "Registration is disabled by administrator")
    email = payload.email.lower()
    if db.query(User).filter(User.email == email).first(): raise HTTPException(409, "Email already registered")
    user = User(name=payload.name.strip(), email=email, hashed_password=hash_password(payload.password), role="viewer", language="en")
    db.add(user); db.flush()
    audit(db, user.id, "user.registered", "user", user.id, f"{user.name} registered")
    notify_staff(db, "New user registered", f"{user.name} created an account.", "user", "/users")
    _, raw = create_session(db, user.id, request.headers.get("user-agent", ""), request.client.host if request.client else "")
    db.commit(); set_refresh_cookie(response, raw); return token_for(user)

@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower()).first()
    if not user or not verify_password(payload.password, user.hashed_password): raise HTTPException(401, "Invalid email or password")
    if not user.is_active: raise HTTPException(403, "Account is deactivated")
    session, raw = create_session(db, user.id, request.headers.get("user-agent", ""), request.client.host if request.client else "")
    audit(db, user.id, "auth.login", "session", session.id, "Signed in")
    db.commit(); set_refresh_cookie(response, raw); return token_for(user)

@router.post("/refresh", response_model=TokenResponse)
def refresh(response: Response, refresh_token: str | None = Cookie(default=None, alias=COOKIE_NAME), db: Session = Depends(get_db)):
    session = db.query(AuthSession).filter(AuthSession.refresh_token_hash == hash_token(refresh_token or "")).first()
    if not session or session.revoked_at or not token_matches(session.expires_at, utcnow()):
        clear_refresh_cookie(response); raise HTTPException(401, "Invalid refresh token")
    user = db.get(User, session.user_id)
    if not user or not user.is_active: raise HTTPException(401, "Account unavailable")
    session.revoked_at = utcnow()
    _, raw = create_session(db, user.id, session.user_agent, session.ip_address)
    db.commit(); set_refresh_cookie(response, raw); return token_for(user)

@router.post("/logout", status_code=204)
def logout(response: Response, refresh_token: str | None = Cookie(default=None, alias=COOKIE_NAME), db: Session = Depends(get_db)):
    session = db.query(AuthSession).filter(AuthSession.refresh_token_hash == hash_token(refresh_token or "")).first()
    if session and not session.revoked_at: session.revoked_at = utcnow(); db.commit()
    clear_refresh_cookie(response)

@router.get("/me")
def me(user: User = Depends(get_current_user)):
    data = UserOut.model_validate(user).model_dump(); data["permissions"] = permissions_for(user.role); return data

@router.patch("/me", response_model=UserOut)
def update_me(payload: UserUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if payload.name is not None: user.name = payload.name.strip()
    if payload.language is not None: valid_lang(payload.language); user.language = payload.language
    db.commit(); db.refresh(user); return user

@router.post("/change-password", status_code=204)
def change_password(payload: PasswordChange, response: Response, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not verify_password(payload.current_password, user.hashed_password): raise HTTPException(400, "Current password is incorrect")
    user.hashed_password = hash_password(payload.new_password)
    db.query(AuthSession).filter(AuthSession.user_id == user.id, AuthSession.revoked_at.is_(None)).update({AuthSession.revoked_at: utcnow()})
    _, raw = create_session(db, user.id, "Password change session", "")
    audit(db, user.id, "auth.password_changed", "user", user.id, "Password updated")
    db.commit(); set_refresh_cookie(response, raw)

@router.post("/forgot-password")
def forgot_password(payload: ForgotRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower()).first(); dev_token = None
    if user and user.is_active:
        raw = generate_token()
        db.add(PasswordResetToken(user_id=user.id, token_hash=hash_token(raw), expires_at=utcnow() + timedelta(minutes=30))); db.commit()
        sent = send_password_reset_email(user.email, raw)
        if get_settings().debug and not sent: dev_token = raw
    result = {"message": "If an account exists, password reset instructions have been generated."}
    if dev_token: result["dev_reset_token"] = dev_token
    return result

@router.post("/reset-password", status_code=204)
def reset_password(payload: ResetRequest, db: Session = Depends(get_db)):
    record = db.query(PasswordResetToken).filter(PasswordResetToken.token_hash == hash_token(payload.token)).first()
    if not record or record.used_at or not token_matches(record.expires_at, utcnow()): raise HTTPException(400, "Invalid or expired reset token")
    user = db.get(User, record.user_id); user.hashed_password = hash_password(payload.password); record.used_at = utcnow()
    db.query(AuthSession).filter(AuthSession.user_id == user.id, AuthSession.revoked_at.is_(None)).update({AuthSession.revoked_at: utcnow()})
    db.commit()

@router.get("/sessions", response_model=list[SessionOut])
def sessions(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.query(AuthSession).filter(AuthSession.user_id == user.id, AuthSession.revoked_at.is_(None)).order_by(AuthSession.created_at.desc()).all()

@router.delete("/sessions/{session_id}", status_code=204)
def revoke_session(session_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    s = db.query(AuthSession).filter(AuthSession.id == session_id, AuthSession.user_id == user.id).first()
    if not s: raise HTTPException(404, "Session not found")
    s.revoked_at = utcnow(); db.commit()
