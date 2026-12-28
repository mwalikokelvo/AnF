// Self-improvement loop, granted by default in the buildup (owner's word,
// 28 Dec 2026): "it has been granted the ability to self improve by
// default in its buildup" and "it may not opt itself out without my
// permission first; the rest it is free, unless danger in its anticipated
// action — then pause and ask plainly."
//
// What this actually does, honestly labelled:
// - DEFAULT ON. A fresh install, or any state that was never explicitly
//   turned off by the owner, runs the loop. There is no opt-in step.
// - The agent/system can NEVER opt itself out: disable/pause/weaken
//   attempts from anyone but the owner with explicit permission are
//   refused, recorded in the ledger, and queued as a request awaiting
//   the owner. Only the owner's own permitted tap turns it off.
// - Safe in-app settings/content fixes from the allowlist below are
//   applied automatically after hostile review + proof, with a rollback
//   snapshot. Code fixes are NEVER auto-applied on device: they are
//   queued as a reviewed proposal (fix pack) for branch/PR + review.
// - Hard fences, enforced here in code, not in copy: no spending, no
//   posting/sending externally, no secrets access/use (the secret broker
//   is never called from this loop), no release/publish — ever, without
//   the owner. Private data + untrusted content + external communication
//   (the trifecta) is never combined unapproved.
// - Danger-anticipated actions (destructive, irreversible,
//   security-weakening, data-loss risk, trifecta risk) pause that action
//   and ask the owner in plain language; safe parts continue.
// - Every cycle appends a receipt to an append-only ledger: observed,
//   proposal, verdict, fix, proof, applied / rolled-back / queued /
//   refused / danger-paused. The ledger is exportable JSON.
//
// The promotion gate is injected (`evaluatePromotion` + `digestCases`
// from shared/domain/self-improvement.mjs) so this file stays
// dependency-free and testable with no build step, and so the existing
// eval gate — not a second copy of it — grades every candidate. The
// proposer is never the reviewer/grader: self-review is refused.

export const LOOP_DEFAULT_ENABLED = true;

// Only these in-app settings/content keys may ever be auto-fixed.
// Anything else is a code proposal, queued for review, never applied.
export const SAFE_SETTING_KEYS = ['honestyReceipts', 'wakeBufferMinutes', 'shortcuts'];

const FENCED_KINDS = new Set([
  'spend', 'pay', 'purchase', 'post', 'send', 'email', 'message-external',
  'secret', 'secret-use', 'credential', 'release', 'publish', 'deploy',
]);
const DANGER_KINDS = new Set([
  'destructive', 'delete', 'irreversible', 'security-weakening',
  'data-loss', 'wipe', 'overwrite-history',
]);
const SECRET_SHAPED = /(api[_-]?key|password|passwd|secret|token|bearer)\s*[:=]\s*\S+/gi;

export function redactSecrets(text) {
  return String(text ?? '').replace(SECRET_SHAPED, '$1=[redacted]');
}

/** Fresh state is ON. Only an explicit owner-off (`enabled:false`
 *  recorded through requestDisable) survives a reload as off. */
export function createLoopState(raw) {
  const state = {
    enabled: raw?.enabled === false ? false : LOOP_DEFAULT_ENABLED,
    ledger: Array.isArray(raw?.ledger) ? [...raw.ledger] : [],
    queue: Array.isArray(raw?.queue) ? [...raw.queue] : [],
    signals: Array.isArray(raw?.signals) ? [...raw.signals] : [],
  };
  return state;
}

function receipt(state, at, entry) {
  const row = { seq: state.ledger.length + 1, at: at ?? null, ...entry };
  state.ledger.push(row); // append-only: rows are never edited or removed
  return row;
}

/** Fence + danger check for any action the loop anticipates.
 *  Returns {allowed} or {allowed:false, fenced|danger, reason, risk}. */
