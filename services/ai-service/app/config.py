from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "postgresql://lms_admin:change_me@localhost:5432/lms_core"
    llm_provider: str = "openai"
    openai_api_key: str = ""
    embedding_model: str = "text-embedding-3-small"
    chat_model: str = "gpt-4o-mini"
    ai_internal_secret: str = "dev-internal-ai-secret"

    class Config:
        env_file = ".env"


settings = Settings()
