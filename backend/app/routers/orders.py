from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload
from app.core.deps import get_current_user, require_permissions
from app.database.session import get_db
from app.models.entities import Order, OrderItem, Product, User
from app.schemas.common import OrderCreate, OrderOut, OrderStatusUpdate
from app.services.common import audit, notify_staff, paginate

router = APIRouter(prefix="/orders", tags=["Orders"])
STATUSES = {"pending", "processing", "shipped", "delivered", "cancelled"}

def order_query(db):
    return db.query(Order).options(joinedload(Order.customer), joinedload(Order.items).joinedload(OrderItem.product))

@router.get("")
def list_orders(q: str = "", status: str = "", date_from: str | None = None, date_to: str | None = None, page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=100), db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    query = db.query(Order)
    if q: query = query.filter(or_(Order.order_number.ilike(f"%{q}%"), Order.customer.has(User.name.ilike(f"%{q}%")), Order.customer.has(User.email.ilike(f"%{q}%"))))
    if status: query = query.filter(Order.status == status)
    if date_from: query = query.filter(Order.created_at >= datetime.fromisoformat(date_from))
    if date_to: query = query.filter(Order.created_at <= datetime.fromisoformat(date_to + "T23:59:59"))
    result = paginate(query.order_by(Order.created_at.desc()), page, page_size)
    ids = [o.id for o in result["items"]]
    full = order_query(db).filter(Order.id.in_(ids)).all() if ids else []
    mapping = {o.id: o for o in full}
    result["items"] = [OrderOut.model_validate(mapping[i]) for i in ids]
    return result

@router.get("/{order_id}", response_model=OrderOut)
def get_order(order_id: int, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    order = order_query(db).filter(Order.id == order_id).first()
    if not order: raise HTTPException(404, "Order not found")
    return order

@router.post("", response_model=OrderOut, status_code=201)
def create_order(payload: OrderCreate, db: Session = Depends(get_db), actor: User = Depends(require_permissions("orders:write"))):
    if not db.get(User, payload.customer_id): raise HTTPException(404, "Customer not found")
    total = 0.0; rows = []
    for item in payload.items:
        product = db.query(Product).filter(Product.id == item.product_id).with_for_update().first()
        if not product or product.status != "active": raise HTTPException(400, f"Product {item.product_id} is unavailable")
        if product.stock < item.quantity: raise HTTPException(409, f"Insufficient stock for {product.name}")
        product.stock -= item.quantity
        line = float(product.price) * item.quantity; total += line
        rows.append(OrderItem(product_id=product.id, product_name=product.name, unit_price=product.price, quantity=item.quantity))
    last = db.query(Order).count() + 1
    number = f"ZP-{utc_stamp()}-{last:04d}"
    while db.query(Order).filter(Order.order_number == number).first():
        last += 1; number = f"ZP-{utc_stamp()}-{last:04d}"
    order = Order(order_number=number, customer_id=payload.customer_id, status="pending", total=round(total, 2), shipping_address=payload.shipping_address, items=rows)
    db.add(order); db.flush()
    audit(db, actor.id, "order.created", "order", order.id, f"Created {number} (${total:,.2f})")
    notify_staff(db, "New order received", f"Order {number} for ${total:,.2f} was placed.", "order", "/orders")
    db.commit(); return order_query(db).filter(Order.id == order.id).first()

def utc_stamp(): return datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S")

@router.patch("/{order_id}/status", response_model=OrderOut)
def update_status(order_id: int, payload: OrderStatusUpdate, db: Session = Depends(get_db), actor: User = Depends(require_permissions("orders:write"))):
    if payload.status not in STATUSES: raise HTTPException(422, "Invalid order status")
    order = db.get(Order, order_id)
    if not order: raise HTTPException(404, "Order not found")
    old = order.status
    if old != "cancelled" and payload.status == "cancelled":
        for line in order.items:
            product = db.get(Product, line.product_id)
            if product: product.stock += line.quantity
    elif old == "cancelled" and payload.status != "cancelled":
        for line in order.items:
            product = db.get(Product, line.product_id)
            if not product or product.stock < line.quantity: raise HTTPException(409, f"Insufficient stock to restore {line.product_name}")
            product.stock -= line.quantity
    order.status = payload.status
    audit(db, actor.id, "order.status_changed", "order", order.id, f"{order.order_number}: {old} → {payload.status}")
    notify_staff(db, "Order status updated", f"{order.order_number} moved from {old} to {payload.status}.", "order", "/orders")
    db.commit(); return order_query(db).filter(Order.id == order.id).first()
