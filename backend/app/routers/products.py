from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload
from app.core.deps import get_current_user, require_permissions
from app.database.session import get_db
from app.models.entities import Product, Category, User
from app.schemas.common import ProductCreate, ProductUpdate, ProductOut, CategoryCreate, CategoryOut
from app.services.common import audit, paginate

router = APIRouter(tags=["Products"])

@router.get("/categories", response_model=list[CategoryOut])
def categories(db: Session = Depends(get_db), _: User = Depends(get_current_user)): return db.query(Category).order_by(Category.name).all()

@router.post("/categories", response_model=CategoryOut, status_code=201)
def create_category(payload: CategoryCreate, db: Session = Depends(get_db), actor: User = Depends(require_permissions("products:write"))):
    if db.query(Category).filter(Category.name == payload.name.strip()).first(): raise HTTPException(409, "Category already exists")
    cat = Category(name=payload.name.strip(), description=payload.description); db.add(cat); db.commit(); db.refresh(cat); return cat

@router.delete("/categories/{category_id}", status_code=204)
def delete_category(category_id: int, db: Session = Depends(get_db), actor: User = Depends(require_permissions("products:write"))):
    cat = db.get(Category, category_id)
    if not cat: raise HTTPException(404, "Category not found")
    if cat.products: raise HTTPException(409, "Category contains products")
    db.delete(cat); db.commit()

@router.get("/products")
def list_products(q: str = "", category_id: int | None = None, status: str = "", page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=100), db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    query = db.query(Product).options(joinedload(Product.category))
    if q: query = query.filter(or_(Product.name.ilike(f"%{q}%"), Product.sku.ilike(f"%{q}%")))
    if category_id: query = query.filter(Product.category_id == category_id)
    if status: query = query.filter(Product.status == status)
    result = paginate(query.order_by(Product.created_at.desc()), page, page_size)
    result["items"] = [ProductOut.model_validate(p) for p in result["items"]]; return result

def validate_product(db: Session, data: dict):
    if "status" in data and data["status"] not in {"active", "draft", "archived"}: raise HTTPException(422, "Invalid product status")
    if "category_id" in data and not db.get(Category, data["category_id"]): raise HTTPException(404, "Category not found")
    if "sku" in data: data["sku"] = data["sku"].strip().upper()

@router.post("/products", response_model=ProductOut, status_code=201)
def create_product(payload: ProductCreate, db: Session = Depends(get_db), actor: User = Depends(require_permissions("products:write"))):
    data = payload.model_dump(); validate_product(db, data)
    if db.query(Product).filter(Product.sku == data["sku"]).first(): raise HTTPException(409, "SKU already exists")
    p = Product(**data); db.add(p); db.flush(); audit(db, actor.id, "product.created", "product", p.id, f"Created {p.name}")
    db.commit(); return db.query(Product).options(joinedload(Product.category)).filter(Product.id == p.id).first()

@router.patch("/products/{product_id}", response_model=ProductOut)
def update_product(product_id: int, payload: ProductUpdate, db: Session = Depends(get_db), actor: User = Depends(require_permissions("products:write"))):
    p = db.get(Product, product_id)
    if not p: raise HTTPException(404, "Product not found")
    data = payload.model_dump(exclude_unset=True); validate_product(db, data)
    if "sku" in data and db.query(Product).filter(Product.sku == data["sku"], Product.id != p.id).first(): raise HTTPException(409, "SKU already exists")
    for k, v in data.items(): setattr(p, k, v)
    audit(db, actor.id, "product.updated", "product", p.id, f"Updated {p.name}"); db.commit()
    return db.query(Product).options(joinedload(Product.category)).filter(Product.id == p.id).first()

@router.delete("/products/{product_id}", status_code=204)
def delete_product(product_id: int, db: Session = Depends(get_db), actor: User = Depends(require_permissions("products:write"))):
    from app.models.entities import OrderItem
    p = db.get(Product, product_id)
    if not p: raise HTTPException(404, "Product not found")
    if db.query(OrderItem).filter(OrderItem.product_id == p.id).first(): raise HTTPException(409, "Product belongs to orders; archive it instead")
    db.delete(p); audit(db, actor.id, "product.deleted", "product", product_id, f"Deleted {p.name}"); db.commit()
