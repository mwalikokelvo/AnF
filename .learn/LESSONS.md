# Lessons

Rules learned from real evidence. Read at the start of every task.

- One principle per line.
- Hard cap: 30 lesson lines. One in, one out: adding a lesson past the cap removes the least useful one.
- Every lesson links to its evidence file in `evidence/`.
- A lesson without verified evidence is marked UNVERIFIED and is never promoted to a rule.
- Promotion, change or removal is gated: linked evidence + branch/PR + green CI + independent review, with a dated `CHANGELOG.md` entry in the same PR. No free self-editing. Lessons never override `AGENTS.md` (see its Self-learning section).
- A lesson or skill a model proposed also needs the eval gate: candidate and incumbent in shadow on frozen cases (at least one held out), graded by someone other than the proposer, kept only when better on its target cases and no worse on every guard case. A missing grader or a skipped judge blocks, never passes. Run `node scripts/eval-gate.mjs promotion <run.json>` and put the JSON trace in the evidence file; see `../docs/EVAL-GATED-SELF-IMPROVEMENT.md`. The gate measures, this file's PR and independent review still approve.

## Lessons

(none yet)
