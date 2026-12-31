from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    app_name: str = "ZeusPanel"
    environment: str = "development"
    debug: bool = True
    secret_key: str = "development-only-secret-change-me"
    access_token_expire_minutes: int = 15
    refresh_token_expire_days: int = 7
    database_url: str = "sqlite:///./zeuspanel.db"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,https://localhost,capacitor://localhost,http://127.0.0.1:47821"
    # "lax" (default, same-site web) or "none" for cross-origin native apps;
    # "none" forces Secure cookies, so the API must be served over HTTPS.
    cookie_samesite: str = "lax"
    admin_email: str = "admin@zeuspanel.example.com"
    admin_password: str = "Admin123!ChangeMe"
    admin_name: str = "Zeus Admin"
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_from: str = "ZeusPanel <noreply@zeuspanel.example.com>"
    frontend_url: str = "http://localhost:5173"
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def cors_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

@lru_cache
def get_settings() -> Settings:
    return Settings()
