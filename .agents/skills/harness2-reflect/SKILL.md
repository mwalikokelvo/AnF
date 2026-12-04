---
name: harness2-reflect
description: Contrastive Propose-Probe-Compose loop, kept_base fallback, invariant-vs-domain separation, and evidence-gated (cue/lesson/evidence) experience reflection adapted from google-research/harness2. Use after fixing bugs, tuning prompts/skills/memory, or before finalizing a build-loop handoff.
---

# Harness² Reflect & Contrast

Adapted from [google-research/harness2](https://github.com/google-research/harness2) (Apache-2.0, arXiv:2610.14224) for AnF's multi-agent workflow and Kevo runtime.

## 1. Eight-Component Editable Surface & Invariant Separation

Keep **invariant** rules strictly separate from **domain** edits using an **omitted-is-inherited** delta contract:
- **Invariants (never relax):** Keychain-only secrets, `PillCatalog.swift` ID stability, 0% idle CPU, zero fabricated outputs/metrics, Ponytail minimal diff.
- **Domain surfaces (`c1..c8`):** system prompt, guardrails, memory, tool guidance, subagents, skills, scripts, plugins.
- Emit only the changed slice or rule—never rewrite or bloat untouched sections.

## 2. Contrastive Propose–Probe–Compose (`kept_base` Gate)

Do not assume an edit is better just because it compiles or sounds plausible:
1. **Baseline (`base`)**: Record observed behavior/output before editing (failing check, latency, diff size, or transcript).
2. **Probe**: Run the candidate change against the exact same target/repro without altering the test assertion to fit.
3. **Blind Contrast**: Compare `base` vs `candidate` outputs side by side on correctness, edge cases, and diff footprint.
4. **Explicit `kept_base` fallback**: If the candidate does not demonstrably beat `base`, discard the change (`kept_base`) rather than shipping speculative complexity.

## 3. Evidence-Gated Experience Library (`cue / lesson / evidence`)

Never record an unverified rule in `HANDOFF.md`, `.agents/rules/`, or Kevo memory (`rememberExperience`). Every retained lesson must provide all three non-empty fields:
- **`cue`**: Exact trigger context or failure signature (when to apply).
- **`lesson`**: Minimal rule or fix (what to do or avoid).
- **`evidence`**: Observed command output, test result, or `base` vs `candidate` contrast that proved it.

Entries missing any of the three fields are rejected.
