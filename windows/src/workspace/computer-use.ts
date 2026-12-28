// Computer-use executor (user-granted access): click, type, key, scroll
// and navigate in real apps the user has granted, one typed action at a
// time, every action receipted. Typed deterministic commands stay
// primary; this is the hands lane for apps with no typed route.
//
// Safety shape (designed in, not bolted on):
// - Per-app grant list: no grant, no action. Grants persist in this
//   install. The native side keeps its own grant record bound to the
//   granted app's foreground identity and re-checks it before acting;
//   nothing the caller passes can substitute for that record.
// - Risk is derived from action + target, never from the label alone:
//   send / permanent delete / purchase / file ops pause for per-action
//   approval, key chords and typed text are classified too, and a
//   click whose label matches no known-safe pattern pauses by default
//   (an explicit per-session auto-approve toggle, default off, is the
//   only way past that). Approval never carries to the next action.
// - The user's own input always wins: real input pauses the executor,
//   and only an explicit resume (never act/Undo) clears a user pause.
// - Stop three ways: Stop button, Esc twice, or typing "stop".
// - Undo sends Ctrl+Z where the granted app allows it.
// - Speed mode for repetitive loops is rate-capped and stoppable, and
//   its receipt reports measured actions/sec and latency.

export type CuActionKind = 'click' | 'double-click' | 'drag' | 'move' | 'type' | 'key' | 'scroll' | 'navigate' | 'script' | 'run';
export type CuRisk = 'normal' | 'file' | 'send' | 'permanent-delete' | 'purchase';

export interface CuAction {
  kind: CuActionKind;
  /** App this action targets; must be on the grant list. */
  app: string;
  /** Human label of the target, e.g. "Send button". Used for risk + receipt. */
  label: string;
  x?: number; y?: number;
  /** drag destination */
  toX?: number; toY?: number;
  button?: 'left' | 'right' | 'middle';
  text?: string;
  /** e.g. ['ctrl','z'], ['ArrowLeft'], ['Enter'] */
  keys?: string[];
  dx?: number; dy?: number;
  /** navigate: window title (Windows) or package name (Android). */
  target?: string;
  /** Caller-declared risk; heuristics can only raise it, never lower. */
  risk?: CuRisk;
}

export interface AppGrant {
  app: string;
  granted: boolean;
  /** Executor-local grant generation: bumped on every grant, revoke
   *  and rename, so an action captured under an older grant can never
   *  dispatch under a newer one. Not persisted (native side is the
   *  durable fence and keeps its own generation). */
  generation?: number;
  /** Whether Ctrl+Z undo is meaningful in this app (default true). */
  undo?: boolean;
}

export type ReceiptStatus = 'done' | 'paused-review' | 'refused' | 'stopped' | 'failed';

export interface CuReceipt {
  seq: number;
  at: string;
  app: string;
  kind: CuActionKind;
  label: string;
  risk: CuRisk;
  status: ReceiptStatus;
  ms: number;
  detail: string;
}

export interface CuBackend {
  name: string;
  perform(action: CuAction, opts?: {
    /** Exact payload key (actionPayloadKey) the human approved. A
     *  bare boolean is never accepted as approval. */
    approvedFor?: string;
    grantGeneration?: number;
  }): Promise<string>; // resolves with detail, throws on failure
}

/** Canonical exact-payload key: every field that can change what the
 *  action does. Approval is bound to this string, so approving one
 *  click/type/key can never authorise a different package, kind,
 *  coordinate, text or key chord. Native sides hash the same fields
 *  (SHA-256 on Android, canonical key on Windows) before dispatch. */
export function actionPayloadKey(a: CuAction): string {
  return JSON.stringify([a.app, a.kind, a.label, a.x ?? null, a.y ?? null,
    a.toX ?? null, a.toY ?? null, a.button ?? 'left', a.text ?? null,
    a.keys ?? [], a.dx ?? 0, a.dy ?? 0, a.target ?? null, a.risk ?? null]);
}

