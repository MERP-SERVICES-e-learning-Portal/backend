from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_health():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}


def test_ai_tutor_ask():
    res = client.post(
        "/ai/tutor/ask",
        json={"course_id": "course-123", "question": "How does transactional outbox work?"},
    )
    assert res.status_code == 200
    body = res.json()
    assert "answer" in body
    assert len(body["citations"]) == 1


def test_ai_grade_submission():
    res = client.post(
        "/ai/grade/submission",
        json={
            "question_prompt": "Explain ACID transactions.",
            "rubric": "Must mention atomicity and isolation.",
            "student_answer": "ACID guarantees atomicity, consistency, isolation, and durability.",
        },
    )
    assert res.status_code == 200
    assert res.json()["passed"] is True


def test_ai_ingest_transcript():
    res = client.post(
        "/ai/ingest/transcript",
        json={
            "media_asset_id": "asset-1",
            "segments": [
                {"start_seconds": 0, "end_seconds": 15, "text": "Welcome to distributed systems."},
                {"start_seconds": 15, "end_seconds": 30, "text": "Today we cover the outbox pattern."},
            ],
        },
    )
    assert res.status_code == 200
    assert res.json()["chunks_indexed"] == 2
