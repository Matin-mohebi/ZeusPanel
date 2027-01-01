# Execution Roadmap

All ten requested stages (architecture, design system, scaffold, frontend, backend, database/Alembic, API integration, JWT/RBAC, tests and GitHub packaging) are complete in v1.0.0.

## v1.2.0 — Local Server Mode + every platform (done, pending release)
- Embedded on-device engine (TypeScript) implementing the full UI API surface
  with on-device persistence: installed Android, iPhone PWA, Windows, macOS
  and Linux apps run their server on the device; no backend/address needed.
  First account becomes admin (no default password), optional labelled demo
  data, salted PBKDF2 password hashing, rotating hashed session tokens.
- Remote-server mode remains available on the login screen; mode persists.
- Backup export/import (validated JSON, same format on every platform) and
  QR/share-link + file transfer of server/appearance configuration.
- Installers: Android APK, Windows NSIS, macOS DMG (arm64 + x64), Linux
  AppImage + deb, Web PWA (iPhone Add to Home Screen), Capacitor iOS project
  checked in CI with an unsigned simulator build (native IPA needs Apple
  signing/TestFlight). SHA256 checksums for every artifact.
- Features: KPI sparklines/trends, order-status funnel, top customers,
  revenue by category, low-stock alerts, activity/audit history (local +
  backend `/activities`), command-palette actions, shortcut help, accent
  colors, online/offline + local-mode indicators, PWA install prompt,
  product duplicate/quick-stock/CSV export+import, user CSV export, list
  sorting, bulk notification actions, printable order invoices.

## Next ideas
1. Signed store builds (Play Store AAB, Apple TestFlight, Windows/macOS code signing + notarization).
2. OAuth2/OIDC SSO and TOTP 2FA.
3. WebSocket/SSE live notifications.
4. Redis rate limiting and background email queue.
5. Custom per-permission roles and tenant scoping.
6. Optional encrypted local database / device-keychain-backed storage.
