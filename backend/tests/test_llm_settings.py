import json
import stat
from types import SimpleNamespace as NS

import anthropic
import httpx
import pytest

from app.services import llm_settings
from app.services.coach import llm_client


@pytest.fixture(autouse=True)
def settings_file(tmp_path, monkeypatch):
    path = tmp_path / "llm_settings.json"
    monkeypatch.setattr(llm_settings, "SETTINGS_FILE", path)
    return path


def test_each_provider_keeps_its_own_key(settings_file):
    llm_settings.save("openai", "model-a", "openai-key")
    llm_settings.save("anthropic", "model-b", "claude-key")
    llm_settings.save("openai", "model-c", "")

    assert llm_settings.load() == {"provider": "openai", "model": "model-c", "api_key": "openai-key"}
    assert llm_settings.api_key("anthropic") == "claude-key"
    assert llm_settings.api_key("xai") is None
    assert stat.S_IMODE(settings_file.stat().st_mode) == 0o600


def test_single_key_file_moves_to_its_provider(settings_file):
    settings_file.write_text(json.dumps({"provider": "deepseek", "model": "m", "api_key": "old-key"}))

    llm_settings.save("openai", "model-a", "openai-key")

    assert llm_settings.api_key("deepseek") == "old-key"
    assert llm_settings.api_key("openai") == "openai-key"


TOOL_TURN = [
    {"role": "system", "content": "sys"},
    {"role": "user", "content": "hi"},
]
TOOLS = [{"type": "function", "function": {"name": "t", "description": "d", "parameters": {"type": "object"}}}]


def run_tool_round_trip():
    first = llm_client.complete(TOOL_TURN, tools=TOOLS)
    assert [c["function"] for c in first["tool_calls"]][0] == {"name": "t", "arguments": {"a": 1}}
    llm_client.complete(
        [*TOOL_TURN, {"role": "assistant", "content": "", "tool_calls": first["tool_calls"]},
         {"role": "tool", "content": "done"}],
        tools=TOOLS,
    )


def test_openai_format_keeps_provider_extras(monkeypatch):
    sent = []

    def fake_post(url, **kwargs):
        sent.append((url, kwargs["json"]))
        call = {"id": "c1", "type": "function", "extra_content": {"sig": "x"},
                "function": {"name": "t", "arguments": '{"a": 1}'}}
        reply = {"choices": [{"message": {"content": None, "tool_calls": [call]}}]}
        return httpx.Response(200, json=reply, request=httpx.Request("POST", url))

    monkeypatch.setattr(httpx, "post", fake_post)
    llm_settings.save("gemini", "gemini-3.8-flash", "secret")

    run_tool_round_trip()

    url, payload = sent[-1]
    assert url.startswith("https://generativelanguage.googleapis.com/")
    assistant, tool = payload["messages"][-2:]
    assert assistant["tool_calls"][0]["extra_content"] == {"sig": "x"}
    assert tool["tool_call_id"] == "c1"


def test_anthropic_replays_content_blocks(monkeypatch):
    sent = []
    blocks = [NS(type="thinking"), NS(type="tool_use", id="c1", name="t", input={"a": 1})]

    def create(**kwargs):
        sent.append(kwargs)
        return NS(stop_reason="tool_use", content=blocks)

    messages = NS(create=create)
    monkeypatch.setattr(anthropic, "Anthropic", lambda **_: NS(messages=messages, beta=NS(messages=messages)))
    llm_settings.save("anthropic", "claude-opus-5-5", "secret")

    run_tool_round_trip()

    assert sent[-1]["system"] == "sys"
    assert sent[-1]["fallbacks"] == "default"
    assert sent[-1]["messages"][-2] == {"role": "assistant", "content": blocks}
    assert sent[-1]["messages"][-1]["content"] == [{"type": "tool_result", "tool_use_id": "c1", "content": "done"}]
