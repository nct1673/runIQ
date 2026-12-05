# RunIQ — Running Form Chatbot Plan

**Status: proposed, not yet implemented.** Companion to
`running_form_chatbot_spec.md` (the design, kept in `runIQ_draft/`). This doc
only covers how that spec lands in this repo and what is still undecided.
No application code changes yet.

## Goal

On `/video-analysis`, the AI coach panel next to the player answers questions
about *this video's* form results ("Am I overstriding?"), grounded in a
curated knowledge base. Principle from the spec: **code provides every
number, the LLM only explains.**

## What already exists

- `AiAnalysePanel` in `VideoWorkspace` — UI shell, `ask()` is a TODO and the
  send button is disabled. `key={video.id}` already resets it per video.
- `video_analyses.result` — metrics, `warnings`, `strides_analyzed`, `fps`,
  plus per-frame `charts` (large; never send to the LLM).
- `llm_client.complete()` (Ollama / Gemini) — can be called without tools.
- `AssistantMessage` in `CoachMessage.tsx` — renders markdown and evidence.
- `ranges.ts` — the "typical" bands used by the gauges.
- `backend/knowledge/running_biomechanics.md` — DRAFT seed for chunks.

## Decisions

| Question | Decision |
|---|---|
| Language / LLM | Python backend, `llm_client.complete()` with **no tools**. Prompt is assembled deterministically (spec §8), not routed by tool-calling. |
| Where does it live? | New `backend/app/services/form_coach/` next to `coach/`. Reuses only `llm_client`. |
| Retrieval mode | `full` first (all chunks in the prompt); `rag` later behind the same interface (spec §6). |
| Prompt shape | **One system message** (prompt + METRICS + KNOWLEDGE), rebuilt every turn and never stored. Avoids multiple system messages (Gemini via LangChain) and picks up re-analysis automatically. |

## Resolved (2026-10-18)

| Question | Decision |
|---|---|
| Where do chunks live? | **pgvector** like `/coach` (no Pinecone account or key): a separate table for form chunks, embedded with the same Ollama model through `llm_client.embed`. Chunk source files stay in the repo as JSONL (`backend/knowledge/form/`). `full` mode comes first; the vector store is built after the knowledge base is written. |
| Where are form chats stored? | Nullable `video_id` on `conversations`. |
| Reachable from `/coach`? | No — separate from `/coach`. |
| `applies_when` on lists | Use the **mean**. |
| Thresholds | **Dynamic, in the knowledge base** (chunks), not `ranges.ts`. The gauges' hard-coded bands are a separate, display-only copy. |
| Number precompute | Done in the metrics adapter (means, arm-swing range). |

## Done so far

- `pose/quality.assess_quality` — grades a video `low | medium | high` with
  notes (strides, pose coverage, near-side `_vis` per leg/trunk/arm group,
  touchdown rhythm; slow motion is deliberately not checked because no metric depends on fps). Thresholds are
  constants at the top of `quality.py`. Stored in `result.data_quality`
  (`None` for videos analysed before; the adapter reports `unknown`).
- `form_coach/metrics_adapter.build_metrics_input` — result → METRICS JSON,
  renames, conventions, means; raises `MetricsNotReady` for
  pending/processing/failed videos.
- Tests: `test_form_metrics_adapter.py`, `test_run1_data_quality_is_low`.
- The video routes use the default user like every other router (the app is
  single-user by design), so no change there.

- `form_coach/kb_loader.py` + `backend/knowledge/form/` (README, one example
  chunk) + `test_form_kb_loader.py` — chunk schema and validation scaffold.
  The `applies_when` evaluator and the chunk content are not written yet.

## Still open

- Calibrating the quality thresholds on more than one real video.
- The `applies_when` rule parser (metric key, operator, number; mean of lists).
- Vector store for `rag` mode — after the knowledge base is written.

## Backend shape

```
services/form_coach/
  kb_loader.py       load + validate chunks (spec §4.3)
  metrics_adapter.py result -> metrics JSON, data_quality level, conventions
  retriever.py       mode "full" now, "rag" later
  prompt_builder.py  one system message
  guardrails.py      number check, safety check
  answer.py          orchestrates one turn, persists, logs
api/routes/form_chat.py   POST /api/video-analysis/{id}/chat  (+ GET thread)
```

- Ownership: look the video up the same way the other video routes do
  (`get_or_create_default_user`, single-user app).
- `video_id` is taken from the URL and resolved server-side — the model never
  sees or chooses it.
- Persist the user message even if the LLM call fails (the current `/coach`
  only saves after success).
- Trim chat history to the **latest** N turns (the existing
  `_load_history` takes the oldest 20 — don't copy that).

## Safety, beyond the spec

- Deterministic pre-check: on a pain/injury term in the question **or any
  earlier turn in the thread**, leave out `drill` chunks and inject a "refer,
  don't coach" instruction. Keep the post-check as a backstop.
- Expand the term list (ache, shin splints, twinge, tight, plantar, …) and
  keep it in a config file.
- Out-of-scope refusals can point to `/coach` ("what's my VO2 max?").
- Never put user-controlled text (filename, notes) in the METRICS block.

## Frontend

- Wire `AiAnalysePanel.ask()`, enable send, keep the thread per `videoId`.
- Reuse `AssistantMessage`; map retrieved chunk ids into the existing
  `Evidence` shape instead of citing ids in the prose.
- Show the spec §12 disclaimer near the input.
- Disable chat (with a hint) until the video is analysed.

## Build order

Spec §11 with two inserts:

0. *(new, done)* `data_quality` rule + metrics adapter + unit tests (no LLM).
1. KB schema + loader; first `definition` / `limitation` / `data_quality` /
   `safety` chunks (seed from `running_biomechanics.md`).
2. Prompt builder, `mode = "full"`.
3. LLM call + endpoint + panel wiring.
4. Guardrails (number check is pure code — test it without an LLM).
5. Eval set + runner; metrics fixtures generated from
   `tests/fixtures/run1_landmarks.csv` through the pipeline.
6. `rag` mode once the KB outgrows the prompt.
7. `previous_sessions` (the spec's "history" — renamed to avoid clashing with
   chat history).

## Out of scope for v1

Streaming, comparing videos, progress over time, Compare button, any new
metrics from the pipeline.
