/**
 * Open-agent guard — shared, zero dependencies, no I/O.
 *
 * Original implementation of five deterministic controls for computer-use
 * agents, enforced in code outside the model (the pattern NVIDIA's NOCA
 * research describes; no NOCA code is used here):
 *
 *  1. Separation of authority — the agent side holds credential
 *     *references* only. Secret-shaped values are refused at the border.
 *  2. Observation-bound actions — every action names the exact screen
 *     observation (id + version) it was chosen from; a changed screen
 *     refuses the action instead of clicking whatever moved there.
 *  3. Reconciliation instead of replay — a step is logged before
 *     dispatch. If the outcome is uncertain (drop, timeout), the step is
 *     marked uncertain and must be resolved from a fresh observation or
 *     by the user. It is never blindly re-sent.
 *  4. Exact-call approvals — a human approval binds to one canonical
 *     call (tool + arguments + observation), is single-use, expires, and
 *     is invalidated when the observation changes.
 *  5. Evidence-gated completion — a task completes only when every typed
 *     requirement cites eligible recorded evidence and no step outcome
 *     is unresolved. The model saying "done" is not evidence.
 *
 * Also here: honest claim provenance for open-model marketing numbers
 * (a benchmark score is labelled with who measured it, on what harness,
 * and whether the named comparator was even in the table), and a
 * parallel-lane planner that keeps isolated tasks' authority separate.
 *
 * This module performs no clicks, no network calls and no downloads.
 * Hosts supply observations, approvals, evidence and a clock.
 */

// --- Canonical hashing (deterministic, dependency-free) --------------------

/** Stable stringify: object keys sorted at every depth. */
export function canonical(value: unknown): string {
  // Non-finite numbers and undefined must not collide with null in a hash:
  // an approved {x: null} must never spend as {x: NaN}.
  if (value === undefined) return '"__undefined__"';
  if (typeof value === 'number' && !Number.isFinite(value)) return `"__${String(value)}__"`;
  if (typeof value === 'bigint') return `"__bigint:${value}__"`;
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  const keys = Object.keys(value as Record<string, unknown>).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`).join(',')}}`;
}

/** FNV-1a 64-bit over the canonical form, hex. Binding, not secrecy. */
export function callHash(value: unknown): string {
  const text = canonical(value);
  let hash = 0xcbf29ce484222325n;
  for (let i = 0; i < text.length; i++) {
    hash ^= BigInt(text.charCodeAt(i));
    hash = (hash * 0x100000001b3n) & 0xffffffffffffffffn;
  }
  return hash.toString(16).padStart(16, '0');
}

// --- 1. Separation of authority ---------------------------------------------

const SECRET_PATTERNS: RegExp[] = [
  /\bsk-[A-Za-z0-9_-]{16,}\b/,
  /\bghp_[A-Za-z0-9]{20,}\b/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\bBearer\s+[A-Za-z0-9._-]{16,}\b/i,
  /\b(api[_-]?key|password|secret|token)\s*[:=]\s*\S{8,}/i,
];

/** True when a string looks like a credential value, not a reference. */
export function looksLikeSecret(text: string): boolean {
  return SECRET_PATTERNS.some((p) => p.test(text));
}

export interface CredentialRef {
  /** Name the host resolves outside the agent, e.g. "freellmapi-key". */
  ref: string;
  /** What the credential may be used for, in plain words. */
  purpose: string;
}

export type AuthorityResult =
  | { ok: true; refs: CredentialRef[] }
  | { ok: false; reason: string };

/**
 * The agent side may carry references, never values. Any secret-shaped
 * string anywhere in the proposed payload refuses the whole payload.
 */
export function checkAuthority(payload: unknown, refs: CredentialRef[]): AuthorityResult {
  const text = canonical(payload);
  if (looksLikeSecret(text)) {
    return { ok: false, reason: 'Payload contains something that looks like a credential value. Credentials stay outside the agent; pass a reference name instead.' };
  }
  for (const r of refs) {
    if (!/^[a-z0-9][a-z0-9._-]{1,63}$/i.test(r.ref) || looksLikeSecret(r.ref)) {
      return { ok: false, reason: `"${r.ref}" is not a plain credential reference name.` };
    }
    if (!r.purpose.trim()) return { ok: false, reason: `Credential reference "${r.ref}" needs a stated purpose.` };
    if (looksLikeSecret(r.purpose)) return { ok: false, reason: `Purpose for "${r.ref}" contains something that looks like a credential value.` };
  }
  return { ok: true, refs: refs.map((r) => ({ ...r })) };
}

