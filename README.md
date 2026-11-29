# Ninaivodu

React task planner and private daily diary with a FastAPI backend.

For the full architecture, frontend/backend flows, API, database model,
configuration, and deployment notes, see
[PROJECT_DOCUMENTATION.md](../Docs/PROJECT_DOCUMENTATION.md).

## Run locally

```powershell
python -m venv ..\.venv
..\.venv\Scripts\Activate.ps1
python -m pip install -r backend\requirements.txt
if (!(Test-Path backend\.env)) { Copy-Item backend\.env.example backend\.env }
Set-Location backend
uvicorn app.main:app --reload
```

Open `http://127.0.0.1:8000/docs` for the interactive API documentation.

The API uses SQLite locally. For Render, set `JWT_SECRET_KEY` to a new secret and
`CORS_ORIGINS` to the deployed frontend origin (for example,
`https://ninaivodu-ui.onrender.com`, with no trailing slash). Render's local
filesystem is not durable by default; configure a persistent database before
relying on hosted data.

Profile photos are validated, resized to at most 512 px, converted to WebP, and
stored in `backend\avatar`. Render's local filesystem is ephemeral, so use a
persistent disk or object storage if avatars must survive redeploys.

New accounts must verify their email with a one-time code before signing in.
Registration email addresses are normalized and unique; signup names are limited
to 30 characters in both the web and Android interfaces. Users can reset a
forgotten password with a one-time email code from the sign-in screen.
Browser sessions sign out after 10 minutes without activity. The Android app
does not use this idle timeout; its login token retains the configured 7-day
maximum lifetime unless the user signs out first.
Set `SMTP_FROM_EMAIL` to a verified sender in Brevo. On Render, set
`BREVO_API_KEY` in the backend service's environment; the app uses Brevo's HTTPS
transactional-email API when this key is present. Render Free services block
outbound SMTP ports 25, 465, and 587, so SMTP configuration alone will time out
there. For local development or other hosts, SMTP remains available through
`SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, and `SMTP_USE_TLS`.
Keep API keys and SMTP passwords secret and out of source control.

## Run the React frontend

```powershell
Set-Location frontend
npm install
npm run dev
```

Open `http://127.0.0.1:5173`.

The frontend reads `VITE_API_URL` at build time. Locally it defaults to
`http://127.0.0.1:8000`; on Render, set `VITE_API_URL` to the backend service
origin (for example, `https://ninaivodu-api.onrender.com`) on the Static Site
before deploying.

## Build the Android debug APK

The Android app packages the React frontend with Capacitor and connects to the
backend URL in `frontend\.env.production`.

1. Install Node.js, JDK 21, and Android Studio with its Android SDK.
2. Set `JAVA_HOME` to JDK 21 and `ANDROID_HOME` to your Android SDK folder.
3. Ensure `frontend\.env.production` points to the deployed backend and the
   backend's Render `CORS_ORIGINS` includes `https://localhost` plus any web
   frontend origin.
4. From the `frontend` folder, install dependencies and build the APK:

   ```powershell
   Set-Location frontend
   npm install
   npm run android:apk
   ```

The debug APK is written to
`frontend\android\app\build\outputs\apk\debug\app-debug.apk`.
The launcher icon sources are in `frontend\assets`. To regenerate the Android
icons after changing the logo, run `npm run android:icons` from `frontend`.

## Main endpoints

- `POST /auth/register`
- `POST /auth/verify-email`
- `POST /auth/resend-verification`
- `POST /auth/forgot-password`
- `POST /auth/reset-password`
- `POST /auth/login`
- `GET /auth/me`
- `PATCH /auth/me`
- `POST|DELETE /auth/me/avatar` to upload or remove your profile picture
- `GET|PATCH /auth/me/preferences` for account-wide theme and streak icon settings
- `GET /memories/feed`
- `POST /memories`
- `GET /memories/search?q=...`
- `GET|PATCH|DELETE /memories/{id}`
- `GET|POST /tasks`
- `GET /tasks?q=...`
- `GET|PATCH|DELETE /tasks/{id}`
- `GET|POST /notes`
- `GET|PATCH|DELETE /notes/{id}`
- `GET /diary` lists your saved days
- `GET|PUT|DELETE /diary/{entry_date}` reads, saves, or removes your entry for a date
- `POST /uploads`
- `GET /notifications`
- `POST /notifications/{id}/read`
- `POST /notifications/read-all`
