# Drift gates — human opinion along the process

Full automation with no room, time, or space for a human opinion during
the process is how a job goes off a little, then off a lot, then has to
restart. Drift gates slow each stage down a little so the whole job
goes faster: opinion injected along the process makes a better product
than opinion only at the end.

## What runs, on this device

- **Intended vs actual drift meter, per stage.** Every gated job
  (background-agent, workflow, or manual) carries an intent statement;
  every stage carries its own. Reporting a stage's actual steps/output
  runs the meter: score 0–1, band on-course / slight / drifted /
  danger, with the missing and extra terms named.
- **Human opinion slots, batched.** A tripped gate opens a slot and
  only that job's next stage waits — safe parallel jobs keep moving.
  All waiting slots collect into ONE numbered decision list. No drip,
  no partial-report back-and-forth.
- **Early-correction vs restart cost math, in the receipt.** Catching
  drift at stage 2 of 5: redo one stage (20 units in the synthetic
  proof) vs discovering it at the end and redoing that stage plus
  everything built on it (45), or finishing drifted and restarting the
  whole job (110). The receipt shows the numbers.
- **Presets:** gate every stage (default), gate on drift threshold, or
  danger-only. Danger stages pause plainly under every preset.
- **Opinion injection changes course:** accept the actual, redo the
  stage with a correction, or update the intent (drift re-measured
  against the new intent). Every path is receipted in a persisted,
  exportable ledger.
- **The agent cannot disable its own gates** or loosen the preset, and
  cannot inject its own opinion. Turning gates off needs the owner's
  explicit permission (two taps), same pattern as self-improvement.
  Agent attempts are refused and ledgered.

## Honest scope

The meter is lexical — it compares intent words to actual words. It is
a tripwire, not a semantic judge; the human opinion in the slot is the
judgement. Actuals are reported into the panel (or jobs imported from
the background-agent queue / workflow-studio run already on the
device); this surface does not itself run agents, send, spend, or
release. State and ledger persist on-device only (localStorage),
exportable as JSON. Device behaviour is UNVERIFIED until run in the
installed app.

Core: `shared/domain/drift-gates.ts` · Panel:
`windows/src/workspace/drift-gates-panel.ts` · Tests:
`windows/tests/drift-gates.test.ts` (includes the synthetic proof:
drift caught at stage 2, parallel job advanced, redo fixed it).
