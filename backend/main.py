"""FastAPI REST API for Legal Insight Transcriber (PostgreSQL + Celery/Redis + GCP + Gemini)."""

from __future__ import annotations

import logging
import os
import secrets
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI, File, Form, HTTPException, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from .database import Base, engine, get_db
from .models import (
    AudioFile,
    Case,
    Contradiction,
    EvidenceReference,
    LegalEntity,
    LegalInsight,
    ProcessingJob,
    Report,
    ReviewNote,
    Speaker,
    TranscriptSegment,
    Transcription,
)
from .schemas import CaseCreate, CaseOut, JobOut, ReviewNoteCreate, SpeakerUpdate
from .services.pdf_report import build_pdf_report
from .worker import process_case_audio

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("legal_insight_api")

UPLOAD_DIR = Path(os.getenv("UPLOAD_STORAGE_DIR", "./storage/uploads")).resolve()
REPORTS_DIR = Path(os.getenv("REPORTS_DIR", "./storage/reports")).resolve()
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
REPORTS_DIR.mkdir(parents=True, exist_ok=True)
MAX_BYTES = int(os.getenv("MAX_UPLOAD_MB", "100")) * 1024 * 1024
ALLOWED_EXTENSIONS = {".mp3", ".wav", ".m4a", ".ogg", ".webm", ".flac", ".aac"}

