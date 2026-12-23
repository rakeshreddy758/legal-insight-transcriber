"""Pydantic request/response validation schemas for Legal Insight Transcriber."""

from datetime import datetime
from pydantic import BaseModel, Field


class CaseCreate(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    description: str = Field(default="", max_length=2000)
    court_name: str = Field(default="", max_length=200)
    hearing_date: str = Field(default="", max_length=32)


class CaseOut(BaseModel):
    id: str
    case_number: str
    title: str
    description: str
    court_name: str
    hearing_date: str
    status: str
    is_demo: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class SpeakerUpdate(BaseModel):
    label: str | None = Field(default=None, min_length=1, max_length=80)
    assigned_role: str | None = Field(default=None, min_length=1, max_length=64)
    display_name: str | None = Field(default=None, max_length=120)
    notes: str | None = Field(default=None, max_length=500)
    manually_verified: bool | None = None


class ReviewNoteCreate(BaseModel):
    target_type: str = Field(default="case")
    target_id: str | None = None
    content: str = Field(min_length=2, max_length=1500)


class JobOut(BaseModel):
    id: str
    case_id: str
    status: str
    progress: int
    current_step: str
    error_message: str | None = None

    model_config = {"from_attributes": True}
