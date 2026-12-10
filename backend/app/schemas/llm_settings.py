"""Pydantic schemas for the LLM settings. API keys are write-only."""
from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.services.llm_providers import PROVIDERS


class LlmProviderOut(BaseModel):
    id: str
    label: str
    models: dict[str, str]  # id -> label
    default_model: str
    needs_api_key: bool
    has_api_key: bool


class LlmSettingsOut(BaseModel):
    provider: str
    model: str
    providers: list[LlmProviderOut]


class LlmSettingsUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    provider: str
    model: str = Field(min_length=1, max_length=200)
    api_key: str | None = Field(default=None, max_length=500)

    @field_validator("provider")
    @classmethod
    def _known_provider(cls, value: str) -> str:
        if value not in PROVIDERS:
            raise ValueError("Unknown provider")
        return value
