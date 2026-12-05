"""Loads and validates the form chatbot's knowledge-base chunks from
backend/knowledge/form/*.jsonl (one JSON object per line; see that folder's
README for how to write them). Spec: running_form_chatbot_spec.md section 4.

Plumbing only: it fails loudly on a malformed chunk so a typo can't silently
change what the chatbot is told. Deciding WHICH chunks reach the prompt is
the retriever's job (not built yet).
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, ValidationError, model_validator

KB_DIR = Path(__file__).resolve().parents[3] / "knowledge" / "form"

ChunkType = Literal[
    "definition", "interpretation", "drill", "limitation",
    "data_quality", "safety", "faq", "recording_guide",
]
Evidence = Literal["strong", "moderate", "limited", "expert_opinion", "pipeline_fact"]

# Keys of the METRICS JSON (metrics_adapter.build_metrics_input), plus "general".
METRIC_KEYS = {
    "shank_angle_td_deg", "foot_ahead_of_hip_td", "knee_flexion_td_deg", "knee_flexion_ms_deg",
    "trunk_lean_deg", "elbow_angle_deg", "upper_arm_swing_deg", "general",
}


class KnowledgeChunk(BaseModel):
    id: str
    type: ChunkType
    metric: str | None = None
    applies_when: str | None = None   # e.g. "shank_angle_td_deg > 8" (mean of the per-stride values)
    title: str
    content: str
    evidence: Evidence
    source: str | None = None
    updated: str                      # "YYYY-MM"

    @model_validator(mode="after")
    def _check(self) -> "KnowledgeChunk":
        if self.metric is not None and self.metric not in METRIC_KEYS:
            raise ValueError(f"unknown metric '{self.metric}'; use one of {sorted(METRIC_KEYS)}")
        if self.type in ("interpretation", "drill") and not self.source:
            raise ValueError(f"'{self.type}' chunks need a source")
        if self.type in ("definition", "limitation") and self.evidence != "pipeline_fact":
            raise ValueError(f"'{self.type}' chunks describe our own pipeline: evidence must be pipeline_fact")
        if len(self.updated) != 7 or self.updated[4] != "-":
            raise ValueError("updated must look like 2026-10")
        return self


class KnowledgeBaseError(Exception):
    """A chunk file is unreadable, malformed, or has a duplicate id."""


def load_chunks(directory: Path = KB_DIR) -> list[KnowledgeChunk]:
    """Every chunk in `directory`/*.jsonl, validated. Blank lines and lines
    starting with `#` are skipped. Raises KnowledgeBaseError naming the file
    and line of the first problem."""
    chunks: list[KnowledgeChunk] = []
    seen: dict[str, str] = {}
    for path in sorted(directory.glob("*.jsonl")):
        for n, line in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
            if not line.strip() or line.lstrip().startswith("#"):
                continue
            where = f"{path.name}:{n}"
            try:
                chunk = KnowledgeChunk.model_validate(json.loads(line))
            except (json.JSONDecodeError, ValidationError) as e:
                raise KnowledgeBaseError(f"{where}: {e}") from e
            if chunk.id in seen:
                raise KnowledgeBaseError(f"{where}: duplicate id '{chunk.id}' (also in {seen[chunk.id]})")
            seen[chunk.id] = where
            chunks.append(chunk)
    return chunks
