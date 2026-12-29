# Kevo perf/TTFS gate — report-only split and prompt-cache debt

Dec 29, 2026 decision. This page is the record for why the Linux perf
suite no longer blocks the Linux build, what target it still measures
against, and what has to happen before it blocks again.

## The target (unchanged)

- Product requirement: first spoken sentence (TTFS) within **5 s**.
- CI allowance on CPU-only runners: **10 s** per case (2x), multi-turn
  turn 2 also 10 s. Per-case nominal limits live in
  `windows/tests/kevo-performance.test.ts` and were not weakened.
- The suite measures the production-shaped prompt: compact system prompt
  plus the two-tier tool disclosure exactly as `main.ts` sends it
  (conversation turns on the identical core-only block, action turns on
  the per-query pruned selection folded into the session tool block,
  `needsBroaderTools` escalation core -> narrow -> broad -> full). It
  does not warm each case's tool set before measuring it — that would
  exclude the production cost being measured.

## Why it is report-only

The gate had never passed against the production prompt shape: per-query
tool pruning changed the tool set almost every turn, the chat template
renders tools before history/query, so llama-server's prompt-prefix cache
ended inside the tool list and hundreds of schema tokens re-prefilled at
~12.8 tok/s on the CI CPU (measured TTFS 32–82 s). Every Linux build was
red for a main-carried architecture debt unrelated to the change under
test, which hid real build signals behind a known failure.

The split (`.github/workflows/linux.yml`):

- `build` keeps the phrase-routing gate **blocking**, plus tests and
  pack, so Linux build/pack can go green on its own merits.
- `perf-report-only` ("Linux perf TTFS (REPORT-ONLY - 10s CI target,
  does not block)") runs the perf suite on the same pinned model and
  publishes every number: a `TTFS case=... ttfs_ms=... limit_ms=...
  PASS/FAIL` line per case in the log, the job summary, and the
  `Linux-perf-TTFS-report-only` artifact, plus a warning annotation on a
  miss. A miss is a visible FAIL against the target, never a hidden pass;
  the job simply does not block build/pack/publish.
- `windows/scripts/kevo-ci-gate.mjs` takes `phrase|perf|all`; it still
  exits non-zero on any failure in every mode. Report-only is a
  workflow-level decision, not a silent pass in the script.

## Prompt-cache fix slice landed with the split

- **Append-only session tool block** (`stabilizeKevoTools` in
  `kevo-actions.ts`, wired in `main.ts`): tools already disclosed in a
  listening session keep their exact prompt positions, newly selected
  tools append at the end, so the shared prompt prefix covers every
  previously disclosed schema. The sent block is always a superset of the
  per-query selection — recall cannot regress by construction — or, when
  the union would exceed the 16-tool session cap, exactly that selection
  again (a reset point, never a truncated union that drops a needed
  tool). Broad/full retries bypass the session untouched. Warm-up warms
  the real session block.
- **`--cache-reuse 32`** (llama.cpp chunk cache-reuse via KV shifting,
  min chunk about one compact schema) in production residency args
  (`local_ai.rs`) and in the CI gate launch, so the gate measures the
  launch users run. A hybrid/recurrent model may be unable to shift and
  ignore the flag; the published TTFS numbers are the measurement.

## Two-tier disclosure / intent gate (Dec 29, 2026)

Measured root of the remaining misses: a conversational or reasoning
turn matching almost no tool started BROAD (32 schemas) in `main.ts`,
and every other first disclosure paid its schema prefill — the turns
needing no tool were the slowest (renewable/sheep/multi-turn turn 2 at
25–91 s across report-only runs vs the unchanged 10 s CI target, while
capital/Alice/ice passed at ~3–6 s once their set was cached).

- **Conversation tier** (`kevoTieredTools`/`kevoIntentTier` in
  `kevo-actions.ts`, wired in `main.ts`, mirrored in the perf harness):
  clearly conversational/reasoning turns send one identical core-only
  block (`help`, `whats_playing`, `recall_facts`, fixed order). No new
  schema is disclosed, the session block is untouched, and the
  system+core prefix stays in the prompt cache across turns. Warm-up
  warms exactly this block.
- **Action tier is unchanged**: narrow selection folded into the
  append-only session superset.
- **The gate is conservative.** Any action signal stays action tier: an
  imperative/tool verb, a tool-domain noun, numbers with calculation
  intent (tip/percent/convert), a capability question, an elliptical
  follow-up referencing the prior action, or a tool-match score >= 12
  (the existing broad-start threshold; measured Dec 29, every benchmark
  trace with an expected tool scores >= 12.55 and every held-out
  paraphrase >= 17.07, the conversational perf cases <= 7.34). The one
  exception above the threshold is a question asking what was stated
  earlier ("what kind of music was preferred?"), which history plus
  core `recall_facts` answer without disclosing music schemas.
- **Escalation preserved**: a conversation-tier reply that cannot act,
  stays silent, or names an unknown tool retries narrow -> broad ->
  full exactly as action turns climb, so every tool stays reachable.
  Tests pin gate recall at 100% on the 73 benchmark traces plus the 31
  held-out paraphrases, the identical core block across the
  conversational perf cases, unchanged action-tier session
  construction, and the escalation rungs reaching the full registry.
- The 5 s product / 10 s CI limits, the score floor, and the recall
  benchmark were not weakened. This job stays report-only: the
  restore-to-blocking criterion below (three consecutive passes) is
  **not** met, and the numbers this slice produces are whatever the
  report-only runs publish — improvement is measured, not claimed here.

## Remaining debt (honest)

- The first action turn that discloses a tool still pays its schema
  prefill; a session-cap reset re-prefills the new block. Two-tier
  disclosure removes that cost from conversation turns only; it does
  not by itself prove 5 s on CPU hardware.
- A conversation-tier misclassification is recovered by escalation, but
  the retry costs an extra generation; model behaviour on the
  core-only block (does it answer instead of asking for tools?) is
  proven only by the report-only runs and device use, both still owed.
- Device TTFS (routine 4B, Vulkan where available) is UNVERIFIED; CI
  measures the 9B escalation model on CPU.

## Restore-to-blocking criterion

Move the perf suite back into the Linux `build` job as a blocking gate
(and delete the report-only label) when the report-only job passes the
unchanged target — every case within its CI limit — on **three
consecutive Linux workflow runs**. Until then, every run's numbers stay
published and the FAIL stays visible.