const RISK_ORDER: CuRisk[] = ['normal', 'file', 'send', 'permanent-delete', 'purchase'];

// Classifier lists. Mirrored in Rust (computer_use.rs) and Java
// (DeskAccessibilityService); windows/tests/computer-use-vectors.json is
// the shared test-vector set TS and Rust both run.
const PURCHASE_WORDS = ['buy', 'purchase', 'pay', 'checkout'];
const PURCHASE_PHRASES = ['place order', 'confirm order', 'confirm payment', 'complete purchase', 'pay now'];
const DELETE_WORDS = ['delete', 'erase', 'wipe', 'remove', 'discard'];
const DELETE_PHRASES = ['delete permanently', 'permanent delete', 'empty trash', 'empty recycle'];
const SEND_WORDS = ['send', 'submit', 'post', 'publish', 'deliver', 'forward', 'reply',
  'confirm', 'ok', 'yes', 'continue', 'proceed', 'accept', 'agree', 'allow'];
const SEND_PHRASES = ['reply all'];
const FILE_WORDS = ['upload', 'attach', 'download', 'export', 'share', 'rename', 'overwrite'];
const FILE_PHRASES = ['save as', 'move file'];
// A click/drag label matching one of these is known-safe; anything else
// pauses for review unless the session auto-approve toggle is on. This
// is what makes an unlabelled "OK" on a risky dialog safe by default:
// the label alone never proves a click harmless.
const SAFE_CLICK_WORDS = ['save', 'cancel', 'close', 'back', 'open', 'select', 'edit',
  'view', 'search', 'find', 'refresh', 'reload', 'zoom', 'play', 'pause', 'stop',
  'scroll', 'focus', 'field', 'menu', 'tab', 'expand', 'collapse'];

function words(label: string): string[] {
  return label.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
}
function hasWord(label: string, list: string[]): boolean {
  const ws = words(label);
  return list.some((w) => ws.includes(w));
}
function hasPhrase(label: string, list: string[]): boolean {
  const l = label.toLowerCase();
  return list.some((p) => l.includes(p));
}

/** Password-like typed text: one token, mixed classes, no spaces. */
export function looksLikePassword(text: string): boolean {
  if (text.length < 8 || /\s/.test(text)) return false;
  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/]
    .filter((re) => re.test(text)).length;
  return classes >= 3;
}

/** Typed text that is a shell/script command, whatever the label
 *  says: a leading interpreter/destructive command, shell chaining or
 *  substitution, or a script/executable filename. Mirrored in Rust
 *  and Java; shared vectors cover it. */
const SCRIPT_COMMANDS = ['powershell', 'pwsh', 'cmd', 'bash', 'sh', 'zsh',
  'python', 'python3', 'node', 'deno', 'rm', 'del', 'erase', 'curl', 'wget',
  'iex', 'invoke-expression', 'start-process', 'chmod', 'sudo', 'reg',
  'netsh', 'msiexec', 'rundll32'];
export function looksLikeScriptCommand(text: string): boolean {
  const t = text.trim().toLowerCase();
  if (!t) return false;
  const first = t.split(/[^a-z0-9_-]+/).filter(Boolean)[0] ?? '';
  if (SCRIPT_COMMANDS.includes(first)) return true;
  if (t.includes('&&') || t.includes('||') || t.includes('$(')) return true;
  return /\.(ps1|bat|cmd|sh|exe|msi)\b/.test(t);
}

