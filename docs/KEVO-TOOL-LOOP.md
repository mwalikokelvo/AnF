# Kevo guardrail, tool-result loop and run traces (Dec 17, 2026)

Patterns studied from Google's ADK course and docs, implemented as original
AnF code. ADK itself is not adopted: AnF is TypeScript + Rust, ADK is a
Python server framework, Gemini-first (Tier B, public-only for us), and the
patterns that matter are a few hundred lines here.

## What was actually missing

Kevo's agent was one model turn: pruned tools, up to three tool-set-widening
retries, sequential execution, results spoken. Tool results were never fed
back to the model, the named tool guard was test-only and validated tools
AnF does not have (`read_file`, `run_command`), and three logs existed with
no run id joining a model call to its tools and verdict.

## The three pieces

1. **Guardrail** (`kevo-action-guard.ts`, wired into `executeKevoAction`).
   Every real action is classified `read` / `action` / `confirm` /
   `sensitive`, with a test that fails when a new action has no class.
   Unclassified actions and non-web `open_site` schemes fail closed.
   Whole-list clears chosen by the model park behind the same spoken yes/no
   the voice fast paths always used — before this, only the fast path
   confirmed. Spoken results are secret-redacted (known shapes; a requested
   generated password is the one exception) and capped. Model-bound results
   are redacted harder, capped smaller, and labelled as data, not
   instructions.
2. **Bounded tool-result loop** (`kevo-tool-loop.ts`, wired in `main.ts`
   `askAI`, with a native `tool_data` message in `kevo_ask`). At most 3
   tool rounds, data tools only, repeat-fingerprint stop, 3-minute
   wall-clock cap between calls, Stop honoured, tools-off final answer, and
   a typed verdict (`answered` / `exhausted` / `repeat-stopped` / `blocked`
   / `time-capped` / `cancelled` / `model-failed`) with a named unresolved
   list. It opens only for a synthesis request ("search my notes and
   summarise…") whose first calls are all data tools.
3. **Run traces** into the existing `kevo-log.jsonl`: one `run_id` per model
   request, `model` / `tool` / `verdict` spans with timings and names only —
   never the question, arguments or results. `scripts/kevo-traces.mjs`
   prints the last runs and the slowest step.

## Cost and honest limits

Every loop round is another local-model call. On the user's 8 GB machine a
routine call has measured from under a minute to several minutes under
load, so a three-round loop can add minutes to one spoken request. That is
why plain commands and lookups never enter it, the wall clock caps it, and
the traces exist: measure on the device, do not guess. Device behaviour,
real-model tool choice inside the loop, and latency are UNVERIFIED. The
model in the tests is a script; the tests prove the brakes, not the brain.

Tool data in the prompt is an injection surface even labelled. The defence
is structural, not the label: only read tools are offered or run inside the
loop, clears and the clipboard are unreachable from it, and anything else
the model asks for is refused by name in `unresolved`.

## Queued, not built here

- **Eval capture runner** for the #443 gate: a script that runs frozen cases
  through the local model (or replays captured traces) and emits the
  `run.json` the gate already eats, seeded from the tool-selection benchmark
  and real `checkTurn` failures. It needs a live local-model endpoint to
  capture from, so it is its own slice; the traces above are its input.
- On-demand critic/refiner for drafts, with deterministic exit checks, if
  wanted. Never in the voice path.
- No parallel model agents, no LLM router, no MCP client: each fights the
  hardware or duplicates a wired mechanism.
