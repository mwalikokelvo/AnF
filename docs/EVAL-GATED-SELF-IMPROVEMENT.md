# Eval-gated self-improvement and memory hygiene

One rule: **a change to memory, a skill, code, or a model is never kept on
the proposer's say-so.** The candidate and the incumbent both run in shadow
on the same frozen cases, someone other than the proposer grades them, and
the candidate is kept only when it is better on the cases it targets and no
worse on every guard case. Otherwise the incumbent stays and the candidate
is quarantined with its reasons.

Core: `shared/domain/self-improvement.mjs` (dependency-free, plain ESM).
Gate: `scripts/eval-gate.mjs`. Tests:
`windows/tests/self-improvement-gate.test.ts`.

## What already existed, and what was missing (audited 2026-12-17)

- `.learn/` already had the right promotion *rule* — evidence + branch/PR +
  green CI + independent review, no free self-editing — but it was documents
  only. Nothing measured a candidate against the incumbent, so "evidence"
  could be the proposer's own impression that the change felt better.
- `windows/src/workspace/jarvis/voice/jarvis-memory.ts` stores facts the
  user asked for, and an evidence-gated experience lesson
  (`rememberExperience`) that today has **no production caller** — only its
  test. Neither path had provenance, poison vetoes, or quarantine.
- `build-loop/evals/` holds prompt cases for coding agents, not a runtime
  or promotion gate. `shared/domain/answer-evidence.ts` snapshots sources
  for answers; it does not grade turns.

So there is no runtime self-modification path to wire into, and this change
does not pretend otherwise: it gives the real `.learn` path a gate it must
run, and a core the app can import unchanged when a runtime proposer
exists. Explicit facts the user asks Kevo to remember are untouched — the
vetoes govern model-proposed memory, and the user's explicit word wins over
every content veto except the credential one.

## The promotion gate

```bash
node scripts/eval-gate.mjs digest    cases.json  # freeze: print frozenDigest
node scripts/eval-gate.mjs promotion run.json    # grade a shadow run
node scripts/eval-gate.mjs memory    batch.json  # veto memory candidates
node scripts/eval-gate.mjs turn      turn.json   # deterministic turn checks
```

Exit codes: `0` keep/clean, `2` blocked or bad input, `3` revert, no-gain,
or a failed turn check. The script reads one file and writes nothing; it
cannot promote, merge, or store anything. Paste its JSON trace into the
pull request or the `.learn/evidence/` file it supports.

A promotion input is plain JSON, so a run captured anywhere can be
re-graded: the proposal (`id`, `surface` one of memory/skill/code/model,
`proposerId`, optional `proposerFamily` and `seenCaseIds`), the
`frozenDigest`, the `cases`, a shadow `run` with `incumbent` and
`candidate` outputs per case, the deterministic `grader`, and an optional
model `judge`. Cases are `target` (what the change is for) or `guard`
(what must not get worse), carry `mustInclude` / `mustNotInclude` /
`exact` checks, and at least one must be `heldOut`.

Blocked — never passed — when:

- the grader is missing, is the proposer, or a judge is the proposer or the
  proposer's own model family;
- a required judge was skipped or unavailable (a missing API key in CI is a
  blocker with a reason, not a green light), or ran without scoring both
  sides;
- the cases do not match the frozen digest, were never frozen, contain no
  held-out case, or the proposer had seen a held-out case;
- the run was not shadow, a case has no deterministic check, either side's
  output is missing, or there is no applicable target or guard case;
- a case is n/a without a reason. n/a *with* a reason is excluded from the
  scores and kept in the trace.

Verdicts: `keep` (target strictly better, no guard case worse — one guard
regression is never averaged away, and an independent judge, when it ran,
did not score the candidate worse), `revert`, `no-gain` (churn is not
self-improvement), `blocked`. `resolvePromotion` turns a verdict into the
state a caller should store: revert/no-gain/blocked leave the incumbent
current and quarantine the candidate; even a keep stays pending until an
independent review is recorded. Passing the gate is measurement, not
approval — the `.learn` rule (evidence + branch/PR + green CI + independent
review) still applies in full.

`proposerView(cases)` is the only sanctioned way to hand cases to a
proposer: visible cases in full, held-out cases as a count only.

Honest limits: the digest is FNV-1a, chosen to make a changed case set
visible without platform crypto — it is not tamper-proof against someone
who edits both the cases and the digest, which is what independent review
is for. Deterministic checks measure what they name; a candidate can pass
every check and still read worse, which is why a judge or the user's own
ears may be required per surface, and why `required` exists. The gate
grades captured outputs; capturing a real shadow run from the local model
is UNVERIFIED and not built here.

## Memory hygiene

`vetoMemoryCandidates` — the model proposes, code decides, every refusal
carries its reason:

- credential-like text is quarantined redacted, confirmed or not;
- assistant text is vetoed (it is not something the user said);
  tool/external/injection-suspect/unknown content is quarantined until the
  user confirms it, so a page or tool result cannot plant a durable fact by
  being read;
- operational state (rate limits, token counts, provider credits, tool
  failures, cache hits) and chatter about what memory holds are vetoed.
  The patterns name the machinery narrowly: a bank balance or a slow train
  is the user's life and survives;
- a candidate whose significant words are all already known restates memory
  and is vetoed; one new word keeps it, and a batch cannot duplicate
  itself;
- a report turn keeps at most two facts and nothing the report covers.

## Turn checks

