/**
 * AI consent / budget / health core (original, local only).
 *
 * Pattern adapted from studying how a self-hosted reading server gates
 * its optional AI companion: off until a person turns it on, the scope
 * of what may leave the device is named before consent is recorded,
 * spend is reserved up front against a cap, crossing 80% warns and
 * 100% pauses, and a job that lands at more than 3x its estimate
 * pauses for a human continue/cancel instead of quietly continuing.
 * No code or look copied; this module calls no provider, holds no key
 * (only a "a key is present" boolean in health checks), and sends
 * nothing anywhere. Amounts are integer cents so caps cannot drift.
 */

export type AiScope = 'local-only' | 'before-my-place' | 'whole-document';

export const AI_SCOPE_LABELS: Record<AiScope, string> = {
  'local-only': 'Local only — nothing leaves this device',
  'before-my-place': 'Only text before my place (spoiler boundary)',
  'whole-document': 'Whole document text',
};

export const AI_CONSENT_LIMITS =
  'Off by default. Nothing is sent anywhere by this panel: it records ' +
  'consent scope against a session-only cap you set, and checks health ' +
  'signals you supply (none supplied means unknown, never a pass). Reloading resets consent and budget state; no provider is connected here and nothing is spent. Only explicitly saving the receipt writes a synthetic summary to your local log. A real provider call would still need its own ' +
  'connection, and whole-document scope means the full text would leave ' +
  'this device — that warning must be acknowledged before consent counts.';

export interface ConsentRecord {
  scope: AiScope;
  grantedAt: string; // ISO date supplied by caller
  wholeTextWarningAck: boolean;
}

export type PauseReason = 'cap-reached' | 'overrun-needs-decision' | 'turned-off';

export interface BudgetState {
  enabled: boolean;
  consent: ConsentRecord | null;
  monthlyCapCents: number; // session-only cap the user sets; not a billing-period ledger
  outstanding: readonly Reservation[];
  spentCents: number;
  reservedCents: number;
  requests: number;
  paused: PauseReason | null;
  settledIds?: string[];
}

export function initialBudget(monthlyCapCents = 0): BudgetState {
  return {
    enabled: false, // off by default, always
    consent: null,
    outstanding: [],
    monthlyCapCents: clampCap(monthlyCapCents),
    spentCents: 0,
    reservedCents: 0,
    requests: 0,
    paused: 'turned-off',
  };
}

function clampCap(cents: number): number {
  if (!Number.isFinite(cents)) return 0; // no cap is invented
  return Math.min(100_000, Math.max(0, Math.floor(cents)));
}

/** Record consent. Whole-document scope without the warning ack is refused. */
export function grantConsent(
  state: BudgetState,
  scope: AiScope,
  grantedAt: string,
  wholeTextWarningAck = false,
  proposedCapCents = state.monthlyCapCents,
): { state: BudgetState; ok: boolean; reason: string } {
  if (!['local-only', 'before-my-place', 'whole-document'].includes(scope)
    || !/^\d{4}-\d{2}-\d{2}/.test(grantedAt)) {
    return { state, ok: false, reason: 'Consent scope or date was not recognised; nothing was recorded.' };
  }
  if (scope === 'whole-document' && !wholeTextWarningAck) {
    return { state, ok: false, reason: 'Whole-document scope needs the full-text warning acknowledged first.' };
  }
  if (!Number.isSafeInteger(proposedCapCents) || proposedCapCents < 0 || proposedCapCents > 100_000 || proposedCapCents < state.spentCents + state.reservedCents) {
    return { state, ok: false, reason: 'Choose a valid cap covering committed cents; nothing changed.' };
  }
  if (state.outstanding.length) return { state, ok: false, reason: 'Settle or cancel all active reservations first.' };
  const next: BudgetState = {
    ...state,
    monthlyCapCents: proposedCapCents,
    enabled: true,
    consent: { scope, grantedAt, wholeTextWarningAck },
    paused: state.paused === 'overrun-needs-decision' ? state.paused : proposedCapCents === state.spentCents ? 'cap-reached' : null,
  };
  return { state: next, ok: true, reason: `Consent recorded: ${AI_SCOPE_LABELS[scope]}.` };
}

/** Turning off drops consent, releases outstanding reservations, and pauses; spend history is kept, not erased. */
export function revokeConsent(state: BudgetState): BudgetState {
  return { ...state, enabled: false, consent: null, outstanding: [], reservedCents: 0, paused: 'turned-off' };
}

export function remainingCents(state: BudgetState): number {
  return Math.max(0, state.monthlyCapCents - state.spentCents - state.reservedCents);
}

/** Fraction of cap committed (spent + reserved), 0..>1. Cap 0 = fully committed. */
export function committedFraction(state: BudgetState): number {
  if (state.monthlyCapCents <= 0) return 1;
  return (state.spentCents + state.reservedCents) / state.monthlyCapCents;
}

