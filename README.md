# Ninaivodu API

FastAPI backend for the Ninaivodu mobile app.

## Run locally

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -r Ninaivodu\backend\requirements.txt
copy Ninaivodu\backend\.env.example Ninaivodu\backend\.env
Set-Location Ninaivodu\backend
uvicorn app.main:app --reload
```

Open `http://127.0.0.1:8000/docs` for the interactive API documentation.

## Run the React frontend

```powershell
cd Ninaivodu\frontend
npm install
npm run dev
```

Open `http://127.0.0.1:5173`.

## Main endpoints

- `POST /auth/register`
- `POST /auth/login`
- `GET /auth/me`
- `PATCH /auth/me`
- `GET /memories/feed`
- `POST /memories`
- `GET /memories/search?q=...`
- `GET|PATCH|DELETE /memories/{id}`
- `POST /uploads`
- `GET /notifications`
- `POST /notifications/{id}/read`
- `POST /notifications/read-all`