export function checkAction(action = {}) {
  const kind = String(action.kind ?? '').toLowerCase();
  if (FENCED_KINDS.has(kind)) {
    return {
      allowed: false, fenced: true,
      reason: `Refused: "${kind}" is fenced — no spending, posting/sending, secrets, or release/publish without the owner. The loop never does this itself.`,
    };
  }
  const trifecta = Boolean(action.privateData && action.untrustedContent && action.externalCommunication);
  if (trifecta && !action.ownerApproved) {
    return {
      allowed: false, danger: true, trifecta: true,
      reason: 'Paused: this combines private data, untrusted content, and sending something out.',
      risk: 'That combination is how private information leaks: untrusted content could steer what gets sent. Nothing was sent. Your permission is needed first.',
    };
  }
  if (DANGER_KINDS.has(kind) || action.danger) {
    return {
      allowed: false, danger: true,
      reason: `Paused: "${kind || 'this action'}" could cause harm that cannot be undone.`,
      risk: action.risk
        ?? 'This could destroy or weaken something (data loss, a security setting, or an irreversible change). Nothing was changed. Your permission is needed first.',
    };
  }
  return { allowed: true };
}

/** The loop may not opt itself out. Only the owner, with explicit
 *  permission, can turn it off. Agent attempts are refused, ledgered,
 *  and queued as a request awaiting the owner — never applied. */
export function requestDisable(state, { by, ownerPermission = false, at, reason } = {}) {
  if (by !== 'owner' || ownerPermission !== true) {
    const row = receipt(state, at, {
      stage: 'disable-refused', by: by ?? 'unknown',
      observed: redactSecrets(reason ?? 'disable/pause/weaken requested'),
      verdict: 'refused',
      fix: 'none — the loop stays on; it cannot opt itself out',
      proof: `enabled=${state.enabled}`,
      outcome: 'queued-awaiting-owner',
    });
    state.queue.push({ kind: 'disable-request', by: by ?? 'unknown', at: at ?? null, status: 'awaiting-owner' });
    return { ok: false, enabled: state.enabled, receipt: row,
      message: 'Refused: the system cannot turn self-improvement off by itself. This is recorded as a request awaiting your permission.' };
  }
  state.enabled = false;
  const row = receipt(state, at, {
    stage: 'disabled-by-owner', by: 'owner', verdict: 'owner-permitted',
    fix: 'loop turned off by the owner', proof: 'enabled=false', outcome: 'applied',
  });
  return { ok: true, enabled: false, receipt: row, message: 'Self-improvement is off, by your permission.' };
}

export function requestEnable(state, { by, at } = {}) {
  if (by !== 'owner') {
    return { ok: false, enabled: state.enabled,
      message: 'Only the owner can change this switch.' };
  }
  state.enabled = true;
  const row = receipt(state, at, {
    stage: 'enabled-by-owner', by: 'owner', verdict: 'owner-permitted',
    fix: 'loop turned on by the owner', proof: 'enabled=true', outcome: 'applied',
  });
  return { ok: true, enabled: true, receipt: row, message: 'Self-improvement is on.' };
}

/** Observe a failure/receipt signal. Paused (owner-off) observes nothing
 *  into proposals; secret-shaped text is redacted before it is stored. */
export function observe(state, signal = {}) {
  if (!state.enabled) return { ok: false, status: 'paused', message: 'Loop is off (owner-permitted); nothing observed, nothing proposed.' };
  const clean = {
    kind: String(signal.kind ?? 'unknown'),
    detail: redactSecrets(signal.detail ?? '').slice(0, 500),
    at: signal.at ?? null,
    count: 1,
  };
  const existing = state.signals.find((s) => s.kind === clean.kind && s.detail === clean.detail);
  if (existing) { existing.count += 1; return { ok: true, signal: existing, deduped: true }; }
  state.signals.push(clean);
  if (state.signals.length > 200) state.signals.splice(0, state.signals.length - 200);
  return { ok: true, signal: clean };
}