export interface Reservation {
  readonly id: string;
  readonly estimateCents: number;
}

export type ReserveOutcome =
  | { ok: true; reservation: Reservation; warning: string | null; state: BudgetState }
  | { ok: false; reason: string; state: BudgetState };

let reservationSeq = 0;

/**
 * Reserve the estimate up front. Refuses (never silently queues) when
 * off, unconsented, paused, or when the reserve would cross the cap —
 * crossing the cap pauses the budget until a person resumes it.
 */
export function reserve(state: BudgetState, estimateCents: number): ReserveOutcome {
  const estimate = estimateCents;
  if (!Number.isSafeInteger(estimate) || estimate <= 0) return { state, ok: false, reason: 'Estimate must be a positive whole number of cents.' };
  if (!state.enabled || !state.consent) {
    return { ok: false, reason: 'AI help is off — no consent recorded, nothing reserved.', state };
  }
  if (state.paused) {
    return { ok: false, reason: `Paused (${state.paused}) — a person must resume before new work.`, state };
  }
  if (estimate > remainingCents(state)) {
    const paused: BudgetState = { ...state, paused: 'cap-reached' };
    return {
      ok: false,
      reason: `Estimate ${estimate}c exceeds the ${remainingCents(state)}c left under the cap — paused at the cap, not overspent.`,
      state: paused,
    };
  }
  const reservation: Reservation = Object.freeze({ id: `rsv-${++reservationSeq}-${Math.random().toString(36).slice(2, 8)}`, estimateCents: estimate });
  const next: BudgetState = {
    ...state,
    outstanding: [...state.outstanding, reservation],
    reservedCents: state.reservedCents + estimate,
    paused: estimate === remainingCents(state) ? 'cap-reached' : null,
    requests: state.requests + 1,
  };
  const warning = committedFraction(next) >= 0.8
    ? 'At or past 80% of the session cap.'
    : null;
  return { ok: true, reservation, warning, state: next };
}

/**
 * Settle a reservation at its actual cost. Landing above 3x the
 * estimate pauses for a human decision; the charge is still recorded
 * honestly (never hidden), and no new reserve is accepted until resume.
 */
export function settle(
  state: BudgetState,
  reservation: Reservation,
  actualCents: number,
): { state: BudgetState; pausedForDecision: boolean; reason: string } {
  if (!state.enabled || !state.consent || !state.outstanding.includes(reservation)) return { state, pausedForDecision: false, reason: 'That reservation is not outstanding (no matching active reservation) — nothing settled.' };
  const actual = actualCents;
  if (!Number.isSafeInteger(actual) || actual < 0 || !Number.isSafeInteger(state.spentCents + actual)) return { state, pausedForDecision: false, reason: 'Actual cost must be a non-negative whole number of cents; reservation kept.' };
  const next: BudgetState = {
    ...state,
    outstanding: state.outstanding.filter((r) => r !== reservation),
    reservedCents: state.reservedCents - reservation.estimateCents,
    paused: state.paused === 'overrun-needs-decision' ? state.paused : null,
    spentCents: state.spentCents + actual,
    settledIds: [...(state.settledIds ?? []), reservation.id],
  };
  if (actual > 3 * reservation.estimateCents) {
    return {
      state: { ...next, paused: 'overrun-needs-decision' },
      pausedForDecision: true,
      reason: `Actual ${actual}c is over 3x the ${reservation.estimateCents}c estimate — paused for your continue/cancel.`,
    };
  }
  if (next.paused === 'overrun-needs-decision') return { state: next, pausedForDecision: true, reason: 'Settled; previous overrun still needs your decision.' };
  if (remainingCents(next) <= 0) {
    return { state: { ...next, paused: 'cap-reached' }, pausedForDecision: false, reason: 'Session cap reached — paused.' };
  }
  return { state: next, pausedForDecision: false, reason: `Settled at ${actual}c.` };
}

/** Explicit cancel releases only the matching active reservation, never a charge. */
export function cancelReservation(state: BudgetState, reservation: Reservation): { state: BudgetState; ok: boolean; reason: string } {
  if (!state.enabled || !state.consent || !state.outstanding.includes(reservation)) return { state, ok: false, reason: 'No matching active reservation — nothing cancelled.' };
  const next = { ...state, outstanding: state.outstanding.filter((r) => r !== reservation), reservedCents: state.reservedCents - reservation.estimateCents };
  return { state: { ...next, paused: state.paused === 'overrun-needs-decision' ? state.paused : remainingCents(next) <= 0 ? 'cap-reached' : null }, ok: true, reason: 'Reservation cancelled; no charge recorded.' };
}

