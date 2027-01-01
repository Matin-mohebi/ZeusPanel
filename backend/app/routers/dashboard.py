from datetime import datetime, timedelta, timezone
from collections import Counter
from fastapi import APIRouter, Depends, Query
from sqlalchemy import func
from sqlalchemy.orm import Session
from app.core.deps import require_permissions
from app.database.session import get_db
from app.models.entities import User, Order, Product, Activity

router = APIRouter(tags=["Dashboard & Reports"])

def series_for(db: Session, days: int):
    today = datetime.now(timezone.utc).date()
    start = today - timedelta(days=days - 1)
    orders = db.query(Order).filter(Order.created_at >= datetime.combine(start, datetime.min.time())).all()
    users = db.query(User).filter(User.created_at >= datetime.combine(start, datetime.min.time())).all()
    om = Counter(); rev = Counter()
    for o in orders:
        key = o.created_at.date().isoformat()
        om[key] += 1
        if o.status != "cancelled": rev[key] += float(o.total)
    um = Counter((u.created_at.date().isoformat()) for u in users)
    return [{"date": (start + timedelta(days=i)).isoformat(), "orders": om[(start + timedelta(days=i)).isoformat()], "revenue": round(rev[(start + timedelta(days=i)).isoformat()], 2), "new_users": um[(start + timedelta(days=i)).isoformat()]} for i in range(days)]

@router.get("/dashboard/summary")
def summary(days: int = Query(14, ge=7, le=90), db: Session = Depends(get_db), _: User = Depends(require_permissions("dashboard:read"))):
    revenue = db.query(func.coalesce(func.sum(Order.total), 0)).filter(Order.status != "cancelled").scalar()
    recent = db.query(Activity, User.name).outerjoin(User, Activity.actor_user_id == User.id).order_by(Activity.created_at.desc()).limit(8).all()
    from app.routers.settings import get_setting_value
    threshold = int(get_setting_value(db, "low_stock_threshold", 10))
    low_stock = db.query(Product).filter(Product.stock <= threshold).order_by(Product.stock).limit(5).all()
    return {"users": db.query(User).count(), "active_users": db.query(User).filter(User.is_active.is_(True)).count(), "orders": db.query(Order).count(), "products": db.query(Product).count(), "revenue": float(revenue), "orders_by_status": [{"status": k, "count": v} for k, v in db.query(Order.status, func.count(Order.id)).group_by(Order.status).all()], "series": series_for(db, days), "recent_activities": [{"id": a.id, "action": a.action, "entity": a.entity, "entity_id": a.entity_id, "detail": a.detail, "actor_name": name, "created_at": a.created_at.isoformat()} for a, name in recent], "low_stock": [{"id": p.id, "name": p.name, "sku": p.sku, "stock": p.stock} for p in low_stock]}

@router.get("/reports/summary")
def report_summary(date_from: str | None = None, date_to: str | None = None, db: Session = Depends(get_db), _: User = Depends(require_permissions("reports:read"))):
    qo = db.query(Order); qu = db.query(User)
    if date_from:
        d = datetime.fromisoformat(date_from); qo = qo.filter(Order.created_at >= d); qu = qu.filter(User.created_at >= d)
    if date_to:
        d = datetime.fromisoformat(date_to + "T23:59:59"); qo = qo.filter(Order.created_at <= d); qu = qu.filter(User.created_at <= d)
    orders = qo.all()
    revenue = sum(float(o.total) for o in orders if o.status != "cancelled")
    status_counts = Counter(o.status for o in orders); top = Counter()
    for o in orders:
        if o.status != "cancelled":
            for line in o.items: top[line.product_name] += line.quantity
    start = datetime.fromisoformat(date_from).date() if date_from else (datetime.now(timezone.utc).date() - timedelta(days=29))
    end = datetime.fromisoformat(date_to).date() if date_to else datetime.now(timezone.utc).date()
    span = min(366, max(1, (end - start).days + 1))
    full_series = series_for(db, min(366, max(span, (datetime.now(timezone.utc).date() - start).days + 1)))
    series = [x for x in full_series if start.isoformat() <= x["date"] <= end.isoformat()]
    return {"revenue": round(revenue, 2), "orders": len(orders), "users": qu.count(), "average_order": round(revenue / max(1, len([o for o in orders if o.status != 'cancelled'])), 2), "status_counts": [{"status": k, "count": v} for k, v in status_counts.items()], "top_products": [{"name": k, "quantity": v} for k, v in top.most_common(6)], "series": series}

@router.get("/reports/export.csv")
def export_csv(date_from: str | None = None, date_to: str | None = None, db: Session = Depends(get_db), _: User = Depends(require_permissions("reports:read"))):
    import csv, io
    from fastapi.responses import StreamingResponse
    q = db.query(Order)
    if date_from: q = q.filter(Order.created_at >= datetime.fromisoformat(date_from))
    if date_to: q = q.filter(Order.created_at <= datetime.fromisoformat(date_to + "T23:59:59"))
    buf = io.StringIO(); writer = csv.writer(buf)
    writer.writerow(["order_number", "customer_email", "status", "total", "items", "created_at"])
    for o in q.order_by(Order.created_at.desc()).all():
        writer.writerow([o.order_number, o.customer.email if o.customer else "", o.status, float(o.total), sum(i.quantity for i in o.items), o.created_at.isoformat()])
    buf.seek(0)
    return StreamingResponse(iter([buf.getvalue()]), media_type="text/csv", headers={"Content-Disposition": "attachment; filename=zeuspanel-orders-report.csv"})

@router.get("/activities")
def activities(q: str = "", page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100), db: Session = Depends(get_db), _: User = Depends(require_permissions("dashboard:read"))):
    """Paginated audit history (parity with the local-mode engine)."""
    from sqlalchemy import or_
    from app.services.common import paginate
    query = db.query(Activity, User.name).outerjoin(User, Activity.actor_user_id == User.id)
    if q:
        like = f"%{q}%"
        query = query.filter(or_(Activity.detail.ilike(like), Activity.action.ilike(like), Activity.entity.ilike(like)))
    total = query.count()
    rows = query.order_by(Activity.created_at.desc(), Activity.id.desc()).offset((page - 1) * page_size).limit(page_size).all()
    from math import ceil
    return {"items": [{"id": a.id, "action": a.action, "entity": a.entity, "entity_id": a.entity_id,
                       "detail": a.detail, "actor_name": name, "created_at": a.created_at.isoformat()} for a, name in rows],
            "total": total, "page": page, "pages": max(1, ceil(total / page_size)) if total else 1}
