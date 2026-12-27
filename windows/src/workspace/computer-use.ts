// Computer-use executor (user-granted access, Dec 26 order): click, type,
// key, scroll and navigate in real apps the user has granted, one typed
// action at a time, every action receipted. Typed deterministic commands
// stay primary; this is the hands lane for apps with no typed route.
//
// Safety shape (designed in, not bolted on):
// - Per-app grant list: no grant, no action. Grants live in this install.
// - Send / permanent delete / purchase pause for review and run only with
//   an explicit per-action approval; approval never carries to the next.
// - The user's own input always wins: real input pauses the executor.
// - Stop three ways: Stop button, Esc twice, or saying/typing "stop".
// - Undo sends Ctrl+Z where the granted app allows it.
// - Speed mode for repetitive loops is rate-capped and stoppable, and its
//   receipt reports measured actions/sec and latency — never a claimed
//   multiplier.

export type CuActionKind = 'click' | 'double-click' | 'drag' | 'move' | 'type' | 'key' | 'scroll' | 'navigate';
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
  /** navigate: window title (Windows) or package/activity hint (Android). */
  target?: string;
  /** Caller-declared risk; label heuristics can only raise it, never lower. */
  risk?: CuRisk;
}

export interface AppGrant {
  app: string;
  granted: boolean;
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
  perform(action: CuAction, opts?: { approved?: boolean }): Promise<string>; // resolves with detail, throws on failure
}

const RISK_ORDER: CuRisk[] = ['normal', 'file', 'send', 'permanent-delete', 'purchase'];

export function classifyRisk(action: CuAction): CuRisk {
  let risk: CuRisk = action.risk ?? 'normal';
  const label = action.label.toLowerCase();
  const raise = (r: CuRisk) => {
    if (RISK_ORDER.indexOf(r) > RISK_ORDER.indexOf(risk)) risk = r;
  };
  // File ops that leave the install or overwrite pause for review too;
  // plain Save/Open stay normal.
  if (/\b(upload|attach|download|export|share|rename|move file|save as|overwrite)\b/.test(label)) raise('file');
  if (/\b(send|submit|post|publish|reply all)\b/.test(label)) raise('send');
  if (/\b(delete permanently|permanent delete|erase|wipe|empty trash|empty recycle)\b/.test(label)) {
    raise('permanent-delete');
  }
  if (/\b(buy|purchase|pay|checkout|place order|confirm payment)\b/.test(label)) raise('purchase');
  return risk;
}

export function validateAction(a: CuAction): string | null {
  if (!a.app.trim()) return 'no app named';
  if (!a.label.trim()) return 'no target label';
  if (a.kind === 'drag') {
    if (![a.x, a.y, a.toX, a.toY].every((v) => Number.isFinite(v) && (v ?? -1) >= 0 && (v ?? 0) <= 20000)) {
      return 'drag needs finite in-range from/to coordinates';
    }
  }
  if (a.kind === 'click' || a.kind === 'double-click' || a.kind === 'move') {
    if (!Number.isFinite(a.x) || !Number.isFinite(a.y)) return 'click needs finite x/y';
    if ((a.x ?? -1) < 0 || (a.y ?? -1) < 0 || (a.x ?? 0) > 20000 || (a.y ?? 0) > 20000) {
      return 'click coordinates out of range';
    }
  }
  if (a.kind === 'type' && (!a.text || a.text.length > 4000)) return 'type needs 1..4000 chars';
  if (a.kind === 'key' && (!a.keys?.length || a.keys.length > 4)) return 'key needs 1..4 keys';
  if (a.kind === 'scroll' && !Number.isFinite(a.dy ?? a.dx)) return 'scroll needs a delta';
  if (a.kind === 'navigate' && !a.target?.trim()) return 'navigate needs a target';
  return null;
}

export interface ExecutorOptions {
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

export class ComputerUseExecutor {
  private grants = new Map<string, AppGrant>();
  private seq = 0;
  readonly receipts: CuReceipt[] = [];
  paused = false;
  stopped = false;
  pauseReason = '';
  private lastEscAt = -Infinity;
  private lastDone: CuAction | null = null;
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(private backend: CuBackend, opts: ExecutorOptions = {}) {
    this.now = opts.now ?? (() => performance.now());
    this.sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  }

  setGrant(grant: AppGrant): void { this.grants.set(grant.app, { ...grant }); }
  grantList(): AppGrant[] { return [...this.grants.values()]; }
  isGranted(app: string): boolean { return this.grants.get(app)?.granted === true; }

  /** Real user input always wins: pause until explicitly resumed. */
  userInput(): void {
    if (!this.stopped) { this.paused = true; this.pauseReason = 'your input — you have control'; }
  }
  resume(): void { this.paused = false; this.pauseReason = ''; }
  stop(reason = 'stopped'): void { this.stopped = true; this.pauseReason = reason; }
  reset(): void { this.stopped = false; this.paused = false; this.pauseReason = ''; }

  /** Esc twice within 800 ms stops. Returns true when it stopped. */
  handleEscape(atMs?: number): boolean {
    const t = atMs ?? this.now();
    if (t - this.lastEscAt <= 800) { this.stop('Esc twice'); this.lastEscAt = -Infinity; return true; }
    this.lastEscAt = t;
    return false;
  }

  /** Voice/text stop hook: "stop", "stop that", "cancel that" etc. */
  handleVoice(text: string): boolean {
    if (/^\s*(stop|cancel|halt|enough)\b/i.test(text)) { this.stop('voice stop'); return true; }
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
   * Run one action. Risky actions pause for review unless `approved`
   * is true for this exact action (per-action, never sticky).
   */
  async perform(action: CuAction, opts: { approved?: boolean } = {}): Promise<CuReceipt> {
    const risk = classifyRisk(action);
    const invalid = validateAction(action);
    if (invalid) return this.record(action, risk, 'refused', 0, invalid);
    if (this.stopped) return this.record(action, risk, 'stopped', 0, this.pauseReason || 'stopped');
    if (this.paused) return this.record(action, risk, 'stopped', 0, `paused: ${this.pauseReason}`);
    if (!this.isGranted(action.app)) {
      return this.record(action, risk, 'refused', 0, `"${action.app}" is not on your grant list — nothing happened`);
    }
    if (risk !== 'normal' && !opts.approved) {
      return this.record(action, risk, 'paused-review', 0,
        `${risk} needs your review first — paused, nothing happened`);
    }
    const t0 = this.now();
    try {
      const detail = await this.backend.perform(action, { approved: opts.approved === true });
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
      const r = await this.perform(actions[i], { approved: approvals.has(i) });
      out.push(r);
      if (r.status !== 'done') break;
    }
    return out;
  }

  /** Ctrl+Z in the last acted app, where that app allows undo. */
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
      latencies.push(r.ms);
      if (r.status !== 'done') { stopReason = `${r.status}: ${r.detail}`; break; }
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
