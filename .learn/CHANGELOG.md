# Learning changelog

## 2026-12-17

- Added the eval gate under the promotion rule: a model-proposed lesson or skill needs a shadow candidate-vs-incumbent trace from `scripts/eval-gate.mjs` (frozen cases, held-out case, grader other than the proposer, skipped judge blocks) in its evidence file. The gate measures; evidence + branch/PR + green CI + independent review still approve. See `../docs/EVAL-GATED-SELF-IMPROVEMENT.md`.

## 2026-12-14

- Initial learning setup.
- Added the promotion gate: lessons/skills promote, change or are removed only via evidence + branch/PR + green CI + independent review; `AGENTS.md` standing rules are human-only (the user) and are never overridden by `.learn/LESSONS.md` or `.learn/skills/*`; no free self-editing.
