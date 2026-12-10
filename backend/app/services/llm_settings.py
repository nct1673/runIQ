"""LLM choice made on /profile, with one API key per provider. Overrides the .env values
and applies without a restart.

Kept in a private file in the data volume, not the database, so the Coach's SQL tool
can never reach the API keys.
"""
import json
import os
from pathlib import Path
from typing import Any

from app.core.config import get_settings
from app.services.llm_providers import PROVIDERS

SETTINGS_FILE = Path(__file__).resolve().parents[2] / "data" / "llm_settings.json"


def _saved() -> dict[str, Any]:
    try:
        data = json.loads(SETTINGS_FILE.read_text())
    except FileNotFoundError:
        return {}
    # Earlier files held a single `api_key`, belonging to the provider saved beside it.
    if (key := data.pop("api_key", None)) and data.get("provider") in PROVIDERS:
        data.setdefault("api_keys", {})[data["provider"]] = key
    if data.get("provider") not in PROVIDERS:
        data.pop("provider", None)
        data.pop("model", None)
    return data


def default_model(provider: str) -> str:
    if provider == "ollama":
        return get_settings().ollama_chat_model
    return next(iter(PROVIDERS[provider].models))


def api_key(provider: str) -> str | None:
    env = get_settings()
    from_env = {"deepseek": env.deepseek_api_key, "gemini": env.gemini_api_key}
    return _saved().get("api_keys", {}).get(provider) or from_env.get(provider)


def load() -> dict[str, str | None]:
    """Effective {provider, model, api_key}: the saved choice, else .env."""
    env_provider, saved = get_settings().llm_provider, _saved()
    provider = saved.get("provider") or (env_provider if env_provider in PROVIDERS else "deepseek")
    return {
        "provider": provider,
        "model": saved.get("model") or default_model(provider),
        "api_key": api_key(provider),
    }


def save(provider: str, model: str, new_key: str | None) -> None:
    """A blank `new_key` keeps the one saved earlier for this provider."""
    keys = _saved().get("api_keys", {})
    if new_key:
        keys[provider] = new_key
    SETTINGS_FILE.parent.mkdir(parents=True, exist_ok=True)
    tmp = SETTINGS_FILE.with_suffix(".tmp")
    with os.fdopen(os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w") as f:
        json.dump({"provider": provider, "model": model, "api_keys": keys}, f)
    os.replace(tmp, SETTINGS_FILE)
