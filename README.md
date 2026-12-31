# ZeusPanel

> **Power Beyond Management**

A production-minded, open-source admin dashboard with a decoupled **React + TypeScript + Vite** frontend and a **FastAPI + SQLAlchemy + PostgreSQL/SQLite** REST backend.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE) [![Python](https://img.shields.io/badge/Python-3.12-3776ab)](backend) [![React](https://img.shields.io/badge/React-18-61dafb)](frontend)

![ZeusPanel dark dashboard](https://www.kimi.ai/apiv2-files/sign-obj/kimi-fs%2Ffiles%2Fblob%2F326fff2787a741894c6442f4166cc876e07b8f6bb17e73bd66640fbe0be7d36e?filename=02-dashboard-dark.png&sig=cSHs1XxpGBlACtLpbGYtnlRQPK3BYzxNVtQzzmi8HD8=&t=o)

## Why ZeusPanel
- **Real data only:** dashboard and report figures are calculated from live SQL aggregates. Demo rows are optional and inserted into the same database tables.
- **Bilingual by design:** complete English and Persian dictionaries, automatic `LTR`/`RTL` document direction, logical CSS properties and self-hosted fonts.
- **Security first:** Argon2id password hashing, short-lived JWT access tokens, rotating `HttpOnly` refresh sessions, per-device revocation, single-use password-reset tokens, role-based permissions, rate limiting and security headers.
- **No decorative controls:** every button, filter, modal, export and navigation item performs a real action against the API.

## Feature map
| Module | Capabilities |
|---|---|
| Dashboard | Users, orders, products and revenue KPIs; 7/14/30-day revenue/order chart; user growth; status breakdown; activity feed; low-stock alerts |
| Users | Search, role/status filter, pagination, create/edit/delete, active toggle, roles (`admin`, `manager`, `viewer`) |
| Products | CRUD, SKU normalization, category create/delete, price/stock/status management, low-stock highlighting |
| Orders | Search/filter, server-priced order creation, itemized detail drawer, fulfillment status, stock-safe cancellation/restoration |
| Authentication | Registration, login/logout, forgot/reset password, password change, active sessions, private routes and RBAC |
| Notifications | Order, user and system alerts, unread count, read/unread filter, mark one/all read, delete and deep-link navigation |
| Reports | Date-range filtering, revenue/order/user/AOV metrics, charts, top products and CSV export |
| Settings | Profile, password, dark/light theme, English/Persian language, sessions, persisted system-wide policy |

## Downloads — Web, Android & Windows installers

All three builds are produced on GitHub-hosted runners by
[`.github/workflows/release.yml`](.github/workflows/release.yml):

| Platform | File | How to install |
|---|---|---|
| Web (PWA) | `zeuspanel-web.zip` | Unzip and serve the folder with any static host / nginx; installable from the browser as a PWA |
| Android | `ZeusPanel-android-debug.apk` | Copy to the phone and install (debug-signed, not Play-Store signed; allow "install unknown apps") |
| Windows | `ZeusPanel-Setup-<version>.exe` | Run the NSIS installer (unsigned; if SmartScreen warns, choose "More info → Run anyway") |

**Get the files:** open the repository's **Actions** tab → **Release installers
(Web / Android / Windows)** → **Run workflow** (optionally enter your API URL to
bake it in), wait for the three jobs, then download the artifacts from the run
page. Pushing a version tag such as `v1.1.0` additionally publishes the same
files under **Releases**.

**First launch (Android/Windows):** the apps are clients — they need a running
ZeusPanel backend. On the login screen open **Server** and enter your server
address (e.g. `https://panel.example.com`); it is stored on the device. For a
cross-origin HTTPS API, set `COOKIE_SAMESITE=none` on the backend so the
rotating refresh cookie is sent from the apps (the native app origins
`https://localhost`, `capacitor://localhost` and `http://127.0.0.1:47821` are
in the default `CORS_ORIGINS`). With plain-HTTP/LAN APIs, login works but the
session may not refresh after the access token expires — use HTTPS in production.

Local packaging: `cd frontend && npm run android:apk` (needs JDK 17 + Android
SDK) or `npm run dist:win` (on Windows). Press **Ctrl/⌘+K** anywhere in the
app for the command palette (page jump + live search).

## Screenshots
| Dark dashboard | Persian · Light mode (RTL) |
|---|---|
| ![ZeusPanel dark dashboard](https://www.kimi.ai/apiv2-files/sign-obj/kimi-fs%2Ffiles%2Fblob%2F326fff2787a741894c6442f4166cc876e07b8f6bb17e73bd66640fbe0be7d36e?filename=02-dashboard-dark.png&sig=cSHs1XxpGBlACtLpbGYtnlRQPK3BYzxNVtQzzmi8HD8=&t=o) | ![ZeusPanel Persian RTL](https://www.kimi.ai/apiv2-files/sign-obj/kimi-fs%2Ffiles%2Fblob%2F5847e595284080829e1fd74967a4890f802b11e94809683877c00bda26eade5e?filename=05-dashboard-fa-light.png&sig=0pV23ruQn59Dnrlxdyv4LOswmBb84kZpzLddjMvd8-A=&t=o) |

## Tech stack
**Frontend:** React 18, TypeScript 5 (strict), Vite 6, Tailwind CSS 3, Recharts 3, Lucide Icons, Vitest, PWA manifest/service worker, Capacitor 7 (Android) and Electron 33 + electron-builder NSIS (Windows).  
**Backend:** Python 3.12, FastAPI, SQLAlchemy 2, Pydantic v2, Alembic, PyJWT, pwdlib (Argon2id).  
**Database:** SQLite for local development/tests; PostgreSQL 17 (via `psycopg` 3) for production.

## Quick start — local development

### Prerequisites
Python 3.12+ and Node.js 20+.

### 1. Backend
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```
- API health: <http://localhost:8000/health>
- OpenAPI docs: <http://localhost:8000/docs>
- Default admin: `admin@zeuspanel.example.com` / `Admin123!ChangeMe` (**change this password**).

Optional demo dataset:
```bash
python -m app.seed
```
Demo user password: `DemoPass123!`.

### 2. Frontend (second terminal)
```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```
Open <http://localhost:5173>.

## Quick start — Docker + PostgreSQL
```bash
cp .env.example .env
docker compose up --build
```
Open <http://localhost:8080>.

To load demo data in Docker:
```bash
docker compose exec backend python -m app.seed
```

## RBAC
| Permission | Admin | Manager | Viewer |
|---|---|---|---|
| Dashboard, products, orders & reports read | ✓ | ✓ | ✓ |
| Users list/read | ✓ | ✓ | — |
| Product/category & order writes | ✓ | ✓ | — |
| User management, system settings write | ✓ | — | — |

## Tests and builds
```bash
cd backend && pytest -q
cd frontend && npx vitest run && npm run build
```

## CI & releases
`.github/workflows/ci.yml` runs backend pytest and frontend tests/build on
every push to `main` and on pull requests. `.github/workflows/release.yml`
builds the Web/Android/Windows installers (see Downloads above).

## Documentation
- [Architecture & ADRs](docs/ARCHITECTURE.md)
- [Design system & RTL](docs/DESIGN_SYSTEM.md)
- [REST API reference](docs/API.md) (plus live Swagger `/docs`)
- [Roadmap & stage status](docs/ROADMAP.md)
- [Contributing](CONTRIBUTING.md) · [Security policy](SECURITY.md)

### راهنمای سریع فارسی
پس از اجرای Backend و Frontend و باز کردن `http://localhost:5173`، با ایمیل `admin@zeuspanel.example.com` و رمز تعیین‌شده در `backend/.env` وارد شوید. با آیکون زبان در نوار بالا، رابط به فارسی و **راست‌چین (RTL)** تغییر می‌کند و داده‌ها مستقیماً از API و دیتابیس خوانده می‌شوند. برای اطلاعات نمونه در دیتابیس، دستور `python -m app.seed` را در پوشهٔ `backend` اجرا کنید.

### دانلود نسخه‌های نصبی (وب، اندروید، ویندوز)
از تب **Actions** ریپو، ورک‌فلوی **Release installers** را با **Run workflow** اجرا کنید؛ بعد از پایان هر سه جاب، فایل‌ها را از همان صفحه دانلود کنید: `zeuspanel-web.zip` برای وب، `ZeusPanel-android-debug.apk` برای اندروید و `ZeusPanel-Setup-*.exe` برای ویندوز. با پوش تگ نسخه (مثل `v1.1.0`) همین فایل‌ها در **Releases** هم منتشر می‌شوند. در اولین اجرای اپ اندروید/ویندوز، در صفحه ورود بخش **سرور** را باز و آدرس سرور خودتان را وارد کنید. میانبر **Ctrl+K** هم پالت فرمان (پرش به صفحه‌ها و جستجوی زنده) را باز می‌کند.

## License
Released under the [MIT License](LICENSE).