// --- 2. Observation-bound actions -------------------------------------------

export interface Observation {
  id: string;
  /** Monotonic per target; any screen change bumps it. */
  version: number;
  /** Hash of focus + geometry + occlusion summary at capture time. */
  stateHash: string;
  capturedAtMs: number;
}

export interface ProposedCall {
  tool: string;
  args: Record<string, unknown>;
  observationId: string;
  observationVersion: number;
  observationStateHash: string;
}

export type PreflightResult = { ok: true } | { ok: false; reason: string };

/** Refuse an action chosen from a screen that is no longer current. */
export function preflight(call: ProposedCall, current: Observation, nowMs: number, maxAgeMs = 30_000): PreflightResult {
  if (call.observationId !== current.id) {
    return { ok: false, reason: 'Action was chosen from a different observation than the current screen. Re-observe first.' };
  }
  if (call.observationVersion !== current.version || call.observationStateHash !== current.stateHash) {
    return { ok: false, reason: 'The screen changed since this action was chosen (focus, geometry or occlusion). Refusing rather than clicking whatever is there now.' };
  }
  if (!Number.isFinite(nowMs) || !Number.isFinite(current.capturedAtMs) || !(maxAgeMs > 0)) {
    return { ok: false, reason: 'Observation timing is not usable. Re-observe before acting.' };
  }
  if (current.capturedAtMs - nowMs > 5_000) {
    return { ok: false, reason: 'Observation is dated in the future. Re-observe before acting.' };
  }
  if (nowMs - current.capturedAtMs > maxAgeMs) {
    return { ok: false, reason: 'Observation is stale. Re-observe before acting.' };
  }
  return { ok: true };
}

// --- 4. Exact-call approvals --------------------------------------------------

export interface Approval {
  id: string;
  /** Hash of the exact call: tool + args + observation binding. */
  boundHash: string;
  observationVersion: number;
  issuedAtMs: number;
  expiresAtMs: number;
  used: boolean;
}

export function approveCall(call: ProposedCall, nowMs: number, ttlMs = 120_000): Approval {
  if (!(ttlMs > 0)) throw new Error('Approval ttl must be positive');
  return {
    id: `approval-${callHash({ call, nowMs }).slice(0, 12)}`,
    boundHash: callHash(call),
    observationVersion: call.observationVersion,
    issuedAtMs: nowMs,
    expiresAtMs: nowMs + ttlMs,
    used: false,
  };
}

export type ApprovalResult = { ok: true; approval: Approval } | { ok: false; reason: string };

/**
 * Spend an approval on exactly the call it was issued for. Any change to
 * tool, arguments or observation, expiry, or a second use refuses.
 * Returns a new approval object marked used; the input is not mutated.
 */
export function spendApproval(
  approval: Approval, call: ProposedCall, nowMs: number, current?: Observation,
): ApprovalResult {
  if (current && (call.observationId !== current.id
    || call.observationVersion !== current.version
    || call.observationStateHash !== current.stateHash)) {
    return { ok: false, reason: 'Screen changed since approval; the approval is invalidated.' };
  }
  if (approval.used) return { ok: false, reason: 'Approval already used. Approvals are single-use; ask again for the next action.' };
  if (nowMs > approval.expiresAtMs) return { ok: false, reason: 'Approval expired. Ask again so the approval matches the current screen.' };
  if (call.observationVersion !== approval.observationVersion) {
    return { ok: false, reason: 'Screen changed since approval; the approval is invalidated.' };
  }
  if (callHash(call) !== approval.boundHash) {
    return { ok: false, reason: 'This is not the exact call that was approved (tool, arguments or observation differ).' };
  }
  return { ok: true, approval: { ...approval, used: true } };
}

/**
 * Single-use registry. spendApproval alone returns a marked copy, so a
 * caller holding the original object could present it twice; the book is
 * the authority hosts must use: an approval id spends exactly once here.
 */
export class ApprovalBook {
  private issued = new Map<string, Approval>();
  private spentIds = new Set<string>();

  issue(call: ProposedCall, nowMs: number, ttlMs = 120_000): Approval {
    const approval = approveCall(call, nowMs, ttlMs);
    this.issued.set(approval.id, approval);
    return approval;
  }

  spend(approval: Approval, call: ProposedCall, nowMs: number, current?: Observation): ApprovalResult {
    if (!this.issued.has(approval.id)) {
      return { ok: false, reason: 'Approval was not issued by this book. Ask again.' };
    }
    if (this.spentIds.has(approval.id)) {
      return { ok: false, reason: 'Approval already used. Approvals are single-use; ask again for the next action.' };
    }
    const result = spendApproval(this.issued.get(approval.id)!, call, nowMs, current);
    if (result.ok) this.spentIds.add(approval.id);
    return result;
  }
}

