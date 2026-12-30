from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from app.core.deps import get_current_user
from app.database.session import get_db
from app.models.entities import Notification, User
from app.schemas.common import NotificationOut
from app.services.common import paginate

router = APIRouter(prefix="/notifications", tags=["Notifications"])

@router.get("")
def list_notifications(unread: bool | None = None, page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100), db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    q = db.query(Notification).filter(Notification.user_id == user.id)
    if unread is not None: q = q.filter(Notification.is_read == (not unread))
    result = paginate(q.order_by(Notification.created_at.desc()), page, page_size)
    result["items"] = [NotificationOut.model_validate(n) for n in result["items"]]
    result["unread_count"] = db.query(Notification).filter(Notification.user_id == user.id, Notification.is_read.is_(False)).count()
    return result

@router.patch("/{notification_id}/read", response_model=NotificationOut)
def mark_read(notification_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    n = db.query(Notification).filter(Notification.id == notification_id, Notification.user_id == user.id).first()
    if not n: raise HTTPException(404, "Notification not found")
    n.is_read = True; db.commit(); db.refresh(n); return n

@router.patch("/read-all")
def mark_all_read(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    count = db.query(Notification).filter(Notification.user_id == user.id, Notification.is_read.is_(False)).update({Notification.is_read: True})
    db.commit(); return {"updated": count}

@router.delete("/{notification_id}", status_code=204)
def delete_notification(notification_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    n = db.query(Notification).filter(Notification.id == notification_id, Notification.user_id == user.id).first()
    if not n: raise HTTPException(404, "Notification not found")
    db.delete(n); db.commit()