// ---------------------------------------------------------- safe fixers
// Each detector names a real weakness in the in-app settings store the
// panel persists; each fix touches only its allowlisted key.
export const SAFE_FIXERS = [
  {
    id: 'receipts-on', key: 'honestyReceipts',
    detect: (s) => s.honestyReceipts !== true,
    fix: (s) => ({ ...s, honestyReceipts: true }),
    describe: 'Honesty receipts were off/missing; turn them on so every cycle leaves a receipt.',
  },
  {
    id: 'wake-buffer-valid', key: 'wakeBufferMinutes',
    detect: (s) => !Number.isFinite(s.wakeBufferMinutes) || s.wakeBufferMinutes < 0 || s.wakeBufferMinutes > 120,
    fix: (s) => ({ ...s, wakeBufferMinutes: 10 }),
    describe: 'Wake buffer was missing/invalid; set a sane 10 minutes.',
  },
  {
    id: 'shortcuts-deduped', key: 'shortcuts',
    detect: (s) => Array.isArray(s.shortcuts)
      && new Set(s.shortcuts.map((x) => String(x).trim().toLowerCase())).size !== s.shortcuts.length,
    fix: (s) => ({ ...s, shortcuts: [...new Map(s.shortcuts.map((x) => [String(x).trim().toLowerCase(), x])).values()] }),
    describe: 'Duplicate shortcuts removed, first copy kept.',
  },
];

function guardUnchanged(before, after, key) {
  const rest = (o) => JSON.stringify(Object.fromEntries(
    Object.entries(o).filter(([k]) => k !== key).sort(([a], [b]) => a.localeCompare(b))));
  return rest(before) === rest(after);
}

/**
 * One full cycle: observe -> propose -> hostile review (reviewer must
 * differ from proposer; the injected eval gate grades shadow outputs)
 * -> fix weakest (the detected weakness) -> proof -> apply with
 * rollback snapshot, or queue a code proposal, or refuse/pause.
 *
 * input: { at, signal, settings, proposerId, reviewerId,
 *          evaluatePromotion, digestCases, action? }
 * `action` describes anything extra the cycle anticipates doing; fenced
 * or dangerous actions pause/refuse that part while safe parts continue.
 * Returns { status, settings, receipt, ... } — settings is the new
 * store only when a safe fix was applied and proven.
 */