// --- 3. Reconciliation instead of replay -------------------------------------

export type StepStatus = 'logged' | 'dispatched' | 'confirmed' | 'failed' | 'uncertain' | 'reconciled-done' | 'reconciled-not-done';

export interface Step {
  id: string;
  call: ProposedCall;
  status: StepStatus;
  loggedAtMs: number;
  note?: string;
}

/**
 * Step ledger. A step is logged before dispatch; an uncertain outcome
 * can only be resolved by reconciliation against a fresh observation
 * (or the user's word), never by dispatching the same step again.
 */
export class StepLedger {
  private steps: Step[] = [];
  private counter = 0;

  list(): Step[] { return this.steps.map((s) => ({ ...s, call: { ...s.call, args: { ...s.call.args } } })); }
  unresolved(): Step[] {
    return this.list().filter((s) =>
      s.status === 'uncertain' || s.status === 'dispatched' || s.status === 'logged');
  }

  /** Log before dispatch. Duplicate in-flight identical calls refuse. */
  log(call: ProposedCall, nowMs: number): { ok: true; step: Step } | { ok: false; reason: string } {
    const hash = callHash(call);
    const clash = this.steps.find((s) =>
      callHash(s.call) === hash && s.status !== 'failed' && s.status !== 'reconciled-not-done');
    if (clash) {
      return { ok: false, reason: `Identical step ${clash.id} is already ${clash.status}. Resolve it, or re-observe and propose from the new screen, instead of sending the same action twice.` };
    }
    const step: Step = { id: `step-${++this.counter}`, call, status: 'logged', loggedAtMs: nowMs };
    this.steps.push(step);
    return { ok: true, step: { ...step } };
  }

  private transition(id: string, from: StepStatus[], to: StepStatus, note?: string): { ok: true; step: Step } | { ok: false; reason: string } {
    const step = this.steps.find((s) => s.id === id);
    if (!step) return { ok: false, reason: `Unknown step ${id}.` };
    if (!from.includes(step.status)) {
      return { ok: false, reason: `Step ${id} is ${step.status}; it cannot become ${to} from there.` };
    }
    step.status = to;
    if (note) step.note = note;
    return { ok: true, step: { ...step } };
  }

  dispatch(id: string) { return this.transition(id, ['logged'], 'dispatched'); }
  confirm(id: string, note?: string) { return this.transition(id, ['dispatched'], 'confirmed', note); }
  fail(id: string, note?: string) { return this.transition(id, ['logged', 'dispatched'], 'failed', note); }
  /** Connection dropped / timed out: outcome unknown, do not replay. */
  markUncertain(id: string, note?: string) { return this.transition(id, ['dispatched'], 'uncertain', note); }
  /** Resolve an uncertain step from a fresh observation or the user. */
  reconcile(id: string, happened: boolean, basis: string) {
    if (!basis.trim()) return { ok: false as const, reason: 'Reconciliation needs a basis: what fresh observation or user word shows the outcome.' };
    return this.transition(id, ['uncertain'], happened ? 'reconciled-done' : 'reconciled-not-done', basis);
  }
}

// --- 5. Evidence-gated completion ---------------------------------------------

export interface Requirement {
  id: string;
  label: string;
  /** Evidence kinds that count, e.g. ['observation', 'file', 'test']. */
  eligibleKinds: string[];
}

export interface Evidence {
  id: string;
  requirementId: string;
  kind: string;
  /** Where it was recorded, e.g. an observation id or file path. */
  ref: string;
}

export type CompletionResult =
  | { ok: true; summary: string }
  | { ok: false; reason: string; missing: string[] };

/**
 * Complete only when every requirement cites eligible evidence and the
 * ledger has no unresolved step. A model's own claim is kind "claim",
 * which is eligible only if a requirement explicitly lists it (none
 * should for side-effecting work).
 */
