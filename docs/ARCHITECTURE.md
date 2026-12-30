# Architecture

Decoupled React SPA communicating with a layered FastAPI REST API (`/api/v1`).

- `routers/`: HTTP and permission dependencies.
- `schemas/`: Pydantic validation.
- `services/`: sessions, audit log, notifications and mail.
- `models/`: SQLAlchemy ORM.
- `database/` + Alembic: schema migrations at startup.

Orders compute prices from database values and adjust stock transactionally. Passwords use Argon2id; rotating refresh tokens are stored hashed in an HttpOnly cookie. RBAC roles: admin, manager, viewer. SQLite is used in development and PostgreSQL in production.
