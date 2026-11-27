from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://supportdesk:devpass@localhost:5432/supportdesk"
    jwt_secret: str = "change-me-in-env"  # overridden via env; never commit real secrets
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60
    cors_origins: str = "http://localhost:5173"
    llm_provider: str = "mock"  # mock | openai_compatible
    llm_api_key: str = ""
    llm_base_url: str = "https://api.openai.com/v1"
    llm_model: str = "gpt-4o-mini"
    refund_escalation_threshold: float = 5000.0
    return_window_days: int = 30
    seed_on_startup: bool = False


@lru_cache
def get_settings() -> Settings:
    return Settings()
