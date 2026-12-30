# REST API Reference

Base URL: `http://localhost:8000/api/v1`. Interactive OpenAPI UI: `http://localhost:8000/docs`.

Authenticate with `Authorization: Bearer <access_token>`. Login/refresh also set an `HttpOnly` refresh cookie.

| Group | Method & path | Permission / auth | Notes |
|---|---|---|---|
| Health | `GET /health` | Public | Liveness JSON |
| Auth | `POST /auth/register` | Public, rate-limited | Creates `viewer` |
| Auth | `POST /auth/login` | Public, rate-limited | Body `{email,password}` |
| Auth | `POST /auth/refresh` | Refresh cookie | Rotates session |
| Auth | `POST /auth/logout` | Refresh cookie | Revokes session |
| Auth | `GET /auth/me` · `PATCH /auth/me` | Bearer | Profile + permissions |
| Auth | `POST /auth/change-password` | Bearer | Revokes other sessions |
| Auth | `POST /auth/forgot-password` · `POST /auth/reset-password` | Public, rate-limited | Single-use token |
| Auth | `GET /auth/sessions` · `DELETE /auth/sessions/{id}` | Bearer | Session management |
| Users | `GET /users` · `GET /users/{id}` | `users:read` | Search/filter/pagination |
| Users | `POST /users` · `PATCH /users/{id}` · `DELETE /users/{id}` | `users:write` | RBAC enforced |
| Catalog | `GET /categories` · `POST /categories` · `DELETE /categories/{id}` | GET bearer; write `products:write` | Category CRUD |
| Products | `GET /products` · `POST /products` · `PATCH /products/{id}` · `DELETE /products/{id}` | Read bearer; write `products:write` | Product CRUD |
| Orders | `GET /orders` · `GET /orders/{id}` · `POST /orders` · `PATCH /orders/{id}/status` | Read auth; write `orders:write` | Stock-safe orders |
| Dashboard | `GET /dashboard/summary?days=14` | `dashboard:read` | Live SQL aggregates |
| Reports | `GET /reports/summary` · `GET /reports/export.csv` | `reports:read` | Date filter and CSV |
| Notifications | `GET /notifications` · `PATCH /notifications/{id}/read` · `PATCH /notifications/read-all` · `DELETE /notifications/{id}` | Bearer (own) | Notification management |
| Settings | `GET /settings` · `PATCH /settings` | `settings:read` / `settings:write` | System policy |
| Search | `GET /search?q=` | Bearer | Permission-filtered |
