# Agent threat guards

One compromised tool can influence every other connected tool — email,
calendar, docs, contacts, browser, messaging, finance, code. These
guards make the four standard changes mechanical, enforced at action
dispatch in code outside the model (`shared/domain/agent-threat-guard.ts`,
wired into `executeKevoAction` / `executeKevoToolCalls`, shown in the
Agent threat guards panel on the dashboard):

1. **Restrict sensitive access** — least-privilege scopes
   (`read/write/send/delete/spend/publish`) per agent mode and surface.
   Unknown agent, tool, surface or scope is denied by default; every
   refusal is receipted.
2. **Separate agent permissions** — voice desk, background agent,
   computer-use, connector gateway, marketplace packs and the model
   loop hold different grants. The voice desk holds no email, messaging,
   code or spend scope; the background agent holds no send/delete/spend
   scope, which is why its risky steps stay proposals; the model loop
   is read-only. The panel's connected-tools risk map and blast-radius
   paths are computed from these grant ceilings; a surface is only
   reachable where that surface's own gate also grants it (per-app
   computer-use grants, per-connector ceilings), which the map does
   not read live.
3. **Approval for financial and other irreversible actions** —
   send/delete/spend/publish first become a proposal bound to the exact
   payload hash, destination and task legs, with expiry. Only the
   user approves (another agent's name is refused, as is
   self-approval), the approval is consumed once (replay refused),
   and a swapped payload/destination/task is refused and kills it.
   The panel shows a redacted summary (what, where, sensitive kinds,
   field names — never values) before approval. Whole-list voice clears park behind the same
   spoken yes/no as before; the yes now approves that exact proposal.
4. **Independent monitoring** — every grant decision, denial, approval
   and trifecta block is appended to a hash-chained receipt log
   (persisted on this device). Agents cannot disable or clear it;
   attempts are refused and receipted as alerts. Tampering with stored
   receipts breaks chain verification and is not trusted on load;
   the persisted head/sequence anchor also catches tail truncation.
   Wiping the whole store on the same device still resets clean.

Plus:

- **Sensitive-data fence** — secret-shaped, financial or private
  payloads (including spaced, zero-width, URL-encoded and base64
  disguises) cannot go to an external destination without scope plus
  approval. Receipts carry kinds and hashes, never values; values are
  never spoken.
- **Lethal trifecta** — private data + untrusted content + external
  communication in one task (including across a tool-call sequence, and across sequences
  within two minutes for the voice desk) is blocked at dispatch,
  or forced through approval of the exact payload. Other agent
  modes do not share that leg memory yet.
  Any pair stays allowed within scope.

## Builds on, does not replace

Secret broker (memory-only, host-bound), background-agent proposals
(send/delete/purchase recorded, never executed), computer-use grants
(generation-bound, payload-hash approvals, Esc-twice revoke),
marketplace pack refusals, the voice action guard (risk classes,
garble checks, speech redaction) and FreeLLMAPI Tier A/B routing all
keep doing their jobs; this is the shared scope/approval/monitor layer
above them.

## Honest limits

- Same device, same account: this stops a confused or injected agent
  from exceeding its scopes and leaves evidence when it tries. It is
  not a vault against local malware.
- Deterministic commands the user speaks themselves are the user
  acting, not an agent, and keep their existing confirmations.
- Approving a proposal in the panel arms one exact payload; it does
  not execute anything by itself. The requesting agent must re-present
  the identical payload before expiry, once.
- Computer-use, connector-gateway, background-agent and marketplace
  surfaces keep their own existing gates; their grants are in the risk
  map, and their dispatch paths are the next wiring step if a shared
  call site emerges. Voice-desk model-chosen dispatch is wired now.
