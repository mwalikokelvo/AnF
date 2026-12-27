# Open local brain + caged hands (Dec 27, 2026)

Studied: NVIDIA Nemotron-Labs-Cascade-3-30B-A3B (Hugging Face, published
2026-12-18, OpenMDW-1.1) and NVIDIA NOCA (GitHub, Apache-2.0, experimental).
Patterns only; all code here is original. Nothing was downloaded or installed.

## Verified facts (primary sources, checked Dec 27, 2026)

- Cascade-3: 31.58B total / about 3B active MoE, 1,048,576-token config
  context, official BF16 checkpoint about 63.2 GB, test hardware H100/H200/
  GB200, served with vLLM `--trust-remote-code`. It is a model, not an agent:
  it needs a harness (mini-swe-agent, Claude Code, OpenCode, OpenHands).
- Community quants: NVFP4 about 20.95 GB, smallest GGUF found (Q2_K)
  17.91 GB (Hugging Face file metadata, checked Dec 27, 2026). None fits
  an 8.3 GB laptop or a 10.1 GB phone; "runs on a laptop" holds only for
  quants on high-memory machines. Active parameters are not the memory
  footprint; total weights are.
- Terminal Bench 2.1 score 85.3 is vendor-reported (harness listed as
  mini-swe-agent 2.4.6 / Claude Code 2.1.332; the card does not say which
  produced this score). NVIDIA's table compares only open models and puts
  Qwen4 35B-A3B at 85.7 on that row. No Claude model is in the table, so the
  viral "beats Opus 5 (84.6)" claim is cross-harness and unverified.
- NOCA: experimental research toolkit, Apache-2.0, no model bundled (bring
  your own endpoint), needs Docker plus Multipass/VMs, agent in an OpenShell
  sandbox controlling a separate disposable target, credentials held by the
  host router outside the sandbox, approvals and recorded actions. Its
  published benchmarks ran closed cloud models. It is not a free local
  Skydive, and a target session inherits that account's full rights.

## What AnF adopted

- `shared/domain/model-hub.ts`: Cascade-3 catalog entry with honest fit
  refusal on small machines and the claim provenance in its note.
- `shared/domain/open-agent-guard.ts`: five deterministic controls enforced
  outside the model — credential references only (secret-shaped values
  refused), observation-bound actions, reconciliation instead of replay,
  exact single-use expiring approvals, evidence-gated completion — plus
  benchmark-claim provenance labelling and an isolated parallel-lane planner
  (cap 8, one sandbox/target per lane).
- Settings > Advanced > "Open local brain + caged hands": fit check with
  claim verdict, and the guard walk end to end on a synthetic screen
  (tamper refused, dropped connection reconciled, completion evidence-gated).
  Nothing clicks, downloads or calls a model there.

## Proof

- `windows/tests/open-agent-guard.test.ts` (hostile-review tests included:
  approval replay through the registry, future-dated observation, replay
  of a confirmed step, claim-as-evidence, false "beats" arithmetic).
- `scripts/app-qa/open-agent-guard.mjs` desktop + mobile screenshots.
- Device UNVERIFIED; no release triggered. Real computer-use execution stays
  behind the granted-apps hands lane; this guard is the cage it must obey.
