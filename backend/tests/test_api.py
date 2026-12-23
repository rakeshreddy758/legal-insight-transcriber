"""Sample pytest smoke test suite documenting expected FastAPI backend behavior."""

from pathlib import Path
from fastapi.testclient import TestClient

# Note: Run with `DATABASE_URL=sqlite:///./test.db pytest backend/tests/test_api.py`
from backend.main import app


def test_openapi_schema_exposes_required_endpoints() -> None:
    client = TestClient(app)
    res = client.get("/openapi.json")
    assert res.status_code == 200
    paths = res.json()["paths"]
    for expected in [
        "/api/cases",
        "/api/cases/{case_id}",
        "/api/audio/upload",
        "/api/audio/{case_id}/process",
        "/api/transcripts/{case_id}",
        "/api/speakers/{case_id}",
        "/api/entities/{case_id}",
        "/api/evidence/{case_id}",
        "/api/contradictions/{case_id}",
        "/api/insights/{case_id}",
        "/api/reports/{case_id}/generate",
        "/api/jobs/{job_id}",
    ]:
        assert expected in paths, f"Missing required endpoint: {expected}"


def test_upload_rejects_unsupported_extension(tmp_path: Path) -> None:
    client = TestClient(app)
    bad = tmp_path / "notes.txt"
    bad.write_text("not audio")
    with bad.open("rb") as fh:
        res = client.post(
            "/api/audio/upload",
            data={"title": "Invalid Upload Test"},
            files={"audio": ("notes.txt", fh, "text/plain")},
        )
    assert res.status_code == 400