export function assessCompletion(
  requirements: Requirement[], evidence: Evidence[], ledger: StepLedger,
): CompletionResult {
  const missing: string[] = [];
  for (const req of requirements) {
    const cited = evidence.some((e) =>
      e.requirementId === req.id && e.kind !== 'claim'
      && req.eligibleKinds.includes(e.kind) && e.ref.trim().length > 0);
    if (!cited) missing.push(req.label);
  }
  const unresolved = ledger.unresolved();
  if (unresolved.length) {
    return {
      ok: false, missing,
      reason: `${unresolved.length} step(s) still unresolved (${unresolved.map((s) => s.id).join(', ')}). Reconcile them before claiming completion.`,
    };
  }
  if (missing.length) {
    return { ok: false, missing, reason: `No eligible evidence yet for: ${missing.join('; ')}.` };
  }
  if (!requirements.length) {
    return { ok: false, missing, reason: 'No requirements were stated, so there is nothing to verify completion against.' };
  }
  return { ok: true, summary: `All ${requirements.length} requirement(s) cite eligible evidence and no step is unresolved.` };
}

// --- Claim provenance for open-model numbers ----------------------------------

export interface BenchmarkClaim {
  model: string;
  benchmark: string;
  score: number;
  /** Who ran the measurement. */
  measuredBy: 'vendor' | 'independent' | 'social-post';
  /** Harness the score was produced under, when stated. */
  harness?: string;
  /** Comparator named in the marketing claim, when any. */
  comparator?: string;
  comparatorScore?: number;
  /** Was the comparator actually in the source table? */
  comparatorInSourceTable: boolean;
}

export interface ClaimVerdict {
  label: 'vendor-reported' | 'independently-measured' | 'unverified';
  plain: string;
}

/**
 * Label a benchmark claim honestly. A vendor score with the named
 * comparator absent from the vendor's own table cannot support a
 * "beats X" claim; it is unverified, however good the number looks.
 */
export function claimVerdict(claim: BenchmarkClaim): ClaimVerdict {
  const base = `${claim.model} scored ${claim.score} on ${claim.benchmark}` +
    (claim.harness ? ` under ${claim.harness}` : ' (harness not stated)') + '.';
  if (claim.comparator && claim.comparatorScore !== undefined
    && claim.comparatorScore >= claim.score) {
    return {
      label: 'unverified',
      plain: `${base} That does not beat ${claim.comparator} (${claim.comparatorScore}); the "beats" claim is false on its own numbers.`,
    };
  }
  if (claim.comparator && !claim.comparatorInSourceTable) {
    return {
      label: 'unverified',
      plain: `${base} The "beats ${claim.comparator}" part is unverified: ${claim.comparator} is not in the source table, so the comparison comes from somewhere else, under a different harness, and was not run side by side. Scores from different harnesses are not a head-to-head result.`,
    };
  }
  if (claim.measuredBy === 'independent') {
    return { label: 'independently-measured', plain: `${base} Measured independently of the vendor.` };
  }
  if (claim.measuredBy === 'social-post') {
    return { label: 'unverified', plain: `${base} Source is a social post, not a measurement report.` };
  }
  return {
    label: 'vendor-reported',
    plain: `${base} Vendor-reported; not yet independently reproduced. Scores move under a different harness.`,
  };
}

// --- Parallel isolated lanes ----------------------------------------------------

export interface LanePlan {
  lane: number;
  task: string;
  /** Each lane gets its own sandbox/target names; nothing is shared. */
  sandbox: string;
  target: string;
  credentialRefs: string[];
}

export type LaneResult = { ok: true; lanes: LanePlan[] } | { ok: false; reason: string };

export const MAX_PARALLEL_LANES = 8;

/**
 * Plan parallel isolated tasks (the eight-VM demo pattern): one sandbox
 * and one target per lane, credential references scoped per lane, and a
 * hard cap so parallelism cannot quietly become a fleet.
 */
export function planLanes(tasks: { task: string; credentialRefs?: string[] }[]): LaneResult {
  if (!tasks.length) return { ok: false, reason: 'No tasks to plan.' };
  if (tasks.length > MAX_PARALLEL_LANES) {
    return { ok: false, reason: `At most ${MAX_PARALLEL_LANES} isolated lanes at once; ${tasks.length} were asked for. Queue the rest.` };
  }
  const lanes: LanePlan[] = [];
  for (let i = 0; i < tasks.length; i++) {
    const t = tasks[i];
    if (!t.task.trim()) return { ok: false, reason: `Lane ${i + 1} has no task description.` };
    const refs = t.credentialRefs ?? [];
    const authority = checkAuthority({ task: t.task }, refs.map((ref) => ({ ref, purpose: t.task })));
    if (!authority.ok) return { ok: false, reason: `Lane ${i + 1}: ${authority.reason}` };
    lanes.push({
      lane: i + 1, task: t.task,
      sandbox: `sandbox-${i + 1}`, target: `target-${i + 1}`,
      credentialRefs: [...refs],
    });
  }
  return { ok: true, lanes };
}
