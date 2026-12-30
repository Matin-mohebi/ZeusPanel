"""Optional demo dataset. Every metric is still calculated from real database rows."""
from datetime import datetime, timedelta, timezone
from app.database.session import SessionLocal
from app.core.security import hash_password
from app.models.entities import User, Category, Product, Order, OrderItem, Activity

def seed_demo():
    from app.database.migrate import run_migrations
    run_migrations(); db = SessionLocal()
    try:
        if db.query(Product).count() > 0: print("Database already contains products; demo seed skipped."); return
        now = datetime.now(timezone.utc).replace(tzinfo=None)
        names = [("Sara Karimi", "sara@example.com", "manager"), ("Arman Mehrabi", "arman@example.com", "viewer"), ("Mina Rezaei", "mina@example.com", "viewer"), ("David Chen", "david@example.com", "viewer"), ("Elena Rossi", "elena@example.com", "manager"), ("Nima Azizi", "nima@example.com", "viewer"), ("Sophia Miller", "sophia@example.com", "viewer"), ("Kian Mohammadi", "kian@example.com", "viewer")]
        users = []
        for i, (name, email, role) in enumerate(names):
            u = User(name=name, email=email, role=role, hashed_password=hash_password("DemoPass123!"), is_active=i != 6, created_at=now - timedelta(days=(i * 3 + 2)))
            db.add(u); users.append(u)
        db.flush()
        cats = [Category(name="Infrastructure", description="Compute and network products"), Category(name="Subscriptions", description="Recurring software plans"), Category(name="Security", description="Access and protection tools")]
        db.add_all(cats); db.flush()
        pdata = [("Cloud Compute Pro", "CLD-PRO", 0, 129.0, 42), ("Edge Router X1", "NET-X1", 0, 349.0, 8), ("Team Workspace", "SUB-TEAM", 1, 49.0, 180), ("Enterprise License", "SUB-ENT", 1, 599.0, 24), ("Zero Trust Gateway", "SEC-ZT", 2, 219.0, 6), ("Hardware Key Duo", "SEC-KEY", 2, 65.0, 64)]
        products = []
        for name, sku, ci, price, stock in pdata:
            p = Product(name=name, sku=sku, category_id=cats[ci].id, price=price, stock=stock, status="active"); db.add(p); products.append(p)
        db.flush()
        statuses = ["delivered", "delivered", "shipped", "processing", "pending", "delivered", "cancelled"]
        for i in range(28):
            customer = users[i % len(users)]; p1 = products[i % len(products)]; qty = (i % 3) + 1
            created = now - timedelta(days=(27 - i) % 28, hours=i % 9); total = float(p1.price) * qty
            order = Order(order_number=f"ZP-SEED-{i+1:04d}", customer_id=customer.id, status=statuses[i % len(statuses)], total=total, shipping_address="Tehran, Iran", created_at=created, updated_at=created, items=[OrderItem(product_id=p1.id, product_name=p1.name, unit_price=p1.price, quantity=qty)])
            db.add(order); db.flush()
            db.add(Activity(actor_user_id=customer.id, action="order.created", entity="order", entity_id=str(order.id), detail=f"{order.order_number} placed ({order.status})", created_at=created))
        db.commit(); print("Demo dataset created. Demo user passwords: DemoPass123!")
    finally: db.close()

if __name__ == "__main__": seed_demo()
