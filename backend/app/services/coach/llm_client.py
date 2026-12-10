"""LLM client for the AI Coach. The provider is chosen on /profile or by LLM_PROVIDER
(see app.services.llm_providers). Kept as a thin abstraction (complete/embed) so the rest
of app.services.coach isn't coupled to any provider's request shape: `complete` always
takes and returns Ollama-style dicts, and the other branches translate.

Provider-specific data that must be replayed during a tool loop (call ids, Gemini thought
signatures, Claude thinking blocks) rides along inside `tool_calls`.

Embeddings always use Ollama (nomic-embed-text, 768 dims, matches
knowledge_chunks.embedding) regardless of provider.
"""
from __future__ import annotations

import json
import uuid
from typing import Any

import httpx

from app.core.config import get_settings
from app.services import llm_settings
from app.services.llm_providers import PROVIDERS, Provider


def complete(
    messages: list[dict[str, Any]],
    tools: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """One non-streaming chat turn. Returns a `message` dict with `content`,
    and `tool_calls` (Ollama shape: [{"function": {"name", "arguments"}}])
    when the model decides to call one.
    """
    llm = llm_settings.load()
    if llm["provider"] == "ollama":
        return _complete_ollama(messages, tools, llm["model"])

    provider = PROVIDERS[llm["provider"]]
    if not llm["api_key"]:
        raise RuntimeError(f"{provider.label} needs an API key: add it on /profile")
    if llm["provider"] == "anthropic":
        return _complete_anthropic(messages, tools, llm["model"], llm["api_key"])
    return _complete_openai(messages, tools, llm["model"], llm["api_key"], provider)


def _complete_ollama(
    messages: list[dict[str, Any]],
    tools: list[dict[str, Any]] | None,
    model: str,
) -> dict[str, Any]:
    settings = get_settings()
    payload: dict[str, Any] = {
        "model": model,
        "messages": messages,
        "stream": False,
    }
    if tools:
        payload["tools"] = tools

    resp = httpx.post(f"{settings.ollama_base_url}/api/chat", json=payload, timeout=120.0)
    resp.raise_for_status()
    return resp.json()["message"]


def _complete_openai(
    messages: list[dict[str, Any]],
    tools: list[dict[str, Any]] | None,
    model: str,
    api_key: str,
    provider: Provider,
) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "model": model,
        "messages": _to_openai_messages(messages),
        **provider.extra_body,
    }
    if tools:
        payload["tools"] = tools

    resp = httpx.post(
        f"{provider.base_url}/chat/completions",
        headers={"Authorization": f"Bearer {api_key}"},
        json=payload,
        timeout=120.0,
    )
    resp.raise_for_status()
    reply = resp.json()["choices"][0]["message"]

    result: dict[str, Any] = {"role": "assistant", "content": reply.get("content") or ""}
    if reply.get("tool_calls"):
        calls = [
            {**tc, "function": {**tc["function"], "arguments": _parse_arguments(tc["function"]["arguments"])}}
            for tc in reply["tool_calls"]
        ]
        if reply.get("reasoning_content"):
            calls[0]["reasoning_content"] = reply["reasoning_content"]
        result["tool_calls"] = calls
    return result


def _complete_anthropic(
    messages: list[dict[str, Any]],
    tools: list[dict[str, Any]] | None,
    model: str,
    api_key: str,
) -> dict[str, Any]:
    # Imported lazily so other setups don't need the SDK installed.
    import anthropic

    system, converted = _to_anthropic_messages(messages)
    request: dict[str, Any] = {
        "model": model,
        "max_tokens": 16000,
        "system": system,
        "messages": converted,
    }
    if tools:
        request["tools"] = [
            {
                "name": t["function"]["name"],
                "description": t["function"].get("description", ""),
                "input_schema": t["function"]["parameters"],
            }
            for t in tools
        ]

    client = anthropic.Anthropic(api_key=api_key, timeout=120.0)
    if model in ("claude-opus-5-5", "claude-sonnet-5-5"):
        # On a safety refusal the API retries on a fallback model inside the same call.
        reply = client.beta.messages.create(
            betas=["server-side-fallback-2026-07-01"], fallbacks="default", **request
        )
    else:
        reply = client.messages.create(**request)

    if reply.stop_reason == "refusal":
        return {"role": "assistant", "content": "Claude declined to answer this request."}

    text = "".join(b.text for b in reply.content if b.type == "text")
    result: dict[str, Any] = {"role": "assistant", "content": text}
    if reply.stop_reason == "tool_use":
        calls = [
            {"id": b.id, "function": {"name": b.name, "arguments": b.input}}
            for b in reply.content
            if b.type == "tool_use"
        ]
        calls[0]["anthropic_content"] = reply.content
        result["tool_calls"] = calls
    return result


def _to_anthropic_messages(messages: list[dict[str, Any]]) -> tuple[str, list[dict[str, Any]]]:
    """Ollama-style dicts -> (system prompt, Messages API turns). All results of one
    assistant turn go into a single user message."""
    system = ""
    out: list[dict[str, Any]] = []
    pending: list[str] = []  # tool_use ids awaiting a result
    results: list[dict[str, Any]] = []  # the user message currently collecting results
    for m in messages:
        role, content = m["role"], m.get("content") or ""
        if role == "system":
            system = content
        elif role == "tool":
            if not results:
                out.append({"role": "user", "content": results})
            results.append({"type": "tool_result", "tool_use_id": pending.pop(0), "content": content})
        else:
            results = []
            calls = m.get("tool_calls") or []
            pending.extend(c["id"] for c in calls)
            out.append({"role": role, "content": calls[0]["anthropic_content"] if calls else content})
    return system, out


def _parse_arguments(raw: str) -> dict[str, Any]:
    """The model writes this JSON itself, so it can be malformed. An empty dict makes
    the tool dispatcher report the missing arguments back to the model."""
    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError:
        return {}
    return parsed if isinstance(parsed, dict) else {}


def _to_openai_messages(messages: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Ollama-style dicts -> OpenAI-style. Tool results carry no call id, so they are
    paired with the preceding assistant message's calls in order. A call without an id
    (made by Ollama) gets one minted here.
    """
    out: list[dict[str, Any]] = []
    pending: list[str] = []  # call ids awaiting a result
    for m in messages:
        msg: dict[str, Any] = {"role": m["role"], "content": m.get("content") or ""}
        if m.get("tool_calls"):
            msg["tool_calls"] = []
            for tc in m["tool_calls"]:
                call = {k: v for k, v in tc.items() if k != "reasoning_content"}
                call["id"] = tc.get("id") or uuid.uuid4().hex
                call["type"] = "function"
                call["function"] = {
                    **tc["function"],
                    "arguments": json.dumps(tc["function"].get("arguments") or {}),
                }
                pending.append(call["id"])
                msg["tool_calls"].append(call)
                if tc.get("reasoning_content"):
                    msg["reasoning_content"] = tc["reasoning_content"]
        elif m["role"] == "tool":
            msg["tool_call_id"] = pending.pop(0)
        out.append(msg)
    return out


def embed(text: str) -> list[float]:
    """Embed `text` via Ollama's /api/embeddings using OLLAMA_EMBED_MODEL
    (nomic-embed-text -> 768 dims, matches knowledge_chunks.embedding)."""
    settings = get_settings()
    resp = httpx.post(
        f"{settings.ollama_base_url}/api/embeddings",
        json={"model": settings.ollama_embed_model, "prompt": text},
        timeout=60.0,
    )
    resp.raise_for_status()
    return resp.json()["embedding"]
