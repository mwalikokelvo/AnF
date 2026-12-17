# Skills

Small how-to notes for this repo, one per file. Agents read a note only when the task needs it, not at startup.

A skill is a procedure. A lesson (in `../LESSONS.md`) is a short rule. Keep both brief.

Skills use the same promotion gate as lessons: adding, changing or removing one needs linked evidence, a branch/PR, green CI, independent review and a dated `../CHANGELOG.md` entry in the same PR. No free self-editing. A skill never overrides `../../AGENTS.md`.

- A lesson or skill a model proposed also needs the eval gate: candidate and incumbent in shadow on frozen cases (at least one held out), graded by someone other than the proposer, kept only when better on its target cases and no worse on every guard case. A missing grader or a skipped judge blocks, never passes. Run `node scripts/eval-gate.mjs promotion <run.json>` and put the JSON trace in the evidence file; see `../../docs/EVAL-GATED-SELF-IMPROVEMENT.md`. The gate measures, the PR and independent review still approve.