export function classifyRisk(action: CuAction): CuRisk {
  let risk: CuRisk = action.risk ?? 'normal';
  // Script/run actions are risky by kind, never by label: a benign
  // label ("Save", "Open") cannot make executing code look safe.
  if (action.kind === 'script' || action.kind === 'run') {
    return RISK_ORDER.indexOf(risk) > RISK_ORDER.indexOf('send') ? risk : 'send';
  }
  const raise = (r: CuRisk) => {
    if (RISK_ORDER.indexOf(r) > RISK_ORDER.indexOf(risk)) risk = r;
  };
  const label = action.label;
  if (hasWord(label, PURCHASE_WORDS) || hasPhrase(label, PURCHASE_PHRASES)) raise('purchase');
  else if (hasWord(label, DELETE_WORDS) || hasPhrase(label, DELETE_PHRASES)) raise('permanent-delete');
  else if (hasWord(label, SEND_WORDS) || hasPhrase(label, SEND_PHRASES)) raise('send');
  else if (hasWord(label, FILE_WORDS) || hasPhrase(label, FILE_PHRASES)) raise('file');

  if (action.kind === 'key') {
    const keys = (action.keys ?? []).map((k) => k.toLowerCase());
    const has = (...ks: string[]) => ks.some((k) => keys.includes(k));
    if (has('delete', 'del')) raise('permanent-delete');
    else if (has('enter', 'return')) raise('send'); // Enter submits in most apps
    else if (has('alt') && has('f4')) raise('send'); // closes the window/app
    else if (has('ctrl', 'control') && has('q', 'w')) raise('send'); // quit / close tab
    else if (has('ctrl', 'control') && has('v')) raise('file'); // paste: unknown content lands
    else if (has('win', 'meta', 'super') && has('r')) raise('send'); // Run dialog
    else if (has('ctrl', 'control') && has('alt') && has('t')) raise('send'); // terminal
  }
  if (action.kind === 'type') {
    const text = action.text ?? '';
    // A newline can submit a form/chat; password fields and
    // password-like text never type unreviewed.
    if (/[\r\n]/.test(text)) raise('send');
    if (looksLikeScriptCommand(text)) raise('send'); // script by content, not label
    if (hasWord(label, ['password', 'passcode', 'pin', 'otp'])) raise('send');
    if (looksLikePassword(text)) raise('send');
  }
  return risk;
}

/**
 * Why this action must pause for per-action review, or null to run.
 * Risky actions always pause; unknown-label clicks/drags pause unless
 * the explicit session auto-approve toggle is on.
 */
export function reviewReason(action: CuAction, autoApproveUnknown = false): string | null {
  const risk = classifyRisk(action);
  if (risk !== 'normal') return `${risk} needs your review first`;
  if ((action.kind === 'click' || action.kind === 'double-click' || action.kind === 'drag')
      && !autoApproveUnknown && !hasWord(action.label, SAFE_CLICK_WORDS)) {
    return 'unrecognised click target needs your review first ' +
      '(or turn on auto-approve for unknown clicks this session)';
  }
  return null;
}

export function validateAction(a: CuAction): string | null {
  if (!a.app.trim()) return 'no app named';
  if (!a.label.trim()) return 'no target label';
  // Virtual-desktop coordinates can be negative (monitor left of the
  // primary); the native side checks the real virtual screen bounds.
  const coord = (v: number | undefined) => Number.isFinite(v) && Math.abs(v ?? 0) <= 20000;
  if (a.kind === 'drag' && ![a.x, a.y, a.toX, a.toY].every(coord)) {
    return 'drag needs finite in-range from/to coordinates';
  }
  if ((a.kind === 'click' || a.kind === 'double-click' || a.kind === 'move')
      && (!coord(a.x) || !coord(a.y))) {
    return 'click coordinates out of range';
  }
  if (a.kind === 'type' && (!a.text || a.text.length > 4000)) return 'type needs 1..4000 chars';
  if (a.kind === 'key' && (!a.keys?.length || a.keys.length > 4)) return 'key needs 1..4 keys';
  if (a.kind === 'scroll') {
    const ok = (v: number | undefined) =>
      v === undefined || (Number.isInteger(v) && Math.abs(v) <= 12000);
    if (!ok(a.dx) || !ok(a.dy) || !(a.dx || a.dy)) {
      return 'scroll needs an integer delta within ±12000';
    }
  }
  if (a.kind === 'navigate' && !a.target?.trim()) return 'navigate needs a target';
  if ((a.kind === 'script' || a.kind === 'run')
      && !a.text?.trim() && !a.target?.trim()) {
    return 'script/run needs the command text or target named';
  }
  return null;
}

