"""User profile endpoints. Protected at the router level in app.main
(same as every other real router) -- this file is routing-only.
"""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.models.user import User
from app.schemas.llm_settings import LlmProviderOut, LlmSettingsOut, LlmSettingsUpdate
from app.schemas.user_profile import UserProfileOut, UserProfileUpdate
from app.services import llm_settings
from app.services.llm_providers import PROVIDERS
from app.services.profile_service import get_or_create_profile, update_profile
from app.services.user_service import get_current_user

router = APIRouter()


@router.get("/me", response_model=UserProfileOut)
def get_my_profile(
    db: Session = Depends(get_db), user: User = Depends(get_current_user)
) -> UserProfileOut:
    return get_or_create_profile(db, user)


@router.patch("/me", response_model=UserProfileOut)
def update_my_profile(
    payload: UserProfileUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> UserProfileOut:
    profile = get_or_create_profile(db, user)
    return update_profile(db, profile, payload)


def _llm_out() -> LlmSettingsOut:
    current = llm_settings.load()
    return LlmSettingsOut(
        provider=current["provider"],
        model=current["model"],
        providers=[
            LlmProviderOut(
                id=pid,
                label=p.label,
                models=p.models,
                default_model=llm_settings.default_model(pid),
                needs_api_key=pid != "ollama",
                has_api_key=bool(llm_settings.api_key(pid)),
            )
            for pid, p in PROVIDERS.items()
        ],
    )


@router.get("/llm", response_model=LlmSettingsOut)
def get_llm_settings() -> LlmSettingsOut:
    return _llm_out()


@router.put("/llm", response_model=LlmSettingsOut)
def update_llm_settings(payload: LlmSettingsUpdate) -> LlmSettingsOut:
    llm_settings.save(payload.provider, payload.model, payload.api_key)
    return _llm_out()
