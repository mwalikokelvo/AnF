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

## Full harness (Dec 26 completion)
- `harness.py` — enforced in code, not prompt: stops (step/cost/time/
  user/tool-error), bounded retries, verification-or-refused finish,
  tool allowlist + permission tiers + approval for dangerous tools,
  token cost metering stopped *before* overrun, deterministic pattern
  gate (secrets/destructive/path-escape), observer event log with
  confidence+evidence instincts (>=0.7 trusted, no daemon), bounded
  generator/critic (GAN) loop, planner/worker/reviewer team defaults
  (reviewer cannot write), and a spine click-path receipt emitter.
- Runnable synthetic agent: `python3 harness.py` — scripted model,
  fake weather/calendar tools, one retryable failure retried, verified
  finish, receipt with cost + observer counts.
- `test_harness.py` — 10 enforcement tests (every gate must bite).
- Honest limits: the harness bounds and verifies execution; it cannot
  make a weak model reason well or a tool result true. Live-surface
  wiring into the app and device feel remain UNVERIFIED.

## Independent review fixes (Dec 27, lane 2 re-intake of same video)
Fresh review reproduced and fixed: fabricated click-path padding steps
removed (honest receipts only); bare "trust me" evidence no longer
finishes a run without a verifier (evidence must cite a recorded
observation); nested/list path-escape held by the pattern gate; cost
stops before overrun so receipts never exceed budget; bogus role,
duplicate tools, invalid policy/permission rejected up front; ledger
card gained a mobile viewport. 17 tests pass locally (plain-assert
runner); desktop 800px + mobile 390px receipt screenshots eyeballed.
Live-surface wiring, real-model behaviour, device: still UNVERIFIED.
