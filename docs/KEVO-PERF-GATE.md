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
  plus the per-query pruned tool selection folded into the session tool
  block, exactly as `main.ts` sends it. It does not warm each case's tool
  set before measuring it — that would exclude the production cost being
  measured.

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

## Remaining debt (honest)

- The first turn that discloses a tool still pays its schema prefill;
  a session-cap reset re-prefills the new block. This slice removes the
  *repeated* re-prefill of already-disclosed tools, it does not by
  itself prove 5 s on CPU hardware.
- Two-tier disclosure (conversation turns on an identical core-only
  block, tools disclosed in a second pass only when the model asks to
  act) and intent gating remain unlanded: both risk tool recall in ways
  the selection benchmark cannot see, and need model-behaviour proof
  before they can ship.
- Device TTFS (routine 4B, Vulkan where available) is UNVERIFIED; CI
  measures the 9B escalation model on CPU.

## Restore-to-blocking criterion

Move the perf suite back into the Linux `build` job as a blocking gate
(and delete the report-only label) when the report-only job passes the
unchanged target — every case within its CI limit — on **three
consecutive Linux workflow runs**. Until then, every run's numbers stay
published and the FAIL stays visible.
