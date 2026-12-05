"""KB chunk validation. No DB or LLM needed."""
import json

import pytest

from app.services.form_coach.kb_loader import KB_DIR, KnowledgeBaseError, load_chunks

GOOD = {
    "id": "def_x", "type": "definition", "metric": "trunk_lean_deg", "title": "t",
    "content": "c", "evidence": "pipeline_fact", "updated": "2026-10",
}


def _write(tmp_path, *chunks) -> None:
    (tmp_path / "a.jsonl").write_text("\n".join(json.dumps(c) for c in chunks), encoding="utf-8")


def test_shipped_chunks_are_valid() -> None:
    assert load_chunks(KB_DIR)


def test_valid_chunk_loads(tmp_path) -> None:
    _write(tmp_path, GOOD)
    assert [c.id for c in load_chunks(tmp_path)] == ["def_x"]


@pytest.mark.parametrize(
    "change",
    [
        {"type": "poem"},
        {"metric": "vo2max"},
        {"evidence": "moderate"},                       # definition must be pipeline_fact
        {"type": "interpretation", "evidence": "moderate"},  # interpretation needs a source
        {"updated": "October"},
    ],
)
def test_invalid_chunk_is_rejected(tmp_path, change) -> None:
    _write(tmp_path, {**GOOD, **change})
    with pytest.raises(KnowledgeBaseError, match="a.jsonl:1"):
        load_chunks(tmp_path)


def test_duplicate_id_is_rejected(tmp_path) -> None:
    _write(tmp_path, GOOD, GOOD)
    with pytest.raises(KnowledgeBaseError, match="duplicate id"):
        load_chunks(tmp_path)
