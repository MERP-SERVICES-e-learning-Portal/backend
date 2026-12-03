from typing import List
from pydantic import BaseModel, Field


class TutorAskRequest(BaseModel):
    course_id: str
    question: str = Field(..., min_length=3)
    top_k: int = Field(default=5, ge=1, le=20)


class Citation(BaseModel):
    media_asset_id: str
    start_seconds: int
    end_seconds: int
    excerpt: str


class TutorAskResponse(BaseModel):
    answer: str
    citations: List[Citation]


class GenerateAssessmentRequest(BaseModel):
    lesson_title: str
    transcript_text: str = Field(..., min_length=20)
    num_questions: int = Field(default=5, ge=1, le=20)


class GeneratedQuestion(BaseModel):
    prompt: str
    options: List[str]
    correct_answer: str
    explanation: str


class GradeSubmissionRequest(BaseModel):
    question_prompt: str
    rubric: str
    student_answer: str
    max_score: float = 100.0


class GradeSubmissionResponse(BaseModel):
    score: float
    max_score: float
    passed: bool
    feedback: str


class TranscriptSegment(BaseModel):
    start_seconds: int = Field(..., ge=0)
    end_seconds: int = Field(..., ge=0)
    text: str = Field(..., min_length=1)


class IngestTranscriptRequest(BaseModel):
    media_asset_id: str
    segments: List[TranscriptSegment]


class IngestTranscriptResponse(BaseModel):
    media_asset_id: str
    chunks_indexed: int
