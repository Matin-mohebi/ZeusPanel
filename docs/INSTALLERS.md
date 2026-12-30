# Building ZeusPanel installers

The `Build ZeusPanel installers` workflow creates three GitHub Actions artifacts:

- **Web**: production static files from `frontend/dist`, ready for a static host or web server.
- **Android**: a debug APK generated with Capacitor. For public Play Store distribution, configure a signing key and create a signed release APK/AAB.
- **Windows**: an x64 NSIS `.exe` installer built with Electron Builder.

## Required API URL

Before running the workflow, add a repository Actions variable:

1. Open **Settings → Secrets and variables → Actions → Variables**.
2. Create `VITE_API_URL`.
3. Set it to the absolute API base URL, including the version prefix, e.g. `https://api.example.com/api/v1`.

The backend must be deployed and reachable over HTTPS. Configure backend CORS to allow the web origin and the native app origins used by Capacitor/Electron. Do not put database credentials or secret keys in `VITE_API_URL`.

## Run

Open **Actions → Build ZeusPanel installers → Run workflow**. Download each artifact from the completed workflow run.

Pushing a version tag such as `v1.0.1` also starts the workflow.

## Important

The workflow builds installable clients; it does not host the FastAPI backend or PostgreSQL database. Those services must be deployed separately. The Android output is a debug APK and is not Play Store signed. The Windows installer is currently unsigned, so Windows SmartScreen may show a publisher warning.
