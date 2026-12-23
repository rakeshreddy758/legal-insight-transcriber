# Legal Insight Transcriber

An AI-assisted courtroom audio analysis web application built as a B.Tech final-year capstone project.

> **Responsible AI Disclaimer:** Legal Insight Transcriber is an AI-assisted legal review tool, **not** a lawyer, judge, or substitute for qualified legal counsel. AI-generated summaries, extracted entities, evidence references, and potential contradictions must never be presented as proven facts, admissible evidence, or legal advice. Always verify every quote, timestamp, and speaker assignment against the original authenticated recording.

---

## Architecture Overview

This repository includes two aligned layers so the project works **live in preview** AND provides the **full cloud deployment Python/PostgreSQL/Redis/Celery stack**:

1. **Live Interactive Full-Stack App (`/src` + `/server.ts`)**
   - **Frontend:** React 19, TypeScript, Tailwind CSS v4, Recharts, Lucide icons.
   - **Live Server:** Node.js + Express (`server.ts`) implementing every REST endpoint, `multer` multipart audio upload validation, real asynchronous job processing, `pdfkit` binary PDF generation, `scrypt` password hashing, in-memory Bearer token sessions, and persistent normalized JSON storage (`data/store.json`).
   - **Live AI Processing:** Server-side `@google/genai` Interactions API:
     - `gemini-3.5-transcribe` (`v1beta`) for verbatim speech-to-text transcription of uploaded audio recordings.
     - `gemini-helium` with strict JSON Schema output for speaker-turn structuring, legal entity extraction, evidence reference identification, contradiction detection, and executive insight synthesis.
     - `gemini-3.8-flash-tts` (`v1beta`) for optional on-demand synthetic courtroom sample WAV generation.

2. **Production Python / GCP Capstone Backend (`/backend`)**
   - **FastAPI + Pydantic + Swagger UI** (`/backend/main.py`, `/backend/schemas.py`).
   - **PostgreSQL + SQLAlchemy ORM** with all 13 tables (`/backend/models.py`, `/backend/database.py`).
   - **Redis + Celery Async Worker** (`/backend/worker.py`).
   - **Google Cloud Speech-to-Text + Speaker Diarization** (`/backend/services/asr_diarization.py`).
   - **Gemini / Vertex AI Legal Analysis** (`/backend/services/gemini_legal.py`).
   - **ReportLab PDF Generator** (`/backend/services/pdf_report.py`).
   - **Containerization & Tests** (`Dockerfile`, `docker-compose.yml`, `tests/test_api.py`).

---

## Environment Limitations (Preview Runtime)

- The live preview container runs Node.js/Express on port 3000 rather than Python/FastAPI, PostgreSQL, or Redis daemons.
- Live inline audio transcription supports uploaded recordings up to **25 MB** per file (`MP3`, `WAV`, `M4A`, `OGG`, `WebM`, `FLAC`, `AAC`). For multi-hour courtroom recordings, split files with `ffmpeg` or deploy `/backend` with Google Cloud Storage URIs (`gs://`) and `long_running_recognize`.
- Pre-seeded cases (`CV-2026-0418`, `ARB-2026-0192`, `ADM-2026-0874`) are **synthetic fictional demo data** clearly marked in the UI.

---

## Running Locally

### 1. Live React + Express + Gemini Preview
```bash
npm install
cp .env.example .env   # Set GEMINI_API_KEY
npm run dev            # Runs Express + Vite at http://localhost:3000
```

### 2. Python FastAPI + PostgreSQL + Redis + Celery Stack
```bash
cd backend
docker compose up --build
```
- Swagger UI: `http://localhost:8000/docs`
- Set `GEMINI_API_KEY`, `DATABASE_URL`, `REDIS_URL`, `GOOGLE_APPLICATION_CREDENTIALS`, and `GCS_BUCKET_NAME` in `.env` before running live GCP recognition jobs.

---

## Running Unit & Smoke Tests

Frontend/domain logic unit tests (Node built-in test runner via `tsx`):
```bash
npx tsx --test src/utils/legalLogic.test.ts
```

Python FastAPI smoke tests:
```bash
DATABASE_URL=sqlite:///./test.db pytest backend/tests/test_api.py
```

---

## Deployment on Google Cloud Run

1. Build and push the `/backend` Docker image to Artifact Registry and deploy to Cloud Run with Cloud SQL (PostgreSQL), Memorystore (Redis), and Cloud Storage (audio bucket).
2. Configure `GEMINI_API_KEY` and `DATABASE_URL` in Secret Manager — never commit credentials to source control.
3. Run the frontend build (`npm run build`) and serve behind Express (`npm start`) or Cloud Run static hosting.
