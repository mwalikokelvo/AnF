# Self-improvement loop — granted by default

Owner's word, 28 Dec 2026: the system "has been granted the ability to
self improve by default in its buildup"; it "may not opt itself out
without my permission first; the rest it is free, unless danger in its
anticipated action — then pause and ask plainly."

## What runs, honestly labelled

- **Default ON.** Fresh installs and any state never explicitly turned
  off by the owner run the loop; opening the dashboard runs a cycle.
  There is no opt-in step. Panel: "Self-improvement — on by default"
  on the dashboard (`windows/src/workspace/self-improve-panel.ts`).
- **It cannot opt itself out.** Disable/pause/weaken attempts from the
  agent/system are refused in code, written to the ledger, and queued
  as a request awaiting the owner. The visible control is labelled
  "Turn off — needs your permission" and takes the owner's explicit
  two-tap permission. Owner-off actually stops observation and cycles.
- **Free within fences.** Safe fixes to the loop's own on-device
  settings/content store (allowlist: `honestyReceipts`,
  `wakeBufferMinutes`, `shortcuts`) auto-apply after hostile review
  (reviewer ≠ proposer; self-review refused) and proof through the
  existing eval gate (`shared/domain/self-improvement.mjs`, reused),
  with a rollback snapshot in the ledger.
- **Code fixes are never auto-applied on device.** They queue as a
  reviewed proposal (fix pack) for branch/PR + independent review,
  labelled exactly that in the UI and ledger.
- **Hard fences in code** (`checkAction` in
  `shared/domain/self-improve-loop.mjs`): no spending, no
  posting/sending externally, no secrets access/use (the secret broker
  is never called from this loop), no release/publish without the
  owner. Private data + untrusted content + external communication is
  never combined unapproved.
- **Danger pauses and asks.** Destructive, irreversible,
  security-weakening, data-loss, or trifecta-risk actions pause with a
  plain-language risk message and queue for the owner; safe parts
  proceed freely.
- **Ledger.** Append-only receipts per cycle (observed, proposal,
  verdict, fix, proof, applied/rolled-back/queued/refused/
  danger-paused), persisted on-device (`localStorage`), exportable as
  JSON from the panel. Rollback of the last applied fix is one tap.

Core: `shared/domain/self-improve-loop.mjs` (dependency-free; the eval
gate is injected). Tests: `windows/tests/self-improve-loop.test.ts`
(default-on, synthetic weakness end-to-end, rollback, agent
self-disable refused, owner-permitted disable stops the loop, fence
refusals, danger pause + safe proceeds, self-review refused, secret
redaction).

## UNVERIFIED

Device behaviour (installed app, dashboard render, localStorage across
restarts) is UNVERIFIED until seen on a device. The auto-applied store
is the loop's own on-device settings/content store; wiring those keys
into other subsystems is future work, not claimed here. No model
proposer is wired: proposals today come from deterministic detectors
and observed error/failed-check signals.
