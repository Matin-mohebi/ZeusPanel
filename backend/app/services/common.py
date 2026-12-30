from math import ceil
from sqlalchemy.orm import Session
from app.models.entities import Activity, Notification, User

def audit(db: Session, actor_id: int | None, action: str, entity: str, entity_id: str | int = "", detail: str = ""):
    db.add(Activity(actor_user_id=actor_id, action=action, entity=entity, entity_id=str(entity_id), detail=detail))

def notify_staff(db: Session, title: str, message: str, type: str = "system", link: str = "/dashboard"):
    for u in db.query(User).filter(User.role.in_(["admin", "manager"]), User.is_active.is_(True)).all():
        db.add(Notification(user_id=u.id, title=title, message=message, type=type, link=link))

def paginate(query, page: int, page_size: int):
    total = query.count(); pages = max(1, ceil(total / page_size)) if total else 1
    return {"items": query.offset((page - 1) * page_size).limit(page_size).all(), "total": total, "page": page, "pages": pages}

def valid_role(role: str):
    from fastapi import HTTPException
    if role not in {"admin", "manager", "viewer"}: raise HTTPException(422, "Role must be admin, manager or viewer")

def valid_lang(lang: str):
    from fastapi import HTTPException
    if lang not in {"en", "fa"}: raise HTTPException(422, "Language must be en or fa")
