# Kevo perf/TTFS gate — blocking again, and the prompt-cache debt

Dec 29, 2026. This page is the record for why the Linux perf suite
spent part of Dec 29 report-only, what target it measures against, and
the streak that restored it to blocking the same day.

## The target (unchanged)

- Product requirement: first spoken sentence (TTFS) within **5 s**.
- CI allowance on CPU-only runners: **10 s** per case (2x), multi-turn
  turn 2 also 10 s. Per-case nominal limits live in
  `windows/tests/kevo-performance.test.ts` and were not weakened.
- The suite measures the production-shaped prompt: compact system prompt
  plus the two-tier tool disclosure as `main.ts` sends it (the harness
  mirrors the gate + ladder through the shared
  `kevoToolLadder`/`kevoLadderAttemptTools` helpers: conversation turns
  on the identical core-only block, action turns on the per-query
  pruned selection folded into the session tool block,
  `needsBroaderTools` escalation core -> narrow -> broad -> full). It
  is not an exact mirror of speaking: the harness streams parts live
  per attempt while production buffers a non-final attempt and speaks
  only the accepted one, so if a case ever escalates, harness TTFS
  counts the discarded attempt's first sentence and flatters
  production. It
  does not warm each case's tool set before measuring it — that would
  exclude the production cost being measured.

## Why it was report-only (Dec 29, restored same day)

The gate had never passed against the production prompt shape: per-query
tool pruning changed the tool set almost every turn, the chat template
renders tools before history/query, so llama-server's prompt-prefix cache
ended inside the tool list and hundreds of schema tokens re-prefilled at
~12.8 tok/s on the CI CPU (measured TTFS 32–82 s). Every Linux build was
red for a main-carried architecture debt unrelated to the change under
test, which hid real build signals behind a known failure.

The split (`.github/workflows/linux.yml`, since restored -- see the
streak record below):

- `build` kept the phrase-routing gate **blocking**, plus tests and
  pack, so Linux build/pack could go green on its own merits.
- `perf-report-only` ran the perf suite on the same pinned model and
  published every number: a `TTFS case=... ttfs_ms=... limit_ms=...
  PASS/FAIL` line per case in the log, the job summary, and the
  artifact, plus a warning annotation on a miss. A miss was a visible
  FAIL against the target, never a hidden pass; the job simply did not
  block build/pack/publish.
- `windows/scripts/kevo-ci-gate.mjs` takes `phrase|perf|all`; it exits
  non-zero on any failure in every mode. Report-only was a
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
  `kevo-actions.ts`, wired in `main.ts`, gate + ladder mirrored in the
  perf harness through the shared ladder helpers):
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
- **Escalation is conditional, not a guarantee**: a conversation-tier
  reply that recognisably cannot act, stays silent, or names an
  unknown tool retries narrow -> broad -> full exactly as action turns
  climb. Recovery depends on the refusal being recognisable: the
  compact system prompt now instructs the exact canonical sentence
  ("I can't do that.") when a needed tool or live information is not
  available, and `needsBroaderTools` matches the common refusal
  phrasings (first-person or sentence-initial can't + action verb,
  unable, don't-have data/tool, no-way-to, negated tool-available,
  bare can't), while plain answers -- including non-first-person
  can't + verb in answer content and idioms (can't believe/wait/
  tell-you-how, no-way-to-thank; the idiom clause is stripped and the
  remainder tested, so a refusal later in the same reply still
  retries) -- and genuine "I don't know" replies do not false-retry. A hallucinated
  answer with no tool call still accepts -- that residual is named
  debt below, not covered by escalation. Tests pin gate recall at
  100% on the 73 benchmark traces plus the 31 held-out paraphrases,
  hostile held-out phrasings (weather-by-feel, battery slang, market,
  genre-only music, volume words, repeat-the-last-reply, spelled-out
  arithmetic, percent-of, half-of, temperature-unit conversion,
  clipboard contents) staying action tier with their tool disclosed in
  the first ladder attempt, the identical core block across the
  conversational perf cases, unchanged action-tier session
  construction, all four ladders' per-attempt blocks (conversation
  core -> narrow -> broad -> full; high-match action narrow -> broad
  -> full; low-match action broad-32 -> full; answer-only single),
  and the escalation rungs reaching the full registry.
