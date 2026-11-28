# Ninaivodu

React task planner with a FastAPI backend.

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

## Main endpoints

- `POST /auth/register`
- `POST /auth/login`
- `GET /auth/me`
- `PATCH /auth/me`
- `GET /memories/feed`
- `POST /memories`
- `GET /memories/search?q=...`
- `GET|PATCH|DELETE /memories/{id}`
- `GET|POST /tasks`
- `GET /tasks?q=...`
- `GET|PATCH|DELETE /tasks/{id}`
- `POST /uploads`
- `GET /notifications`
- `POST /notifications/{id}/read`
- `POST /notifications/read-all`