/** Grants persist in this install (panel stores this JSON locally). */
export function serializeGrants(grants: AppGrant[]): string {
  return JSON.stringify(grants.filter((g) => g.app.trim())
    .map((g) => ({ app: g.app, granted: g.granted === true, undo: g.undo !== false })));
}
export function parseGrants(json: string | null): AppGrant[] {
  if (!json) return [];
  try {
    const raw: unknown = JSON.parse(json);
    if (!Array.isArray(raw)) return [];
    return raw.filter((g): g is AppGrant =>
      typeof g === 'object' && g !== null
      && typeof (g as AppGrant).app === 'string' && (g as AppGrant).app.trim() !== '')
      .slice(0, 50)
      .map((g) => ({ app: g.app.slice(0, 80), granted: g.granted === true, undo: g.undo !== false }));
  } catch { return []; }
}

export interface ExecutorOptions {
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

export class ComputerUseExecutor {
  private grants = new Map<string, AppGrant>();
  private grantSeq = 0;
  private seq = 0;
  readonly receipts: CuReceipt[] = [];
  paused = false;
  stopped = false;
  pauseReason = '';
  /** True when the pause came from the user's own input. Only an
   *  explicit resumeFromUserPause() clears it — act/Undo never do. */
  userPaused = false;
  /** Explicit per-session toggle, default off. */
  autoApproveUnknown = false;
  private lastEscAt = -Infinity;
  private lastDone: CuAction | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private queueBusy = false;
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(private backend: CuBackend, opts: ExecutorOptions = {}) {
    this.now = opts.now ?? (() => performance.now());
    this.sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  }

  setGrant(grant: AppGrant): void {
    // Every authority change mints a fresh generation: revoke then
    // re-grant is a different grant, and work captured under the old
    // generation is denied at dispatch, not carried over.
    this.grants.set(grant.app, { ...grant, generation: ++this.grantSeq });
  }
  grantList(): AppGrant[] { return [...this.grants.values()]; }
  isGranted(app: string): boolean { return this.grants.get(app)?.granted === true; }
  /** Renaming the app in the panel moves its grant; no orphan grant. */
  renameGrant(oldApp: string, newApp: string): void {
    const g = this.grants.get(oldApp);
    if (!g || oldApp === newApp) return;
    this.grants.delete(oldApp);
    this.grants.set(newApp, { ...g, app: newApp, generation: ++this.grantSeq });
  }

  /** Real user input always wins: pause until explicitly resumed. */
  userInput(): void {
    if (!this.stopped) {
      this.paused = true; this.userPaused = true;
      this.pauseReason = 'your input — you have control';
    }
  }
  /** Clears a manual pause only; a user-input pause needs the explicit
   *  resume below, so directing the next action can never override it. */
  resume(): void {
    if (!this.userPaused) { this.paused = false; this.pauseReason = ''; }
  }
  resumeFromUserPause(): void {
    this.userPaused = false; this.paused = false; this.pauseReason = '';
  }
  stop(reason = 'stopped'): void {
    this.stopped = true; this.pauseReason = reason;
    for (const [app, g] of this.grants) {
      this.grants.set(app, { ...g, generation: ++this.grantSeq });
    }
  }
  reset(): void {
    this.stopped = false; this.paused = false; this.userPaused = false; this.pauseReason = '';
  }

  /** Esc twice within 800 ms stops. Returns true when it stopped. */
  handleEscape(atMs?: number): boolean {
    const t = atMs ?? this.now();
    if (t - this.lastEscAt <= 800) { this.stop('Esc twice'); this.lastEscAt = -Infinity; return true; }
    this.lastEscAt = t;
    return false;
  }

