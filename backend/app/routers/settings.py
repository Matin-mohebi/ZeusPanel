import json
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.core.deps import require_permissions
from app.database.session import get_db
from app.models.entities import SystemSetting, User
from app.schemas.common import SystemSettingsOut, SystemSettingsUpdate
from app.services.common import audit, valid_lang

router = APIRouter(prefix="/settings", tags=["Settings"])
DEFAULTS = {"system_name": "ZeusPanel", "support_email": "support@zeuspanel.example.com", "default_currency": "USD", "low_stock_threshold": 10, "allow_registration": True, "default_language": "en"}

def get_setting_value(db: Session, key: str, default=None):
    row = db.get(SystemSetting, key); return json.loads(row.value) if row else default

def all_settings(db: Session): return {k: get_setting_value(db, k, v) for k, v in DEFAULTS.items()}

@router.get("", response_model=SystemSettingsOut)
def get_settings(db: Session = Depends(get_db), _: User = Depends(require_permissions("settings:read"))): return all_settings(db)

@router.patch("", response_model=SystemSettingsOut)
def update_settings(payload: SystemSettingsUpdate, db: Session = Depends(get_db), actor: User = Depends(require_permissions("settings:write"))):
    data = payload.model_dump(exclude_unset=True)
    if "default_language" in data: valid_lang(data["default_language"])
    for key, value in data.items():
        row = db.get(SystemSetting, key)
        if row: row.value = json.dumps(value)
        else: db.add(SystemSetting(key=key, value=json.dumps(value)))
    audit(db, actor.id, "settings.updated", "settings", "system", ", ".join(data.keys())); db.commit(); return all_settings(db)
