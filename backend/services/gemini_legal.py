"""Gemini / Vertex AI structured legal analysis service (entities, evidence, contradictions, insights)."""

from __future__ import annotations

import json
import os
from typing import Any

SYSTEM_PROMPT = """You are an AI-assisted legal review analyzer.
Rules:
1. Never fabricate legal facts, citations, laws, dates, or evidence.
2. If information is missing from the transcript, write exactly "Not found in transcript."
3. Link every entity, evidence reference, contradiction, and insight to verbatim quotes and timestamps.
4. Do not claim evidence is authentic, admissible, or legally proven.
5. Distinguish genuine Potential Contradiction from Difference in Perspective, Missing Context, or Unresolved Factual Question.
6. Confidence labels (High, Medium, Low) are qualitative review cues, not statistical probabilities."""


def analyze_transcript_with_gemini(case_title: str, case_description: str, formatted_transcript: str) -> dict[str, Any]:
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY environment variable is required.")

    from google import genai  # type: ignore

    client = genai.Client(api_key=api_key)
    model_name = os.getenv("GEMINI_ANALYSIS_MODEL", "gemini-2.5-flash")

    prompt = (
        f"Case Title: {case_title}\n"
        f"Description: {case_description}\n\n"
        f"Timestamped Transcript:\n{formatted_transcript}\n\n"
        "Return strict JSON with keys: entities, evidence, contradictions, insights."
    )

    response = client.models.generate_content(
        model=model_name,
        contents=prompt,
        config={
            "system_instruction": SYSTEM_PROMPT,
            "response_mime_type": "application/json",
        },
    )
    return json.loads(response.text)
