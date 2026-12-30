# Security Policy

## Supported versions
Security fixes target the latest release on `main`.

## Reporting a vulnerability
Do not open public issues for vulnerabilities. Use GitHub's **Private vulnerability reporting** feature on this repository and include reproduction steps and affected versions.

## Production checklist
- Set a high-entropy `SECRET_KEY` and change `ADMIN_PASSWORD` before first startup.
- Set `ENVIRONMENT=production` and `DEBUG=false`.
- Serve exclusively over HTTPS; cookies automatically become `Secure` in production.
- Configure exact `CORS_ORIGINS`, run behind Nginx/another trusted proxy, and set `SMTP_HOST` (and SMTP credentials) for password-reset email delivery.
- Rate limiting is process-local; for multi-worker deployments enforce shared IP rate limits at the reverse proxy or Redis gateway.
