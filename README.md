# ZeusPanel

> **Power Beyond Management**

A production-minded, open-source admin dashboard with a decoupled **React + TypeScript + Vite** frontend and a **FastAPI + SQLAlchemy + PostgreSQL/SQLite** REST backend. **New in v1.2.0 — Local Server Mode:** the installed apps run their server **on the device itself** (phone, iPhone PWA, Windows, Mac or Linux computer), so no backend and no server address are needed. A remote server remains available as an option.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE) [![Python](https://img.shields.io/badge/Python-3.12-3776ab)](backend) [![React](https://img.shields.io/badge/React-18-61dafb)](frontend)

![ZeusPanel dark dashboard](https://www.kimi.ai/apiv2-files/sign-obj/kimi-fs%2Ffiles%2Fblob%2F326fff2787a741894c6442f4166cc876e07b8f6bb17e73bd66640fbe0be7d36e?filename=02-dashboard-dark.png&sig=cSHs1XxpGBlACtLpbGYtnlRQPK3BYzxNVtQzzmi8HD8=&t=o)

## Why ZeusPanel
- **Device-as-server:** Android, iPhone (PWA), Windows, macOS and Linux builds embed a full local engine (auth, RBAC, CRUD, orders with stock-safe cancel/restore, reports, notifications, search) persisted on-device. First account created becomes admin; no default password.
- **Real data only:** dashboard and report figures are calculated from live aggregates (SQL remotely, the local engine on-device). Demo rows are optional, clearly labelled, and inserted into the same tables.
- **Bilingual by design:** complete English and Persian dictionaries, automatic `LTR`/`RTL` document direction, logical CSS properties and self-hosted fonts.
- **Security first:** Argon2id password hashing, short-lived JWT access tokens, rotating `HttpOnly` refresh sessions, per-device revocation, single-use password-reset tokens, role-based permissions, rate limiting and security headers.
- **No decorative controls:** every button, filter, modal, export and navigation item performs a real action against the API.

## Feature map
| Module | Capabilities |
|---|---|
| Dashboard | KPI cards with sparklines + trend, 7/14/30-day revenue/order charts, user growth, order-status funnel, low-stock alerts, top customers, revenue by category |
| Users | Search, role/status filter, pagination, create/edit/delete, active toggle, roles (`admin`, `manager`, `viewer`) |
| Products | CRUD, SKU normalization, categories, duplicate, quick stock +/−, sorting, CSV export + validated CSV import |
| Orders | Search/filter/sort, server-priced creation, itemized detail, printable invoice, fulfillment status, stock-safe cancellation/restoration |
| Authentication | Registration, login/logout, forgot/reset password, password change, active sessions, private routes and RBAC |
| Notifications | Alerts with unread count, read/unread filter, bulk select mark-read/delete, deep-link navigation |
| Reports | Date-range filtering, revenue/order/user/AOV metrics, charts, top products and CSV export |
| Settings | Profile, password, theme + accent colors, English/Persian, sessions, system policy, local backup export/import, QR/share-link config transfer |
| Activity | Searchable audit history of sign-ins and changes (local engine and backend `/activities`) |
| Command palette | Ctrl/⌘+K: page jump, live search, create product/order/user, theme/language toggle, local backup; `?` shows shortcut help |

## Downloads — install on everything

All builds are produced on GitHub-hosted runners by
[`.github/workflows/release.yml`](.github/workflows/release.yml), each with a
`.sha256` checksum file. **Local Server Mode is the default in every
installed app**: first launch asks you to create your admin account (the
first account becomes admin; there is no default password), optionally with
clearly-labelled demo data. Your data stays on that device; move it between
devices with **Settings → Data & backup** (JSON export/import, same format
everywhere) and transfer server/appearance configuration with the QR code /
share link there. To use a hosted backend instead, choose **Server mode →
Remote server** on the login screen and enter its address.

| Platform | File | How to install |
|---|---|---|
| Android | `ZeusPanel-android-debug.apk` | Copy to the phone and install (debug-signed, not Play-Store signed; allow "install unknown apps") |
| iPhone / iPad | Web build (PWA) | Open the served web build in **Safari → Share → Add to Home Screen**. Full app incl. Local Server Mode, no Apple Developer account needed |
| iPhone (native) | — | A native IPA requires Apple signing (paid Apple Developer account + TestFlight, or sideloading), so no freely-installable IPA is published. CI builds/checks the Capacitor iOS project with an unsigned simulator build; with a developer account, `npm run cap:sync:ios` + Xcode produces a signed build |
| Windows | `ZeusPanel-Setup-<version>.exe` | Run the NSIS installer (unsigned; if SmartScreen warns, choose "More info → Run anyway") |
| macOS | `ZeusPanel-<version>-arm64.dmg` / `-x64.dmg` | Open the DMG for your chip (Apple Silicon / Intel), drag to Applications (unsigned; right-click → Open on first launch) |
| Linux | `ZeusPanel-<version>-x86_64.AppImage` / `.deb` | `chmod +x` the AppImage and run it, or install the `.deb` |
| Web (PWA) | `zeuspanel-web.zip` | Unzip and serve the folder with any static host / nginx; installable from the browser as a PWA |

**Get the files:** open the repository's **Actions** tab → **Release installers**
→ **Run workflow**, wait for the jobs, then download the artifacts from the
run page. Pushing a version tag such as `v1.2.0` additionally publishes the
same files (with checksums) under **Releases**.

**Remote mode notes:** for a cross-origin HTTPS API, set
`COOKIE_SAMESITE=none` on the backend so the rotating refresh cookie is sent
from the apps (the native app origins `https://localhost`,
`capacitor://localhost` and `http://127.0.0.1:47821` are in the default
`CORS_ORIGINS`). With plain-HTTP/LAN APIs, login works but the session may
not refresh after the access token expires — use HTTPS in production.

**Local-mode security, honestly:** passwords are salted PBKDF2-HMAC-SHA-256
hashes and tokens are stored hashed, but the database lives in the app's
on-device storage — anyone with unlocked access to the device/profile can
read or tamper with it, and password reset shows its token on-device (no
mail server). Backup files contain password hashes; keep them private. For
shared/team use, run the backend and use Remote server mode.

Local packaging: `cd frontend && npm run android:apk` (JDK 17 + Android SDK),
`npm run cap:sync:ios` (macOS + Xcode), `npm run dist:win` (Windows),
`npm run dist:mac` (macOS), `npm run dist:linux` (Linux). Press **Ctrl/⌘+K**
anywhere in the app for the command palette, `?` for shortcut help.

## Screenshots
| Dark dashboard | Persian · Light mode (RTL) |
|---|---|
| ![ZeusPanel dark dashboard](https://www.kimi.ai/apiv2-files/sign-obj/kimi-fs%2Ffiles%2Fblob%2F326fff2787a741894c6442f4166cc876e07b8f6bb17e73bd66640fbe0be7d36e?filename=02-dashboard-dark.png&sig=cSHs1XxpGBlACtLpbGYtnlRQPK3BYzxNVtQzzmi8HD8=&t=o) | ![ZeusPanel Persian RTL](https://www.kimi.ai/apiv2-files/sign-obj/kimi-fs%2Ffiles%2Fblob%2F5847e595284080829e1fd74967a4890f802b11e94809683877c00bda26eade5e?filename=05-dashboard-fa-light.png&sig=0pV23ruQn59Dnrlxdyv4LOswmBb84kZpzLddjMvd8-A=&t=o) |

## Tech stack
**Frontend:** React 18, TypeScript 5 (strict), Vite 6, Tailwind CSS 3, Recharts 3, Lucide Icons, Vitest, PWA manifest/service worker, Capacitor 7 (Android + iOS) and Electron 33 + electron-builder (Windows NSIS, macOS DMG arm64/x64, Linux AppImage/deb), embedded TypeScript local-server engine with on-device persistence.  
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
**حالت سرور محلی (جدید در نسخهٔ ۱.۲):** اپ نصب‌شده روی اندروید، آیفون (PWA)، ویندوز، مک و لینوکس سرورش را روی خودِ دستگاه اجرا می‌کند؛ نه بک‌اند لازم است نه آدرس سرور. در اولین اجرا حساب مدیر را خودت می‌سازی (اولین حساب، ادمین می‌شود و رمز پیش‌فرضی وجود ندارد) و در صورت تمایل دادهٔ نمونهٔ مشخص‌شده اضافه می‌شود. برای جابه‌جایی داده بین گوشی و کامپیوتر از **تنظیمات ← داده و پشتیبان** خروجی/ورودی JSON بگیر و پیکربندی سرور و ظاهر را با کد QR یا لینک اشتراک همان بخش منتقل کن. اگر سرور راه‌دور داری، در صفحهٔ ورود **حالت سرور ← سرور راه‌دور** را انتخاب و آدرسش را وارد کن.

برای اجرای توسعه‌ای، پس از اجرای Backend و Frontend و باز کردن `http://localhost:5173`، با ایمیل `admin@zeuspanel.example.com` و رمز تعیین‌شده در `backend/.env` وارد شوید. با آیکون زبان در نوار بالا، رابط به فارسی و **راست‌چین (RTL)** تغییر می‌کند.

### دانلود و نصب روی همه‌چیز (اندروید، آیفون، ویندوز، مک، لینوکس، وب)
از تب **Actions** ریپو، ورک‌فلوی **Release installers** را با **Run workflow** اجرا کنید؛ بعد از پایان جاب‌ها، فایل‌ها را همراه فایل‌های چک‌سام `.sha256` از همان صفحه دانلود کنید. با پوش تگ نسخه (مثل `v1.2.0`) همین فایل‌ها در **Releases** هم منتشر می‌شوند.

- **اندروید:** فایل `ZeusPanel-android-debug.apk` را نصب کنید (امضای دیباگ؛ اجازهٔ نصب از منابع نامشخص لازم است).
- **آیفون/آیپد:** نسخهٔ وب را در سافاری باز کنید ← **Share ← Add to Home Screen**. اپ کامل با سرور محلی نصب می‌شود و حساب توسعه‌دهندهٔ اپل لازم نیست. نسخهٔ نیتیو (IPA) نیازمند امضای اپل و TestFlight یا سایدلود است، برای همین IPA آزاد منتشر نمی‌شود؛ پروژهٔ iOS در CI با بیلد شبیه‌سازِ بدون امضا بررسی می‌شود.
- **ویندوز:** نصاب `ZeusPanel-Setup-*.exe` را اجرا کنید (بدون امضا؛ در هشدار SmartScreen گزینهٔ «More info ← Run anyway»).
- **مک:** فایل DMG متناسب با چیپ (`arm64` برای اپل سیلیکون، `x64` برای اینتل) را باز و اپ را به Applications بکشید (بدون امضا؛ اولین بار راست‌کلیک ← Open).
- **لینوکس:** فایل AppImage را با `chmod +x` اجرایی و اجرا کنید، یا بستهٔ `.deb` را نصب کنید.
- **وب:** فایل `zeuspanel-web.zip` را روی هر هاست استاتیک سرو کنید؛ به‌صورت PWA هم نصب می‌شود.

میانبر **Ctrl+K** پالت فرمان (پرش به صفحه‌ها، جستجوی زنده، ساخت سریع محصول/سفارش/کاربر، تغییر پوسته و زبان، پشتیبان محلی) و کلید **؟** راهنمای میانبرها را باز می‌کند.

## License
Released under the [MIT License](LICENSE).
