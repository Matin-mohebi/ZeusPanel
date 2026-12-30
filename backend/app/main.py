from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError
from app.database.migrate import run_migrations
from app.core.config import get_settings
from app.core.rate_limit import RateLimitMiddleware
from app.core.security import hash_password
from app.database.session import engine, SessionLocal, Base
from app.models.entities import User, SystemSetting
from app.routers import auth, users, products, orders, dashboard, notifications, settings, search

@asynccontextmanager
async def lifespan(app: FastAPI):
    run_migrations()
    db = SessionLocal()
    try:
        cfg = get_settings()
        if not db.query(User).filter(User.email == cfg.admin_email.lower()).first():
            db.add(User(name=cfg.admin_name, email=cfg.admin_email.lower(), hashed_password=hash_password(cfg.admin_password), role="admin"))
            db.commit()
        defaults = {"system_name": "ZeusPanel", "support_email": "support@zeuspanel.example.com", "default_currency": "USD", "low_stock_threshold": 10, "allow_registration": True, "default_language": "en"}
        import json
        for k, v in defaults.items():
            if not db.get(SystemSetting, k): db.add(SystemSetting(key=k, value=json.dumps(v)))
        db.commit()
    finally:
        db.close()
    yield

cfg = get_settings()
app = FastAPI(title="ZeusPanel API", version="1.0.0", description="ZeusPanel REST API — Power Beyond Management", docs_url="/docs", openapi_url="/openapi.json", lifespan=lifespan)
app.add_middleware(RateLimitMiddleware, limit=60, window_seconds=60)
app.add_middleware(GZipMiddleware, minimum_size=1024)
app.add_middleware(CORSMiddleware, allow_origins=cfg.cors_list, allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    if cfg.environment == "production":
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response

@app.exception_handler(SQLAlchemyError)
async def database_exception_handler(request: Request, exc: SQLAlchemyError):
    return JSONResponse(status_code=500, content={"detail": "A database error occurred"})

PREFIX = "/api/v1"
app.include_router(auth.router, prefix=PREFIX)
app.include_router(users.router, prefix=PREFIX)
app.include_router(products.router, prefix=PREFIX)
app.include_router(orders.router, prefix=PREFIX)
app.include_router(dashboard.router, prefix=PREFIX)
app.include_router(notifications.router, prefix=PREFIX)
app.include_router(settings.router, prefix=PREFIX)
app.include_router(search.router, prefix=PREFIX)

@app.get("/health", tags=["System"])
def health():
    return {"status": "ok", "service": "zeuspanel-api"}
