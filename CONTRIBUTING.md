# Contributing to ZeusPanel

Thanks for helping improve ZeusPanel! Contributions of code, translations, tests and documentation are welcome.

## Workflow
1. Fork the repository and branch from `main` using `feat/...`, `fix/...` or `docs/...`.
2. Keep routers thin: business logic belongs in `services/`, schemas in `schemas/`, persistence in `models/`.
3. Every schema change must include an Alembic migration (`alembic revision --autogenerate -m "..."`), reviewed by hand.
4. Every user-facing action must call a real API — no dead controls or hardcoded dashboard statistics.
5. Preserve permission checks on both backend dependencies and frontend controls.
6. Add or update tests and run `pytest -q`, `npx vitest run` and `npm run build` before opening a PR.
7. Describe the motivation, trade-offs and test evidence in your pull request.

## Code style
Python: type annotations, PEP 8, 4-space indentation. TypeScript: strict mode, functional components and shared API helpers. User-facing strings belong in `src/i18n`.