/** Explicit human resume. Never resumes a turned-off or exhausted budget. */
export function resume(state: BudgetState): { state: BudgetState; ok: boolean; reason: string } {
  if (!state.enabled || !state.consent) {
    return { state, ok: false, reason: 'Still off — consent is required before resuming.' };
  }
  if (remainingCents(state) <= 0) return { state, ok: false, reason: 'Leave room under the cap before resuming — resume alone does not create budget.' };
  return { state: { ...state, paused: null }, ok: true, reason: 'Resumed by you. The cap itself is unchanged.' };
}

/**
 * Spoiler/place boundary: for 'before-my-place' scope only text up to
 * the reader's place is eligible; text after it is structurally
 * excluded, not merely asked to be ignored. Local-only returns '' for
 * anything that would leave the device.
 */
export function eligibleText(scope: AiScope, text: string, placeOffset: number): string {
  if (scope === 'local-only') return '';
  if (scope === 'whole-document') return text;
  if (scope !== 'before-my-place' || !Number.isFinite(placeOffset)) return '';
  const at = Math.min(text.length, Math.max(0, Math.floor(placeOffset) || 0));
  return text.slice(0, at);
}

export interface HealthSignals {
  providerReachable?: boolean;
  keyPresent?: boolean; // presence only — never the key itself
  modelListed?: boolean;
  jsonOk?: boolean;
  usageReported?: boolean;
  freeSpaceMb?: number;
  requestedDevice?: string;
  reportedDevice?: string;
}

export interface HealthRow {
  check: string;
  status: 'pass' | 'fail' | 'unknown';
  detail: string;
}

/**
 * Connection/health checklist from supplied signals. Unknown stays
 * unknown (never dressed as pass), and an explicit device that does
 * not match the reported device fails loud — no silent fallback.
 */
export function healthCheck(signals: HealthSignals): HealthRow[] {
  const bool = (check: string, value: boolean | undefined, pass: string, fail: string): HealthRow =>
    value === undefined
      ? { check, status: 'unknown', detail: 'Not checked yet.' }
      : { check, status: value ? 'pass' : 'fail', detail: value ? pass : fail };
  const rows: HealthRow[] = [
    bool('Provider reachable', signals.providerReachable, 'Answered a probe.', 'No answer — check the address.'),
    bool('Key present', signals.keyPresent, 'A key is stored (value never shown here).', 'No key stored.'),
    bool('Model listed', signals.modelListed, 'Chosen model appears in the provider list.', 'Chosen model not listed by the provider.'),
    bool('Structured reply', signals.jsonOk, 'Reply parsed as structured data.', 'Reply did not parse — do not trust its fields.'),
    bool('Usage reported', signals.usageReported, 'Provider reports usage, so caps can be checked.', 'No usage reported — cap checks would be estimates only.'),
  ];
  if (signals.freeSpaceMb === undefined || !Number.isFinite(signals.freeSpaceMb)) {
    rows.push({ check: 'Free space', status: 'unknown', detail: 'Not checked yet.' });
  } else {
    rows.push({
      check: 'Free space',
      status: signals.freeSpaceMb >= 512 ? 'pass' : 'fail',
      detail: `${Math.floor(signals.freeSpaceMb)} MB free (512 MB floor for model/cache work).`,
    });
  }
  if (signals.requestedDevice && signals.reportedDevice) {
    const match = signals.requestedDevice === signals.reportedDevice;
    rows.push({
      check: 'Device',
      status: match ? 'pass' : 'fail',
      detail: match
        ? `Running on the requested ${signals.reportedDevice}.`
        : `Requested ${signals.requestedDevice} but reported ${signals.reportedDevice} — refusing silent fallback.`,
    });
  } else {
    rows.push({ check: 'Device', status: 'unknown', detail: 'No explicit device requested/reported.' });
  }
  return rows;
}

export function budgetReceipt(state: BudgetState, health: HealthRow[], dateIso: string): string {
  const lines = [
    `## AI consent / budget / health — ${String(dateIso).replace(/\s+/g, ' ')}`,
    '',
    AI_CONSENT_LIMITS,
    '',
    `- State: ${state.enabled ? 'on' : 'off (default)'}${state.paused ? `, paused: ${state.paused}` : ''}`,
    `- Consent scope: ${state.consent ? AI_SCOPE_LABELS[state.consent.scope] : 'none recorded'}`,
    `- Session cap: ${state.monthlyCapCents}c · spent ${state.spentCents}c · reserved ${state.reservedCents}c · remaining ${remainingCents(state)}c`,
    `- Requests reserved: ${state.requests}`,
    '',
    'Health (supplied signals, unknown stays unknown):',
    ...health.map((r) => `- [${r.status}] ${String(r.check).replace(/\s+/g, ' ')}: ${String(r.detail).replace(/\s+/g, ' ')}`),
    '',
    'Local receipt — no provider is connected, none was called, and nothing was sent.',
  ];
  return lines.join('\n');
}
