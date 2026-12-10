"""Application settings, loaded from environment variables / .env."""
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

# Repo-root .env, resolved absolutely -- ".env" alone only works when the
# process's CWD happens to be the repo root. Running `uvicorn` from
# `backend/` (the documented local-dev flow) has a CWD of `backend/`,
# which has no .env of its own, so a relative path silently found
# nothing and fell back to class defaults. Docker Compose is unaffected
# either way: it injects real env vars via `env_file:`, which
# pydantic-settings reads regardless of whether this file exists.
_REPO_ROOT_ENV = Path(__file__).resolve().parents[3] / ".env"
# Secrets the Docker entrypoint generates on first start (see docker-entrypoint.sh),
# read here too so `docker compose exec` commands see them. Real env vars win.
_GENERATED_SECRETS = Path(__file__).resolve().parents[2] / "data" / ".secrets.env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=(_REPO_ROOT_ENV, _GENERATED_SECRETS), extra="ignore")

    # Database
    database_url: str = "postgresql+psycopg2://runiq:runiq@localhost:5432/runiq"

    # Single-user system (blueprint §4) -- every write attaches to this user.
    default_user_email: str = "owner@runiq.local"

    # External APIs (Module 1/2 -- Data Platform, Weather Intelligence)
    openweather_api_key: str | None = None

    # Garmin Connect (unofficial API via python-garminconnect)
    garmin_email: str | None = None
    garmin_password: str | None = None

    # Login module -- single-user access gate, not multi-user auth.
    # Login identity is `default_user_email` above (one identity, not two) --
    # only the password is new here.
    #
    # No default for session_secret_key: it signs the session cookie, so a
    # hardcoded fallback would mean anyone who reads this (now-public) repo
    # could forge a valid session if the real env var were ever unset --
    # fail loudly at startup instead of silently running insecure.
    session_secret_key: str
    auth_password: str | None = None

    # AI Coach (Module 6) -- a provider id from app.services.llm_providers. Keys for the
    # others are entered on /profile. Embeddings always use Ollama.
    llm_provider: str = "ollama"
    deepseek_api_key: str | None = None
    gemini_api_key: str | None = None
    ollama_base_url: str = "http://localhost:11434"
    ollama_chat_model: str = "qwen3:14b"
    ollama_embed_model: str = "nomic-embed-text"

    # Read-only Postgres login (role `coach_ro`, created by migration
    # c04a7d1e5b92) used only by the Coach's free-form SQL tool. Host/port/db
    # are taken from database_url; only the credentials differ.
    coach_db_user: str = "coach_ro"
    coach_db_password: str | None = None

    # Frontend
    cors_origins: list[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:5000",
        "http://127.0.0.1:5000",
    ]


@lru_cache
def get_settings() -> Settings:
    return Settings()