- **Fix-forward after independent review (Dec 29)**: the review of the
  merged two-tier slice found the low-match action broad rung was
  silently skipped (attempt 0 reused the near-empty narrow block
  instead of recomputing broad) in both production and the harness,
  and that escalation rested on a narrow refusal-phrasing lottery.
  The shared ladder helper now decides every attempt's block (attempt
  0 reuses the tiered first block only when the ladder starts narrow),
  the canonical refusal line and widened refusal patterns above landed
  with it, and the gate additions are pinned as described. The
  exported core tool names are frozen against stray mutation.
- The 5 s product / 10 s CI limits, the score floor, and the recall
  benchmark were not weakened. The streak this slice produced met the
  restore-to-blocking criterion below the same day; the numbers are in
  the streak record, measured, not claimed.

## Remaining debt (honest)

- The first action turn that discloses a tool still pays its schema
  prefill; a session-cap reset re-prefills the new block. Two-tier
  disclosure removes that cost from conversation turns only; it does
  not by itself prove 5 s on CPU hardware.
- A conversation-tier misclassification is recovered by escalation
  only when the reply recognisably cannot act (above), and the retry
  costs an extra generation; a hallucinated answer accepts with no
  retry. Model behaviour on the core-only block (does it say the
  canonical refusal instead of answering?) is proven only by the
  perf runs and device use, both still owed. Remaining
  gate-class debt, honestly: general-knowledge questions that could
  use a lookup tool ("who was Marie Curie"), bare statements that
  could be facts to remember ("my gate code is 1234"), and non-English
  phrasings still classify conversation tier.
- A valid-but-undisclosed tool name in a reply is treated as success
  (no retry) and executed, price actions excepted (filtered against
  the accepted block). Pre-existing; the core-only tier widens
  reliance on model name-guessing. Named debt, not changed here.
- Device TTFS (routine 4B, Vulkan where available) is UNVERIFIED; CI
  measures the 9B escalation model on CPU.

## Restore-to-blocking: criterion and streak record

Criterion (Dec 29): move the perf suite back into the Linux `build`
job as a blocking gate (and delete the report-only label) when the
report-only job passes the unchanged target -- every case within its
CI limit -- on **three consecutive completed perf jobs**. Counting
ruling: a pass is a completed perf job with every case PASS; a
cancelled workflow run (e.g. concurrency cancellation) counts neither
way; a completed job with any case FAIL resets the streak. The Linux
workflow does not run on main push (tags/dispatch/PR paths only).

Streak as extracted from job logs/artifacts, Dec 29, 2026 (all 14
cases PASS in each; conversational cases capital/renewable/Alice/
sheep/ice/turn-2 ms vs the 10,000 ms CI limit):

1. PR #657 head afd02c69, run 52606114309: 5668/6529/4423/4344/6388/4522
2. PR #658 head 7274a610, run 52616219117: 5090/6014/3331/3897/7093/2965
   (the run failed on a typecheck in another job; the perf job itself
   completed all-PASS, which is what the criterion counts)
3. PR #658 head 97ddf540, run 52619181045: 3812/5974/4786/5023/6492/5276
4. PR #658 head 964675ee, run 52624853211: 3711/5727/4154/4805/4734/5145
5. PR #658 head 57d83487, run 52630579767: 5252/4426/3121/3638/5433/2724
6. Main f548014a manual dispatch, run 52638821791:
   4394/4014/3475/3407/5420/3703

Six consecutive completed all-PASS perf jobs -- criterion met with
margin. Cancelled runs before the streak (f67bf990, 26cca751) counted
neither way; the last completed job with FAIL cases was #590 head
ee53fa99 (renewable/sheep/turn-2 at 26-55 s) before the two-tier gate.

Restored in this change: the perf suite runs as its own **blocking**
step in the Linux `build` job (own gate invocation, fresh
llama-server, so measurement semantics match the report-only job --
phrase+perf in one `all` invocation would warm the prompt cache and
flatter TTFS), numbers still published in summary/log/artifact, and
the report-only job and label are deleted. A pin test
(`windows/tests/perf-gate-blocking.test.ts`) fails if the report-only
label or an exit-0 swallow returns to the workflow. If the gate goes
red again it blocks and gets root-caused; the limit is not weakened
to restore green. Device TTFS remains UNVERIFIED.
