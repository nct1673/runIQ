# Form chatbot knowledge base

Chunks for the running-form chatbot on `/video-analysis` (spec:
`running_form_chatbot_spec.md`, plan: `docs/form_coach_plan.md`). Separate from
the general coach's `*.md` files one level up — `scripts/ingest_knowledge.py`
only reads those, so nothing here reaches `/coach`.

## Format

`*.jsonl` files: **one JSON object per line**. Blank lines and lines starting
with `#` are ignored. Validated by `app/services/form_coach/kb_loader.py`
(`load_chunks()`), which names the file and line of any mistake.

| Field | Required | Notes |
|---|---|---|
| `id` | yes | Unique and stable, e.g. `def_shank_angle`. Logged and shown as evidence. |
| `type` | yes | `definition`, `interpretation`, `drill`, `limitation`, `data_quality`, `safety`, `faq`, `recording_guide` |
| `metric` | no | A key of the METRICS JSON (`shank_angle_td_deg`, `foot_ahead_of_hip_td`, `knee_flexion_td_deg`, `knee_flexion_ms_deg`, `trunk_lean_deg`, `elbow_angle_deg`, `upper_arm_swing_deg`) or `general` |
| `applies_when` | no | Condition on the METRICS JSON, e.g. `shank_angle_td_deg > 8`. Per-stride metrics use their **mean**. |
| `title` | yes | Short label |
| `content` | yes | The text given to the LLM. One idea, ~50–200 words, **your own words**. |
| `evidence` | yes | `strong`, `moderate`, `limited`, `expert_opinion`, `pipeline_fact` |
| `source` | for `interpretation` and `drill` | Reference for the claim |
| `updated` | yes | `YYYY-MM` of the last review |

Rules the loader enforces: `definition` and `limitation` chunks must use
`evidence: "pipeline_fact"` (they describe our pipeline, not research);
`interpretation` and `drill` chunks must have a `source`.

## Writing rules

- Own words — no copied text from books, articles or websites.
- Thresholds (what counts as "typical") belong in chunks, with a source and
  an evidence level. The gauge bands in the frontend are a separate,
  display-only copy.
- Conventions and units must match the METRICS JSON (see
  `metrics_adapter.py`), because the chatbot may only quote numbers that
  appear there or in a chunk.
- Start with `definition`, `limitation`, `data_quality` (levels `low`,
  `medium`, `high`, `unknown`) and `safety` chunks; see spec section 4.4.

## Example

`_example.jsonl` is loaded like any other file — delete it once you have real
chunks. Its one line is a definition taken from how the pipeline computes
the metric (`metrics.add_shank_angle`).