  /** Text stop hook: "stop", "stop that", "cancel that" etc. */
  handleStopText(text: string): boolean {
    if (/^\s*(stop|cancel|halt|enough)\b/i.test(text)) { this.stop('text stop'); return true; }
    return false;
  }

  private record(action: CuAction, risk: CuRisk, status: ReceiptStatus, ms: number, detail: string): CuReceipt {
    const r: CuReceipt = {
      seq: ++this.seq, at: new Date().toISOString(), app: action.app,
      kind: action.kind, label: action.label, risk, status,
      ms: Math.round(ms * 10) / 10, detail,
    };
    this.receipts.push(r);
    return r;
  }

  /**
   * Run one action, serialised: performs never overlap, so a second
   * call waits for the first instead of racing it. Risky/unknown
   * actions pause for review unless `approved` is true for this exact
   * action (per-action, never sticky).
   */
  perform(action: CuAction, opts: { approvedFor?: string } = {}): Promise<CuReceipt> {
    // Snapshot at call time: mutating the caller's object afterwards
    // cannot change the payload that approval was bound to.
    const snapshot: CuAction = { ...action, keys: action.keys ? [...action.keys] : undefined };
    // Grant generation captured with the approval: a revoke (even
    // followed by a re-grant) while queued voids this call.
    const capturedGeneration = this.grants.get(action.app)?.generation;
    // Idle queue: dispatch now (synchronously up to the backend await)
    // so this action is genuinely in flight, not merely queued, if a
    // revoke lands in the same tick. Busy queue: wait our turn.
    const run = this.queueBusy
      ? this.queue.then(() => this.performNow(snapshot, opts, capturedGeneration))
      : this.performNow(snapshot, opts, capturedGeneration);
    this.queueBusy = true;
    const tail = run.catch(() => {});
    this.queue = tail;
    void tail.then(() => { if (this.queue === tail) this.queueBusy = false; });
    return run;
  }

  private async performNow(action: CuAction, opts: { approvedFor?: string }, capturedGeneration?: number): Promise<CuReceipt> {
    const risk = classifyRisk(action);
    const invalid = validateAction(action);
    if (invalid) return this.record(action, risk, 'refused', 0, invalid);
    if (this.stopped) return this.record(action, risk, 'stopped', 0, this.pauseReason || 'stopped');
    if (this.paused) return this.record(action, risk, 'stopped', 0, `paused: ${this.pauseReason}`);
    const grant = this.grants.get(action.app);
    if (!grant?.granted) {
      return this.record(action, risk, 'refused', 0, `"${action.app}" is not on your grant list — nothing happened`);
    }
    const generation = grant.generation;
    if (generation !== capturedGeneration) {
      return this.record(action, risk, 'refused', 0,
        'grant changed since this action was approved — nothing happened');
    }
    const review = reviewReason(action, this.autoApproveUnknown);
    // Approval must name this exact payload; anything else (missing,
    // stale, or for a different action) is uncertain and denied.
    if (review && opts.approvedFor !== actionPayloadKey(action)) {
      return this.record(action, risk, 'paused-review', 0, `${review} — paused, nothing happened`);
    }
    // Re-check at dispatch: a revoke/re-grant/stop that landed while
    // this action waited in the queue voids the captured grant.
    const current = this.grants.get(action.app);
    if (this.stopped || this.paused || !current?.granted
        || current.generation !== generation) {
      return this.record(action, risk, 'stopped', 0,
        'grant changed before dispatch — nothing happened');
    }
    const t0 = this.now();
    try {
      const detail = await this.backend.perform(action, {
        approvedFor: review ? opts.approvedFor : undefined,
        grantGeneration: generation,
      });
      this.lastDone = action;
      return this.record(action, risk, 'done', this.now() - t0, detail);
    } catch (e) {
      return this.record(action, risk, 'failed', this.now() - t0,
        e instanceof Error ? e.message : String(e));
    }
  }

