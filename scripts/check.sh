#!/usr/bin/env bash
# Repo check run by ~/.claude/hooks/repo-check.py (opt-in). Usage:
#   scripts/check.sh <file>   fast: one edited file
#   scripts/check.sh          full: ruff + eslint + tsc + pytest
# Rules live in backend/pyproject.toml (ruff) and frontend/eslint.config.mjs. Add a rule there
# instead of a line in CLAUDE.md when the agent makes the same mistake twice.
set -u
cd "$(dirname "$0")/.."
PY=${RUNIQ_PY:-$HOME/anaconda3/envs/runiq/bin/python}   # env with the backend deps, ruff, pytest
fail=0

py_lint()  { (cd backend && "$PY" -m ruff check --output-format concise "$@") || { echo "ruff: fix the rule violations above (see backend/pyproject.toml); don't suppress with noqa"; return 1; }; }
ts_lint()  { (cd frontend && ./node_modules/.bin/eslint --max-warnings 100000 -f unix "$@") || { echo "eslint: fix the errors above (see frontend/eslint.config.mjs)"; return 1; }; }
ts_types() { (cd frontend && ./node_modules/.bin/tsc --noEmit) || { echo "tsc: fix type errors above; avoid 'any' casts"; return 1; }; }

if [ $# -ge 1 ]; then
  f=$(realpath --relative-to="$PWD" "$1")
  case "$f" in
    backend/*.py) py_lint "${f#backend/}" || fail=1 ;;
    frontend/*.ts|frontend/*.tsx) ts_lint "${f#frontend/}" || fail=1; ts_types || fail=1 ;;
  esac
  exit $fail
fi

py_lint app tests || fail=1
ts_lint . || fail=1
ts_types || fail=1
(cd backend && "$PY" -m pytest -q -p no:warnings --tb=line --continue-on-collection-errors tests) || fail=1
exit $fail
