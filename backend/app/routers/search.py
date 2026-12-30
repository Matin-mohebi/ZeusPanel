from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.core.deps import get_current_user
from app.core.permissions import permissions_for
from app.database.session import get_db
from app.models.entities import User, Product, Order

router = APIRouter(tags=["Global Search"])

@router.get("/search")
def search(q: str = Query(min_length=1, max_length=100), db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    perms = permissions_for(user.role); like = f"%{q}%"; results = []
    if "users:read" in perms:
        for u in db.query(User).filter((User.name.ilike(like)) | (User.email.ilike(like))).limit(4):
            results.append({"type": "user", "id": u.id, "title": u.name, "subtitle": u.email, "path": "/users"})
    for p in db.query(Product).filter((Product.name.ilike(like)) | (Product.sku.ilike(like))).limit(4):
        results.append({"type": "product", "id": p.id, "title": p.name, "subtitle": f"{p.sku} · ${float(p.price):,.2f}", "path": "/products"})
    for o in db.query(Order).filter(Order.order_number.ilike(like)).limit(4):
        results.append({"type": "order", "id": o.id, "title": o.order_number, "subtitle": f"${float(o.total):,.2f} · {o.status}", "path": "/orders"})
    return {"results": results}