  /** Run a plan in order; stops at the first non-done receipt. */
  async runPlan(actions: CuAction[], approvals: Set<number> = new Set()): Promise<CuReceipt[]> {
    const out: CuReceipt[] = [];
    for (let i = 0; i < actions.length; i++) {
      const r = await this.perform(actions[i],
        approvals.has(i) ? { approvedFor: actionPayloadKey(actions[i]) } : {});
      out.push(r);
      if (r.status !== 'done') break;
    }
    return out;
  }

  /** Ctrl+Z in the last acted app, where that app allows undo. Never
   *  clears a user pause: perform() refuses while paused. */
  async undo(): Promise<CuReceipt> {
    const app = this.lastDone?.app ?? '';
    const probe: CuAction = { kind: 'key', app, label: 'Undo (Ctrl+Z)', keys: ['ctrl', 'z'] };
    if (!app) return this.record(probe, 'normal', 'refused', 0, 'nothing to undo yet');
    if (this.grants.get(app)?.undo === false) {
      return this.record(probe, 'normal', 'refused', 0, `"${app}" does not allow undo here`);
    }
    return this.perform(probe);
  }

  /**
   * Speed mode: repeat `next()` actions under a hard rate cap. Measured,
   * not claimed: the receipt carries real actions/sec + latency stats.
   * Stops on stop/pause/user input, a non-done receipt, or maxActions.
   */
  async runLoop(
    next: (i: number) => CuAction | null,
    opts: { maxPerSec?: number; maxActions?: number } = {},
  ): Promise<SpeedReceipt> {
    const cap = Math.min(Math.max(opts.maxPerSec ?? 10, 1), 30); // hard ceiling 30/s
    const max = Math.min(opts.maxActions ?? 200, 1000);
    const minGapMs = 1000 / cap;
    const latencies: number[] = [];
    const t0 = this.now();
    let lastStart = t0; // first action also paced: measured rate never exceeds cap
    let stopReason = 'finished';
    for (let i = 0; i < max; i++) {
      if (this.stopped || this.paused) { stopReason = this.pauseReason || 'stopped'; break; }
      const action = next(i);
      if (!action) break;
      const wait = lastStart + minGapMs - this.now();
      if (wait > 0) await this.sleep(wait);
      if (this.stopped || this.paused) { stopReason = this.pauseReason || 'stopped'; break; }
      lastStart = this.now();
      const r = await this.perform(action);
      // Only completed actions count toward the speed receipt; a
      // failed/paused/refused action is the stop reason, not a success.
      if (r.status !== 'done') { stopReason = `${r.status}: ${r.detail}`; break; }
      latencies.push(r.ms);
      if (i === max - 1) stopReason = `hit maxActions ${max}`;
    }
    const elapsedMs = Math.max(this.now() - t0, 0.001);
    const sorted = [...latencies].sort((a, b) => a - b);
    const p95 = sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] : 0;
    return {
      actions: latencies.length,
      elapsedMs: Math.round(elapsedMs),
      actionsPerSec: Math.round((latencies.length / (elapsedMs / 1000)) * 10) / 10,
      avgLatencyMs: latencies.length
        ? Math.round((latencies.reduce((s, v) => s + v, 0) / latencies.length) * 10) / 10 : 0,
      p95LatencyMs: Math.round(p95 * 10) / 10,
      rateCapPerSec: cap,
      stopReason,
    };
  }
}

export interface SpeedReceipt {
  actions: number;
  elapsedMs: number;
  actionsPerSec: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  rateCapPerSec: number;
  stopReason: string;
}

export function receiptLine(r: CuReceipt): string {
  return `#${r.seq} [${r.status}] ${r.kind} "${r.label}" in ${r.app} (${r.ms} ms) — ${r.detail}`;
}

export function speedLine(s: SpeedReceipt): string {
  return `${s.actions} actions in ${s.elapsedMs} ms = ${s.actionsPerSec}/s ` +
    `(cap ${s.rateCapPerSec}/s, avg ${s.avgLatencyMs} ms, p95 ${s.p95LatencyMs} ms; ${s.stopReason})`;
}
