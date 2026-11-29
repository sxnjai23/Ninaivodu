# Ninaivodu Agent Guide

## Project overview

Ninaivodu is a task planner and private daily diary. It consists of a React/Vite
web frontend, a Python/FastAPI API, and an Android app that packages the
frontend with Capacitor.

## Repository map

- `backend/app/main.py` creates the FastAPI application, CORS configuration,
  database tables, static media mounts, and API routers.
- `backend/app/routers/` contains user/auth, task, diary, memory, notification,
  and upload endpoints.
- `backend/app/models.py`, `schemas.py`, `database.py`, and `auth.py` contain
  persistence, validation, database access, and authentication code.
- `backend/tests/` contains API and email tests.
- `frontend/src/App.jsx` contains the main React screens and user flows;
  `App.css` contains application and responsive styling; `api.js` wraps API
  calls.
- `frontend/assets/` contains Android launcher icon source images.
- `frontend/android/` contains the Capacitor Android project and generated
  Android resources.

## Local development

Run commands from the repository root unless noted.

### Backend

```powershell
python -m venv ..\.venv
..\.venv\Scripts\Activate.ps1
python -m pip install -r backend\requirements.txt
if (!(Test-Path backend\.env)) { Copy-Item backend\.env.example backend\.env }
Set-Location backend
uvicorn app.main:app --reload
```

The API is available at `http://127.0.0.1:8000`; interactive API docs are at
`http://127.0.0.1:8000/docs`. Run backend tests from the repository root with:

```powershell
python -m pytest backend\tests
```

The default database is SQLite. The backend initializes SQLAlchemy tables at
startup. User avatars are validated, resized to at most 512 px, converted to
WebP, and stored under `backend\avatar`.

### Frontend

```powershell
Set-Location frontend
npm install
npm run dev
```

The Vite development server defaults to `http://127.0.0.1:5173`. From
`frontend`, validate changes with:

```powershell
npm run lint
npm run build
```

`VITE_API_URL` is read at build time. It defaults to
`http://127.0.0.1:8000`; production and Android builds use
`frontend\.env.production`.

### Android

Android builds require Node.js, JDK 21, Android Studio, and the Android SDK.
Configure `JAVA_HOME` for JDK 21 and `ANDROID_HOME` for the SDK.

From `frontend`:

```powershell
npm run android:sync
npm run android:apk
```

The debug APK is written to
`frontend\android\app\build\outputs\apk\debug\app-debug.apk`.
Regenerate launcher resources after editing `frontend\assets` with:

```powershell
npm run android:icons
```

Edit source assets rather than generated files in `frontend\android\app\src`.
`frontend\public\ninaivodu-logo.png` is used by the web UI; Android launcher
assets are maintained separately in `frontend\assets`.

## Architecture and behavior

- The frontend makes authenticated HTTP requests through `frontend/src/api.js`.
  The API base URL comes from `VITE_API_URL`.
- Authentication uses bearer JWTs. New accounts verify email; email addresses
  are normalized and unique. Password reset uses a one-time email code.
- Browser sessions sign out after 10 minutes of inactivity. Native Android
  skips that idle timeout and uses the configured seven-day token lifetime.
- User preferences include dark theme and one of the preset monochrome streak
  icons. Profile updates include name, bio, and avatar.
- Email delivery uses Brevo's HTTPS API when `BREVO_API_KEY` is configured;
  otherwise the backend can use the configured SMTP settings.
- Render's local filesystem is ephemeral. Use persistent storage or object
  storage if hosted database files or avatars must survive redeployments.

## UI conventions

- Preserve the responsive web and Android layouts. The desktop sidebar has
  Dashboard, Daily tasks, Planner, and Diary navigation; My profile is at the
  bottom of the sidebar. Mobile uses a bottom navigation bar with My profile.
- Profile settings include appearance, avatar cropping, streak icon selection,
  and sign-out. Keep sign-out off the dashboard.
- The visual system uses a blurred glass treatment with light/dark themes.
  Self-hosted fonts are Manrope for general UI, Lora for display headings, and
  Space Grotesk for navigation labels.
- Keep the branded loading treatment and respect reduced-motion preferences.
- Keep launcher icon artwork centered within Android's adaptive-icon safe area.

## Configuration and security

- Copy `backend\.env.example` to `backend\.env` for local settings.
- Keep JWT secrets, Brevo keys, SMTP credentials, and other private values out
  of source control. Use environment variables in hosted environments.
- Set production `CORS_ORIGINS` to the exact frontend origins, including
  `https://localhost` for the Android WebView where required.
- Do not add a secret to frontend configuration: frontend environment values
  are included in the built client.

## Change guidance

- Inspect the relevant implementation and tests before editing; make focused
  changes and preserve existing behavior outside the request.
- Follow existing React, FastAPI, SQLAlchemy, CSS, and configuration patterns.
- Add or update tests for behavior changes, then run the narrowest relevant
  tests plus frontend lint/build as applicable.
- Do not hand-edit generated build output, `node_modules`, or generated Android
  resources. Change the source and run the project's build or asset-generation
  command instead.
- Report the exact validations run and call out environment blockers, such as a
  missing JDK or Android SDK, rather than claiming an unrun build succeeded.
