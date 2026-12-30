from datetime import datetime
from decimal import Decimal
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator
import re

class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)

def validate_password(value: str) -> str:
    if len(value) < 8 or not re.search(r"[A-Z]", value) or not re.search(r"[a-z]", value) or not re.search(r"\d", value):
        raise ValueError("Password must be at least 8 characters with uppercase, lowercase and a digit")
    return value

class Page(BaseModel):
    items: list
    total: int
    page: int
    pages: int

class UserOut(ORMModel):
    id: int; name: str; email: EmailStr; role: str; is_active: bool; language: str; created_at: datetime

class UserCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100); email: EmailStr; password: str = Field(min_length=8, max_length=128)
    role: str = "viewer"; is_active: bool = True; language: str = "en"
    @field_validator("password")
    @classmethod
    def pwd(cls, v): return validate_password(v)

class UserUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=100); email: EmailStr | None = None
    role: str | None = None; is_active: bool | None = None; language: str | None = None

class PasswordChange(BaseModel):
    current_password: str; new_password: str = Field(min_length=8, max_length=128)
    @field_validator("new_password")
    @classmethod
    def pwd(cls, v): return validate_password(v)

class RegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=100); email: EmailStr; password: str = Field(min_length=8, max_length=128)
    @field_validator("password")
    @classmethod
    def pwd(cls, v): return validate_password(v)

class LoginRequest(BaseModel):
    email: EmailStr; password: str
class TokenResponse(BaseModel):
    access_token: str; token_type: str = "bearer"; user: UserOut
class ForgotRequest(BaseModel):
    email: EmailStr
class ResetRequest(BaseModel):
    token: str; password: str = Field(min_length=8, max_length=128)
    @field_validator("password")
    @classmethod
    def pwd(cls, v): return validate_password(v)

class SessionOut(ORMModel):
    id: str; user_agent: str; ip_address: str; created_at: datetime; expires_at: datetime; revoked_at: datetime | None
class CategoryOut(ORMModel):
    id: int; name: str; description: str
class CategoryCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100); description: str = Field(default="", max_length=255)
class ProductOut(ORMModel):
    id: int; name: str; sku: str; category_id: int; price: Decimal; stock: int; status: str; created_at: datetime; category: CategoryOut | None = None
class ProductCreate(BaseModel):
    name: str = Field(min_length=2, max_length=160); sku: str = Field(min_length=2, max_length=60); category_id: int
    price: float = Field(ge=0, le=100000000); stock: int = Field(ge=0, le=10000000); status: str = "active"
class ProductUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=160); sku: str | None = Field(default=None, min_length=2, max_length=60)
    category_id: int | None = None; price: float | None = Field(default=None, ge=0, le=100000000)
    stock: int | None = Field(default=None, ge=0, le=10000000); status: str | None = None
class OrderItemInput(BaseModel):
    product_id: int; quantity: int = Field(ge=1, le=10000)
class OrderCreate(BaseModel):
    customer_id: int; items: list[OrderItemInput] = Field(min_length=1); shipping_address: str = Field(default="", max_length=300)
class OrderItemOut(ORMModel):
    id: int; product_id: int; product_name: str; unit_price: Decimal; quantity: int
class OrderOut(ORMModel):
    id: int; order_number: str; customer_id: int; status: str; total: Decimal; shipping_address: str; created_at: datetime
    customer: UserOut | None = None; items: list[OrderItemOut] = []
class OrderStatusUpdate(BaseModel):
    status: str
class NotificationOut(ORMModel):
    id: int; title: str; message: str; type: str; link: str; is_read: bool; created_at: datetime
class SystemSettingsOut(BaseModel):
    system_name: str; support_email: str; default_currency: str; low_stock_threshold: int; allow_registration: bool; default_language: str
class SystemSettingsUpdate(BaseModel):
    system_name: str | None = Field(default=None, min_length=2, max_length=80); support_email: EmailStr | None = None
    default_currency: str | None = Field(default=None, min_length=3, max_length=3); low_stock_threshold: int | None = Field(default=None, ge=0, le=100000)
    allow_registration: bool | None = None; default_language: str | None = None
