# Agent anatomy — visible loop trace core

Original, dependency-free core: a model alone answers; a harness
(tools + reason/act/observe loop + step memory) finishes a goal.

- `agent_anatomy.py` — `AgentRun` ledger: goal chip, numbered
  Reason/Act/Observe steps, memory chips, explicit stop reason
  (`goal_met` / `step_budget` / `tool_error` / `unverified`).
  `finish()` refuses "done" without verification (CLAIM = PROOF).
- `render_html()` — self-contained explainer card (deep green/gold),
  desktop + mobile verified by screenshot in the PR study.
- `test_agent_anatomy.py` — 4 test groups (pytest or plain asserts).

Pattern reference: ReAct (Yao et al., 2022, arXiv:2210.03629) —
interleaved reasoning traces, actions, environment observations.
No code, text, or artwork copied from any video/creator.
Next: wire the ledger into the live agent surface so real runs
render this trace; UI integration UNVERIFIED until then.
