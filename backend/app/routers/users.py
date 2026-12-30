from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session
from app.core.deps import require_permissions
from app.core.security import hash_password
from app.database.session import get_db
from app.models.entities import User
from app.schemas.common import UserCreate, UserUpdate, UserOut
from app.services.common import audit, notify_staff, paginate, valid_role, valid_lang

router = APIRouter(prefix="/users", tags=["Users"])

@router.get("")
def list_users(q: str = "", role: str = "", is_active: bool | None = None, page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=100), db: Session = Depends(get_db), _: User = Depends(require_permissions("users:read"))):
    query = db.query(User)
    if q: query = query.filter(or_(User.name.ilike(f"%{q}%"), User.email.ilike(f"%{q}%")))
    if role: query = query.filter(User.role == role)
    if is_active is not None: query = query.filter(User.is_active == is_active)
    result = paginate(query.order_by(User.created_at.desc()), page, page_size)
    result["items"] = [UserOut.model_validate(u) for u in result["items"]]; return result

@router.post("", response_model=UserOut, status_code=201)
def create_user(payload: UserCreate, db: Session = Depends(get_db), actor: User = Depends(require_permissions("users:write"))):
    valid_role(payload.role); valid_lang(payload.language); email = payload.email.lower()
    if db.query(User).filter(User.email == email).first(): raise HTTPException(409, "Email already exists")
    user = User(name=payload.name.strip(), email=email, hashed_password=hash_password(payload.password), role=payload.role, is_active=payload.is_active, language=payload.language)
    db.add(user); db.flush(); audit(db, actor.id, "user.created", "user", user.id, f"Created {user.name}")
    notify_staff(db, "User created", f"{actor.name} added {user.name} ({user.role}).", "user", "/users")
    db.commit(); db.refresh(user); return user

@router.get("/{user_id}", response_model=UserOut)
def get_user(user_id: int, db: Session = Depends(get_db), _: User = Depends(require_permissions("users:read"))):
    user = db.get(User, user_id)
    if not user: raise HTTPException(404, "User not found")
    return user

@router.patch("/{user_id}", response_model=UserOut)
def update_user(user_id: int, payload: UserUpdate, db: Session = Depends(get_db), actor: User = Depends(require_permissions("users:write"))):
    user = db.get(User, user_id)
    if not user: raise HTTPException(404, "User not found")
    if payload.role is not None: valid_role(payload.role); user.role = payload.role
    if payload.language is not None: valid_lang(payload.language); user.language = payload.language
    if payload.name is not None: user.name = payload.name.strip()
    if payload.is_active is not None:
        if user.id == actor.id and payload.is_active is False: raise HTTPException(400, "You cannot deactivate your own account")
        user.is_active = payload.is_active
    if payload.email is not None:
        email = payload.email.lower()
        if db.query(User).filter(User.email == email, User.id != user.id).first(): raise HTTPException(409, "Email already exists")
        user.email = email
    audit(db, actor.id, "user.updated", "user", user.id, f"Updated {user.name}"); db.commit(); db.refresh(user); return user

@router.delete("/{user_id}", status_code=204)
def delete_user(user_id: int, db: Session = Depends(get_db), actor: User = Depends(require_permissions("users:write"))):
    user = db.get(User, user_id)
    if not user: raise HTTPException(404, "User not found")
    if user.id == actor.id: raise HTTPException(400, "You cannot delete your own account")
    if user.orders: raise HTTPException(409, "User has orders; deactivate the account instead")
    db.delete(user); audit(db, actor.id, "user.deleted", "user", user_id, f"Deleted {user.name}"); db.commit()
