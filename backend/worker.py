"""Celery + Redis asynchronous worker pipeline for Legal Insight Transcriber."""

from __future__ import annotations

import os
from celery import Celery

from .database import SessionLocal
from .models import (
    AudioFile,
    Case,
    Contradiction,
    EvidenceReference,
    LegalEntity,
    LegalInsight,
    ProcessingJob,
    Speaker,
    TranscriptSegment,
    Transcription,
)
from .services.asr_diarization import transcribe_and_diarize_gcs
from .services.gemini_legal import analyze_transcript_with_gemini

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")
celery_app = Celery("legal_insight_worker", broker=REDIS_URL, backend=REDIS_URL)


@celery_app.task(bind=True, name="pipeline.process_case_audio")
def process_case_audio(self, case_id: str, job_id: str) -> dict:
    db = SessionLocal()
    try:
        case_rec = db.query(Case).filter(Case.id == case_id).first()
        audio_rec = db.query(AudioFile).filter(AudioFile.case_id == case_id).first()
        job = db.query(ProcessingJob).filter(ProcessingJob.id == job_id).first()
        if not case_rec or not audio_rec or not job:
            return {"status": "failed", "reason": "Missing case/audio/job record"}

        job.status = "processing"
        job.progress = 20
        job.current_step = "Running Google Cloud Speech-to-Text & diarization"
        db.commit()

        raw_transcript, utterances = transcribe_and_diarize_gcs(audio_rec.storage_uri)
        tr = Transcription(
            case_id=case_id,
            audio_file_id=audio_rec.id,
            raw_transcript=raw_transcript,
            provider="Google Cloud Speech-to-Text",
            word_count=len(raw_transcript.split()),
        )
        db.add(tr)
        db.flush()

        speakers_by_key: dict[str, Speaker] = {}
        for u in utterances:
            sp = speakers_by_key.get(u.speaker_key)
            if not sp:
                sp = Speaker(
                    case_id=case_id,
                    speaker_key=u.speaker_key,
                    label=u.speaker_label,
                    assigned_role="Unknown",  # Never infer legal roles from voice alone
                )
                db.add(sp)
                db.flush()
                speakers_by_key[u.speaker_key] = sp
            sp.segment_count += 1
            sp.total_duration_seconds += max(1.0, u.end_seconds - u.start_seconds)
            db.add(
                TranscriptSegment(
                    case_id=case_id,
                    transcription_id=tr.id,
                    speaker_id=sp.id,
                    start_seconds=u.start_seconds,
                    end_seconds=u.end_seconds,
                    timestamp=u.timestamp,
                    text=u.text,
                    confidence=u.confidence,
                    confidence_reason=u.confidence_reason,
                )
            )

        job.progress = 65
        job.current_step = "Running Gemini legal entity, evidence & contradiction analysis"
        db.commit()

        formatted = "\n".join(f"{u.timestamp} - {u.speaker_label}: {u.text}" for u in utterances)
        analysis = analyze_transcript_with_gemini(case_rec.title, case_rec.description, formatted)

        for ent in analysis.get("entities", []):
            db.add(LegalEntity(case_id=case_id, **ent))
        for ev in analysis.get("evidence", []):
            db.add(EvidenceReference(case_id=case_id, **ev))
        for con in analysis.get("contradictions", []):
            db.add(Contradiction(case_id=case_id, **con))

        ins = analysis.get("insights", {})
        db.add(
            LegalInsight(
                case_id=case_id,
                executive_summary=ins.get("executiveSummary", "Not found in transcript."),
                case_overview=ins.get("caseOverview", "Not found in transcript."),
                payload=ins,
                model_used=os.getenv("GEMINI_ANALYSIS_MODEL", "gemini-2.5-flash"),
            )
        )

        case_rec.status = "Completed"
        job.status = "completed"
        job.progress = 100
        job.current_step = "Completed"
        db.commit()
        return {"status": "completed", "case_id": case_id}
    except Exception as exc:
        db.rollback()
        job = db.query(ProcessingJob).filter(ProcessingJob.id == job_id).first()
        if job:
            job.status = "failed"
            job.error_message = str(exc)
            db.commit()
        raise
    finally:
        db.close()
