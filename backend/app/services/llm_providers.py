"""The chat providers offered on /profile.

Base URLs are fixed here on purpose: a saved API key is only ever sent to its own vendor.
Every provider with a `base_url` speaks the OpenAI chat-completions format. `models` (id -> label)
fills the model dropdown.
"""
from typing import Any, NamedTuple


class Provider(NamedTuple):
    label: str
    models: dict[str, str]
    base_url: str | None = None
    extra_body: dict[str, Any] = {}


def _ids(*ids: str) -> dict[str, str]:
    return {i: i for i in ids}


_FIREWORKS = "accounts/fireworks/models/"

PROVIDERS: dict[str, Provider] = {
    "deepseek": Provider(
        "DeepSeek",
        {"deepseek-flash": "DeepSeek V4.1 Flash", "deepseek-v4-pro": "DeepSeek V4 Pro"},
        "https://api.deepseek.com",
        # Thinking mode needs `reasoning_content` replayed on every later request,
        # and conversation history doesn't store it.
        {"thinking": {"type": "disabled"}},
    ),
    "openai": Provider(
        "OpenAI",
        _ids("gpt-5.6-terra", "gpt-5.6-sol", "gpt-5.6-luna", "gpt-6-luna"),
        "https://api.openai.com/v1",
        # Chat Completions only allows tool calls with reasoning off.
        {"reasoning_effort": "none"},
    ),
    "anthropic": Provider(
        "Anthropic (Claude)",
        {
            "claude-opus-5-5": "Claude Opus 5.5",
            "claude-sonnet-5-5": "Claude Sonnet 5.5",
            "claude-haiku-5-5": "Claude Haiku 5.5",
        },
    ),
    "gemini": Provider(
        "Google Gemini",
        _ids("gemini-3.8-flash", "gemini-4-argon", "gemini-4-hydrogen", "gemini-3.5-flash-lite"),
        "https://generativelanguage.googleapis.com/v1beta/openai",
    ),
    "xai": Provider("xAI (Grok)", _ids("grok-4.7", "grok-4.6"), "https://api.x.ai/v1"),
    "mistral": Provider(
        "Mistral",
        _ids("mistral-large-latest", "mistral-medium-latest", "mistral-small-latest"),
        "https://api.mistral.ai/v1",
    ),
    "moonshot": Provider("Moonshot (Kimi)", _ids("kimi-k3.1-pro", "kimi-k3"), "https://api.moonshot.ai/v1"),
    "qwen": Provider(
        "Alibaba (Qwen)",
        _ids("qwen4-max", "qwen3.8-flash", "qwen3.7-plus"),
        "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
    ),
    "zai": Provider("Z.ai (GLM)", _ids("glm-5.3", "glm-5.3-flash"), "https://api.z.ai/api/paas/v4"),
    "minimax": Provider("MiniMax", _ids("MiniMax-M3", "MiniMax-M3.1-Flash"), "https://api.minimax.io/v1"),
    "openrouter": Provider(
        "OpenRouter",
        _ids("deepseek/deepseek-v4-pro", "openai/gpt-6.2-sol", "anthropic/claude-fable-5.2", "google/gemini-4-hydrogen"),
        "https://openrouter.ai/api/v1",
    ),
    "groq": Provider(
        "Groq",
        _ids("openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"),
        "https://api.groq.com/openai/v1",
    ),
    "together": Provider(
        "Together AI",
        _ids("zai-org/GLM-5.3", "moonshotai/Kimi-K3.1-Pro", "deepseek-ai/DeepSeek-V4.1-Flash", "Qwen/Qwen4-Max"),
        "https://api.together.ai/v1",
    ),
    "fireworks": Provider(
        "Fireworks AI",
        {_FIREWORKS + m: m for m in ("deepseek-v4p1-flash", "kimi-k3p1-pro", "glm-5p3", "qwen4-max")},
        "https://api.fireworks.ai/inference/v1",
    ),
    "cerebras": Provider("Cerebras", _ids("gpt-oss-120b", "qwen-3.8-27b"), "https://api.cerebras.ai/v1"),
    "ollama": Provider("Ollama (local)", _ids("qwen3:14b", "qwen3:8b", "llama3.1:8b")),
}
