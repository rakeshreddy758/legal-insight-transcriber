"""Google Cloud Speech-to-Text & chunked speaker diarization service."""

from __future__ import annotations

import os
from dataclasses import dataclass
from typing import List


@dataclass
class DiarizedUtterance:
    speaker_key: str
    speaker_label: str
    start_seconds: float
    end_seconds: float
    timestamp: str
    text: str
    confidence: str
    confidence_reason: str


def format_timestamp(seconds: float) -> str:
    total = max(0, int(seconds))
    h = total // 3600
    m = (total % 3600) // 60
    s = total % 60
    return f"{h:02d}:{m:02d}:{s:02d}"


def transcribe_and_diarize_gcs(gcs_uri: str, language_code: str = "en-US") -> tuple[str, List[DiarizedUtterance]]:
    """
    Transcribe long courtroom audio stored in Google Cloud Storage with speaker diarization.
    Requires GOOGLE_APPLICATION_CREDENTIALS and GCS_BUCKET_NAME environment variables.
    """
    if not gcs_uri.startswith("gs://"):
        raise ValueError("Cloud long-running recognition requires a gs:// Cloud Storage URI.")

    from google.cloud import speech_v1p1beta1 as speech  # type: ignore

    client = speech.SpeechClient()
    diarization_config = speech.SpeakerDiarizationConfig(
        enable_speaker_diarization=True,
        min_speaker_count=1,
        max_speaker_count=8,
    )
    config = speech.RecognitionConfig(
        encoding=speech.RecognitionConfig.AudioEncoding.LINEAR16,
        language_code=language_code,
        enable_automatic_punctuation=True,
        enable_word_time_offsets=True,
        diarization_config=diarization_config,
        model=os.getenv("GCP_SPEECH_MODEL", "latest_long"),
    )
    audio = speech.RecognitionAudio(uri=gcs_uri)
    operation = client.long_running_recognize(config=config, audio=audio)
    response = operation.result(timeout=1800)

    if not response.results:
        return "", []

    # Final result contains diarized word list for entire recording
    words = response.results[-1].alternatives[0].words
    raw_transcript = " ".join(r.alternatives[0].transcript for r in response.results if r.alternatives).strip()

    utterances: List[DiarizedUtterance] = []
    current_tag: int | None = None
    buffer: list[str] = []
    start_s = 0.0
    end_s = 0.0

    for w in words:
        tag = w.speaker_tag or 1
        w_start = w.start_time.total_seconds()
        w_end = w.end_time.total_seconds()
        if current_tag is None:
            current_tag = tag
            start_s = w_start
        if tag != current_tag and buffer:
            utterances.append(
                DiarizedUtterance(
                    speaker_key=f"SPEAKER_{current_tag}",
                    speaker_label=f"Speaker {current_tag}",
                    start_seconds=start_s,
                    end_seconds=end_s,
                    timestamp=format_timestamp(start_s),
                    text=" ".join(buffer),
                    confidence="High" if w_end - start_s > 1 else "Medium",
                    confidence_reason="Derived from Google Cloud Speech-to-Text diarization tags.",
                )
            )
            buffer = []
            current_tag = tag
            start_s = w_start
        buffer.append(w.word)
        end_s = w_end

    if buffer and current_tag is not None:
        utterances.append(
            DiarizedUtterance(
                speaker_key=f"SPEAKER_{current_tag}",
                speaker_label=f"Speaker {current_tag}",
                start_seconds=start_s,
                end_seconds=end_s,
                timestamp=format_timestamp(start_s),
                text=" ".join(buffer),
                confidence="Medium",
                confidence_reason="Final diarized turn; human verification advised.",
            )
        )

    return raw_transcript, utterances
