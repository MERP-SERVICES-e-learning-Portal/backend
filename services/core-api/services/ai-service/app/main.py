from contextlib import asynccontextmanager
from fastapi import FastAPI
from app.db import close_pool
from app.routers.ai import router as ai_router


@asynccontextmanager
async def lifespan(_app: FastAPI):
    yield
    await close_pool()


app = FastAPI(
    title="LMS AI & Media Intelligence Service",
    version="1.0.0",
    description="RAG Course Copilot, Automated Assessment Generator & Rubric Grader",
    lifespan=lifespan,
)

app.include_router(ai_router)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}