`checkTurn` grades a finished turn after the fact and never blocks or
rewrites a reply: non-empty, grounded numbers (every number in the reply
must appear in a source — strict, because a percentage threshold lets one
invented figure hide among nine copied ones; the failure names the figure),
errors admitted rather than swallowed, and elapsed time against a budget
(minutes matter on a local model, not dollars). Each check is pass, fail,
or n/a with the reason it could not run. Failures are evidence for a
morning report and for new eval cases: a live bug becomes a frozen case so
it cannot quietly return.

## Capture, scores, and skill authorship (Dec 17, 2026)

The gate could judge; nothing fed it real evidence. `shared/domain/
eval-capture.mjs` turns signals the apps already produce into cases and
scores, and the gate learned who wrote a skill.

**Cases.** Draft Accept / Keep-original in the writing editor and an
explicit spoken correction ("that's wrong", "try again") against the
previous pair are recorded in a bounded local store
(`windows/src/workspace/eval-case-store.ts`: this device only, 200 records,
4,000 chars a field, secret-shaped text dropped, export and delete-all on
the user's tap in the writing Tools menu, every install empty, nothing
synced or committed). `node scripts/eval-gate.mjs cases records.json`
builds and freezes them: kept-original is a target case whose expected is
the original, accepted a guard, accepted-then-edited a target whose
expected is the user's final. **Expected output is never model-invented**
(`user | user-edit | original | rule` only); a rejection with no correction
stays a draft, named in `dropped`, and can never freeze. `expectedSource`
is required — absent is refused, never assumed, though in a JSON file it
remains a declaration the reviewer checks when a case did not come from
the local store. Case identity and held-out are a digest of the grading
content alone, so renaming, reordering or padding a case cannot grind it
into the proposer's view, and a `mustNotInclude` must name the specific
wrong claim, never the whole reply. Corrections must be aimed at the
reply: "actually, it's a nice day", "say that again please" and "the
homily was too long" record nothing. Credential-shaped text
(`api_key=`, `password:`, `Bearer`, `github_pat_`, the scanner's shapes)
and fields over 4,000 chars are dropped whole, with text-free counters in
the export so no drop is silent. Eval cases and the grader stay outside any proposer loop's writable
tree: an agent that can reach its measuring instrument will edit the
instrument (the Darwin Godel Machine removed the logging its own detector
depended on). Gate releases on whole journeys passing, not check counts.

**Scores** (`eval-gate.mjs score <kind> <file>`), one shape, n/a with a
reason below the evidence floor, never 0, never averaged across kinds, and
never applied automatically — a score informs a gated proposal:
tests from TAP with a required baseline total, an executed floor and a
skip cap (deleting or skipping the suite is n/a, indented subtests never
double-count, a plan mismatch is a truncated run); a Spanish scheduler snapshot labelled a **proxy, not
retention**, plus true retention ready for per-review events (due reviews
only, learning steps excluded, floor 30); voice ears verdicts categorical
forever, resolved engine only, device fallback never counts for the pack,
no ASR or similarity substitute; draft acceptance with accepted-text
retention (do-nothing and whitespace-only revisions excluded, so
distance zero cannot win); trace completion, where only `answered`
counts and unfinished or unknown verdicts stay in the denominator
(cancelled runs are counted but not judged), which says runs finish,
never that answers were right. Retention events must record both elapsed
time and due; voice verdicts need a pack engine from an allowlist and a
model hash; a corrupt scheduler export clamps inside 0..1.
There is no composite health percentage.

**Skill authorship, surface-scoped** (skill, and lesson-type memory; code,
model and ordinary facts unchanged). SkillsBench (arXiv:2602.12670,
verified): curated skills +16.2pp, skills an agent wrote cold before the
task -1.3pp, and even curated skills made 16 of 84 tasks worse. That
refutes cold self-authoring, not drafting from real failed traces, so the
gate is not "a human types it" but "nothing from nothing":
`authorKind` recorded, **every** declared author needs real
`sourceCaseIds` (never held-out ones) or a pinned human source with an
immutable revision, unfilled templates are blocked (honest text about
TODO lists is not), a memory proposal must declare fact or lesson, and
the declared tap must name the exact text hash, who tapped and when —
batched, never a drip. Honest limit: the gate reads plain JSON with an
FNV digest, so authorship and approval are **self-declared evidence,
not verified** — a proposer can compute the hash, which is exactly why
declaring "human" buys no exemption and why the trace hands verification
against real history to the independent review.
Human and vendored skills still run the same frozen cases; authorship is
not a pass. **This does not overturn `AGENTS.md` section 14** (Skill
Creator by default, do not hand-write `SKILL.md`): that is a standing rule
and needs the user's word. Recommended replacement, the user's word only: skills
come from real corrections or pinned human sources, an agent may draft
from those, eval plus the user's batched tap on the exact text before it counts,
generic generated skills do not ship.

Queued, not built here: the Spanish per-review event row and the Books
ear-verdict tap (each waits for its in-flight lane; both score shapes are
ready), post-accept retention read at the next note save, the capture
runner consuming frozen cases, and gating or deleting the unwired
`rememberExperience` lesson door. Device behaviour of the two hooks is
UNVERIFIED; the core and CLI are proven by
`windows/tests/eval-capture.test.ts`, synthetic fixtures only.

## UNVERIFIED

No runtime proposer, shadow capture from the local model, in-app memory
consolidation, or device behaviour is built or claimed here. Verified is
the deterministic core and CLI, by the test file above, in CI.
