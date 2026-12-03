from fastapi import FastAPI
from app.routers.ai import router as ai_router

app = FastAPI(
    title="LMS AI & Media Intelligence Service",
    version="1.0.0",
    description="RAG Course Copilot, Automated Assessment Generator & Rubric Grader",
)

app.include_router(ai_router)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}