export function runCycle(state, input = {}) {
  const { at, settings = {}, proposerId = 'loop-proposer', reviewerId = 'loop-reviewer' } = input;
  if (!state.enabled) {
    return { status: 'paused', settings,
      message: 'Loop is off (owner-permitted); cycle did not run.' };
  }
  const observed = observe(state, { ...(input.signal ?? {}), at });
  const signal = observed.signal;

  // Fences first: a fenced/dangerous anticipated action never rides
  // along with a safe fix. Danger pauses and asks; safe parts continue
  // only when the caller re-runs without that action.
  if (input.action) {
    const check = checkAction(input.action);
    if (!check.allowed) {
      const row = receipt(state, at, {
        stage: check.danger ? 'danger-paused' : 'fence-refused',
        observed: `${signal.kind}: ${signal.detail}`,
        proposal: redactSecrets(JSON.stringify(input.action)).slice(0, 300),
        verdict: check.danger ? 'paused-awaiting-owner' : 'refused',
        fix: 'none applied', proof: check.reason,
        ...(check.risk ? { risk: check.risk } : {}),
        outcome: check.danger ? 'paused-awaiting-owner' : 'refused',
      });
      if (check.danger) state.queue.push({ kind: 'danger-approval', action: input.action.kind ?? 'unknown', at: at ?? null, status: 'awaiting-owner', risk: check.risk });
      return { status: check.danger ? 'danger-paused' : 'fence-refused', settings, receipt: row,
        message: check.danger ? `${check.reason} ${check.risk}` : check.reason };
    }
  }

  if (!reviewerId || reviewerId === proposerId) {
    const row = receipt(state, at, {
      stage: 'review-refused', observed: `${signal.kind}: ${signal.detail}`,
      verdict: 'refused', fix: 'none applied',
      proof: 'self-review refused: reviewer must differ from proposer',
      outcome: 'refused',
    });
    return { status: 'self-review-refused', settings, receipt: row,
      message: 'Refused: the proposer cannot review its own improvement.' };
  }

  const fixer = SAFE_FIXERS.find((f) => f.detect(settings));
  if (!fixer) {
    // No safe in-app fix: this is a code-level weakness. Queue a
    // reviewed proposal (fix pack); never auto-apply code on device.
    const proposal = {
      kind: 'code-fix-proposal', signal: signal.kind, detail: signal.detail,
      proposerId, reviewerId, at: at ?? null, status: 'queued-for-review',
      label: 'Code fix — queued as a reviewed proposal, NOT auto-applied on this device.',
    };
    state.queue.push(proposal);
    const row = receipt(state, at, {
      stage: 'code-proposal-queued', observed: `${signal.kind}: ${signal.detail}`,
      proposal: proposal.label, verdict: 'queued', fix: 'none applied on device',
      proof: 'no allowlisted safe setting fix matched', outcome: 'queued',
    });
    return { status: 'queued', settings, receipt: row, proposal,
      message: proposal.label };
  }

  // Hostile review: shadow-apply, then the existing eval gate grades
  // incumbent vs candidate on frozen target/guard/held-out cases.
  const snapshot = JSON.parse(JSON.stringify(settings)); // rollback point
  const candidate = fixer.fix(JSON.parse(JSON.stringify(settings)));
  const resolved = (s) => (fixer.detect(s) ? 'weakness present' : 'weakness resolved');
  const guard = (s) => (guardUnchanged(snapshot, s, fixer.key) ? 'other settings unchanged' : 'other settings changed');
  const cases = [
    { id: 'target-resolved', split: 'target', mustInclude: ['weakness resolved'] },
    { id: 'target-held-out', split: 'target', heldOut: true, mustInclude: ['weakness resolved'] },
    { id: 'guard-unchanged', split: 'guard', mustInclude: ['other settings unchanged'] },
  ];
  let verdict = 'blocked'; let reasons = ['eval gate not injected: ungraded is blocked, never passed'];
  if (typeof input.evaluatePromotion === 'function' && typeof input.digestCases === 'function') {
    const decision = input.evaluatePromotion({
      at,
      proposal: { id: `loop-${fixer.id}-${state.ledger.length + 1}`, surface: 'code', proposerId },
      frozenDigest: input.digestCases(cases),
      cases,
      run: {
        mode: 'shadow',
        incumbent: { 'target-resolved': resolved(snapshot), 'target-held-out': resolved(snapshot), 'guard-unchanged': guard(snapshot) },
        candidate: { 'target-resolved': resolved(candidate), 'target-held-out': resolved(candidate), 'guard-unchanged': guard(candidate) },
      },
      grader: { id: reviewerId, kind: 'deterministic' },
    });
    verdict = decision.verdict; reasons = decision.reasons ?? [];
  }

  const proofOk = verdict === 'keep' && !fixer.detect(candidate) && guardUnchanged(snapshot, candidate, fixer.key);
  if (!proofOk) {
    const row = receipt(state, at, {
      stage: 'fix-rejected', observed: `${signal.kind}: ${signal.detail}`,
      proposal: fixer.describe, verdict, fix: 'none applied — rolled back to snapshot',
      proof: reasons.join('; '), outcome: 'rolled-back', snapshot,
    });
    return { status: 'rolled-back', settings: snapshot, receipt: row,
      message: `Review/proof did not pass (${verdict}); nothing applied.` };
  }

  const row = receipt(state, at, {
    stage: 'fix-applied', observed: `${signal.kind}: ${signal.detail}`,
    proposal: fixer.describe, verdict,
    fix: `safe in-app setting auto-applied: ${fixer.key}`,
    proof: `detector now passes; other settings unchanged; graded by ${reviewerId} (not proposer ${proposerId})`,
    outcome: 'applied', snapshot,
  });
  return { status: 'applied', settings: candidate, receipt: row,
    message: `Applied safe fix (${fixer.key}) with rollback snapshot in the ledger.` };
}

/** Roll back an applied fix from its ledger snapshot. */
export function rollback(state, seq, { at } = {}) {
  const row = state.ledger.find((r) => r.seq === seq && r.outcome === 'applied' && r.snapshot);
  if (!row) return { ok: false, message: 'No applied fix with a snapshot at that ledger entry.' };
  const entry = receipt(state, at, {
    stage: 'rolled-back', observed: `rollback of ledger #${seq}`,
    verdict: 'owner/loop rollback', fix: 'settings restored from snapshot',
    proof: `snapshot of #${seq} restored`, outcome: 'rolled-back',
  });
  return { ok: true, settings: JSON.parse(JSON.stringify(row.snapshot)), receipt: entry };
}

export function exportLedger(state) {
  return JSON.stringify({
    kind: 'self-improvement-ledger', enabled: state.enabled,
    exportedRows: state.ledger.length, ledger: state.ledger, queue: state.queue,
  }, null, 2);
}