app = FastAPI(
    title="Legal Insight Transcriber API",
    description="AI-assisted courtroom audio transcription, speaker diarization, legal analysis, and PDF reporting.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("CORS_ORIGINS", "http://localhost:3000").split(","),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup() -> None:
    if os.getenv("AUTO_CREATE_TABLES", "false").lower() == "true":
        Base.metadata.create_all(bind=engine)


@app.post("/api/cases", response_model=CaseOut, status_code=status.HTTP_201_CREATED)
def create_case(payload: CaseCreate, db: Session = Depends(get_db)) -> Any:
    case = Case(
        case_number=f"LIT-{secrets.token_hex(3).upper()}",
        title=payload.title,
        description=payload.description,
        court_name=payload.court_name,
        hearing_date=payload.hearing_date,
        status="Pending",
    )
    db.add(case)
    db.commit()
    db.refresh(case)
    return case


@app.get("/api/cases", response_model=list[CaseOut])
def list_cases(db: Session = Depends(get_db)) -> Any:
    return db.query(Case).order_by(Case.updated_at.desc()).all()


@app.get("/api/cases/{case_id}", response_model=CaseOut)
def get_case(case_id: str, db: Session = Depends(get_db)) -> Any:
    case = db.query(Case).filter(Case.id == case_id).first()
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    return case


@app.post("/api/audio/upload", status_code=status.HTTP_201_CREATED)
async def upload_audio(
    title: str = Form(..., min_length=3),
    description: str = Form(""),
    court_name: str = Form(""),
    hearing_date: str = Form(""),
    audio: UploadFile = File(...),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    ext = Path(audio.filename or "").suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail=f"Unsupported file format: {ext}")

    contents = await audio.read()
    if not contents or len(contents) > MAX_BYTES:
        raise HTTPException(status_code=400, detail="File is empty or exceeds maximum allowed size.")

    case = Case(
        case_number=f"LIT-{secrets.token_hex(3).upper()}",
        title=title.strip(),
        description=description.strip(),
        court_name=court_name.strip(),
        hearing_date=hearing_date.strip(),
        status="Pending",
    )
    db.add(case)
    db.flush()

    storage_name = f"{secrets.token_hex(8)}{ext}"
    dest = (UPLOAD_DIR / storage_name).resolve()
    if not str(dest).startswith(str(UPLOAD_DIR) + os.sep):
        raise HTTPException(status_code=400, detail="Invalid storage path.")
    dest.write_bytes(contents)

    audio_rec = AudioFile(
        case_id=case.id,
        original_name=Path(audio.filename or storage_name).name,
        mime_type=audio.content_type or "audio/wav",
        size_bytes=len(contents),
        storage_uri=str(dest),
    )
    db.add(audio_rec)
    db.commit()
    db.refresh(case)
    db.refresh(audio_rec)
    logger.info("Uploaded audio for case %s (%d bytes)", case.case_number, len(contents))
    return {"case_id": case.id, "audio_file_id": audio_rec.id}


@app.post("/api/audio/{case_id}/process", response_model=JobOut, status_code=status.HTTP_202_ACCEPTED)
def start_processing(case_id: str, db: Session = Depends(get_db)) -> Any:
    case = db.query(Case).filter(Case.id == case_id).first()
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")

    job = ProcessingJob(case_id=case_id, status="queued", progress=5, current_step="Queued in Redis")
    case.status = "Processing"
    db.add(job)
    db.commit()
    db.refresh(job)

    async_res = process_case_audio.delay(case_id, job.id)
    job.celery_task_id = async_res.id
    db.commit()
    return job


@app.get("/api/jobs/{job_id}", response_model=JobOut)
def get_job(job_id: str, db: Session = Depends(get_db)) -> Any:
    job = db.query(ProcessingJob).filter(ProcessingJob.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return job


@app.get("/api/transcripts/{case_id}")
def get_transcript(case_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    tr = db.query(Transcription).filter(Transcription.case_id == case_id).first()
    segs = (
        db.query(TranscriptSegment)
        .filter(TranscriptSegment.case_id == case_id)
        .order_by(TranscriptSegment.start_seconds.asc())
        .all()
    )
    return {"transcription": tr, "segments": segs}


@app.get("/api/speakers/{case_id}")
def get_speakers(case_id: str, db: Session = Depends(get_db)) -> list[Any]:
    return db.query(Speaker).filter(Speaker.case_id == case_id).all()


@app.patch("/api/speakers/{speaker_id}")
def update_speaker(speaker_id: str, payload: SpeakerUpdate, db: Session = Depends(get_db)) -> Any:
    sp = db.query(Speaker).filter(Speaker.id == speaker_id).first()
    if not sp:
        raise HTTPException(status_code=404, detail="Speaker not found")
    for field, val in payload.model_dump(exclude_none=True).items():
        setattr(sp, field, val)
    db.commit()
    db.refresh(sp)
    return sp


@app.get("/api/entities/{case_id}")
def get_entities(case_id: str, db: Session = Depends(get_db)) -> list[Any]:
    return db.query(LegalEntity).filter(LegalEntity.case_id == case_id).all()


@app.get("/api/evidence/{case_id}")
def get_evidence(case_id: str, db: Session = Depends(get_db)) -> list[Any]:
    return db.query(EvidenceReference).filter(EvidenceReference.case_id == case_id).all()


@app.get("/api/contradictions/{case_id}")
def get_contradictions(case_id: str, db: Session = Depends(get_db)) -> list[Any]:
    return db.query(Contradiction).filter(Contradiction.case_id == case_id).all()


@app.get("/api/insights/{case_id}")
def get_insights(case_id: str, db: Session = Depends(get_db)) -> Any:
    return db.query(LegalInsight).filter(LegalInsight.case_id == case_id).first()


@app.post("/api/notes/{case_id}", status_code=status.HTTP_201_CREATED)
def add_review_note(case_id: str, payload: ReviewNoteCreate, db: Session = Depends(get_db)) -> Any:
    note = ReviewNote(
        case_id=case_id,
        target_type=payload.target_type,
        target_id=payload.target_id,
        author_name="Authenticated Reviewer",
        author_role="Legal Analyst",
        content=payload.content,
    )
    db.add(note)
    db.commit()
    db.refresh(note)
    return note


@app.post("/api/reports/{case_id}/generate", status_code=status.HTTP_201_CREATED)
def generate_report(case_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    case = db.query(Case).filter(Case.id == case_id).first()
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    insight = db.query(LegalInsight).filter(LegalInsight.case_id == case_id).first()
    out_file = (REPORTS_DIR / f"{secrets.token_hex(6)}.pdf").resolve()
    build_pdf_report(
        str(out_file),
        {
            "case_number": case.case_number,
            "title": case.title,
            "court_name": case.court_name,
            "hearing_date": case.hearing_date,
            "executive_summary": insight.executive_summary if insight else "Not found in transcript.",
        },
    )
    rep = Report(
        case_id=case_id,
        storage_uri=str(out_file),
        generated_by="FastAPI ReportLab Generator",
        size_bytes=out_file.stat().st_size,
    )
    db.add(rep)
    db.commit()
    db.refresh(rep)
    return {"report_id": rep.id, "download_url": f"/api/reports/{rep.id}/download"}


@app.get("/api/reports/{report_id}/download")
def download_report(report_id: str, db: Session = Depends(get_db)) -> FileResponse:
    rep = db.query(Report).filter(Report.id == report_id).first()
    if not rep or not Path(rep.storage_uri).exists():
        raise HTTPException(status_code=404, detail="Report file not found")
    return FileResponse(rep.storage_uri, media_type="application/pdf", filename=f"{report_id}.pdf")
