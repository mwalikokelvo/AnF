// Ambient island: one presence pill that grows only while something is live
// and shrinks to near-nothing at rest. Original AnF code; pattern adopted from
// a public reference, no code or look copied.
//
// Honesty rules built in, not bolted on:
// - Notifications take turns: one at a time, FIFO, none lost in a burst.
// - Every module is a switch. Off means it does not run: no timer is
//   scheduled for it, no listener is attached for it, and the receipt
//   proves it with live timer/render counts per module.
// - Away mode: after idle, a calm clock card shows; the first input
//   restores the exact prior pill state (snapshot compared in tests).
// - Push, not polling: the only timers are one-shot timeouts (notification
//   dwell, minute-aligned clock, idle deadline). At rest with every module
//   off there are zero timers and zero renders.

export type AmbientModule = 'clock' | 'notifications' | 'music' | 'downloads' | 'calendar' | 'mic' | 'away';
export const AMBIENT_MODULES: readonly AmbientModule[] = ['clock', 'notifications', 'music', 'downloads', 'calendar', 'mic', 'away'];

export interface AmbientNotification { id: string; title: string; body?: string; dwellMs?: number }
export interface LiveItem { kind: 'music' | 'download' | 'calendar' | 'mic'; label: string; progress?: number }

export interface Scheduler {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
  now(): number;
}
export const realScheduler: Scheduler = {
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
  now: () => Date.now(),
};

export interface AmbientState {
  enabled: Record<AmbientModule, boolean>;
  current: AmbientNotification | null;
  queued: number;
  live: LiveItem[];
  away: boolean;
  expanded: boolean;
}

export interface BudgetReceipt {
  /** Live one-shot timers right now, per module. Off module must read 0. */
  activeTimers: Record<AmbientModule, number>;
  totalActiveTimers: number;
  /** Renders requested per module since start (off module must not grow). */
  renders: Record<AmbientModule, number>;
  totalRenders: number;
  notificationsShown: number;
  /** Actual DOM paints performed by the UI, and DOM nodes rewritten (churn). */
  paints: number;
  domWrites: number;
  /** Raw input events seen vs idle-deadline rearms actually performed (throttled). */
  inputEvents: number;
  idleRearms: number;
  awaySuppressedForPlayback: number;
  notificationsDeduped: number;
  notificationsRefusedWhileOff: number;
  awayEntries: number;
  budget: string;
  withinBudget: boolean;
}

const zeroCounts = (): Record<AmbientModule, number> =>
  Object.fromEntries(AMBIENT_MODULES.map((m) => [m, 0])) as Record<AmbientModule, number>;

export const REST_BUDGET = 'at rest: 0 timers with all modules off; at most 1 timer per enabled module; renders only on change';

export class AmbientIslandCore {
  private enabled: Record<AmbientModule, boolean>;
  private queue: AmbientNotification[] = [];
  private current: AmbientNotification | null = null;
  private live = new Map<LiveItem['kind'], LiveItem>();
  private away = false;
  private expanded = false;
  private snapshot: { expanded: boolean; live: LiveItem[] } | null = null;
  private timers = new Map<AmbientModule, unknown>();
  private renders = zeroCounts();
  private shown = 0;
  private refused = 0;
  private awayEntries = 0;
  private paints = 0;
  private domWrites = 0;
  private inputEvents = 0;
  private idleRearms = 0;
  private awaySuppressed = 0;
  private lastRearmAt = -Infinity;
  private dwellEndsAt = 0;
  private dwellRemainingMs: number | null = null;
  private heldLive = new Map<LiveItem['kind'], LiveItem | null>();
  private seenIds = new Set<string>();
  private deduped = 0;
  private seq = 0;
  private destroyed = false;

  constructor(
    private scheduler: Scheduler = realScheduler,
    private onChange: (state: AmbientState) => void = () => {},
    private opts: { idleMs?: number; defaultDwellMs?: number; initiallyEnabled?: Partial<Record<AmbientModule, boolean>> } = {},
  ) {
    this.enabled = { clock: true, notifications: true, music: true, downloads: true, calendar: true, mic: true, away: true, ...opts.initiallyEnabled };
    this.armClock();
    this.armIdle();
  }

  state(): AmbientState {
    return {
      enabled: { ...this.enabled },
      current: this.current,
      queued: this.queue.length,
      live: [...this.live.values()].filter((i) => this.moduleFor(i.kind) && this.enabled[this.moduleFor(i.kind)!]),
      away: this.away,
      expanded: this.expanded,
    };
  }

  private moduleFor(kind: LiveItem['kind']): AmbientModule | null {
    return kind === 'music' ? 'music' : kind === 'download' ? 'downloads' : kind === 'calendar' ? 'calendar' : 'mic';
  }

  private emit(module: AmbientModule): void {
    if (this.destroyed) return;
    this.renders[module]++;
    this.onChange(this.state());
  }

  private setTimer(module: AmbientModule, fn: () => void, ms: number): void {
    this.clearTimer(module);
    if (!this.enabled[module] || this.destroyed) return; // off = never scheduled
    const handle = this.scheduler.setTimeout(() => {
      if (this.timers.get(module) === handle) this.timers.delete(module);
      fn();
    }, ms);
    this.timers.set(module, handle);
  }
  private clearTimer(module: AmbientModule): void {
    const h = this.timers.get(module);
    if (h !== undefined) { this.scheduler.clearTimeout(h); this.timers.delete(module); }
  }

  /** Switch a module. Turning off clears its timer and drops its live item. */
  setModule(module: AmbientModule, on: boolean): void {
    if (this.enabled[module] === on) return;
    this.enabled[module] = on;
    if (!on) {
      this.clearTimer(module);
      if (module === 'notifications') { this.current = null; this.queue = []; }
      if (module === 'away' && this.away) this.exitAway();
      for (const [kind, item] of this.live) if (this.moduleFor(item.kind) === module) this.live.delete(kind);
    } else {
      if (module === 'clock') this.armClock();
      if (module === 'away') this.armIdle();
    }
    this.emit(module);
  }
  isEnabled(module: AmbientModule): boolean { return this.enabled[module]; }

  /** One at a time, FIFO. Returns false (counted) while the module is off. */
  notify(n: Omit<AmbientNotification, 'id'> & { id?: string }): boolean {
    if (!this.enabled.notifications || this.destroyed) { this.refused++; return false; }
    const item: AmbientNotification = { ...n, id: n.id ?? `n${++this.seq}` };
    // Same signal can arrive twice (same-window event + cross-window event);
    // an id is shown at most once.
    if (this.seenIds.has(item.id)) { this.deduped++; return false; }
    this.seenIds.add(item.id);
    if (this.seenIds.size > 200) this.seenIds.delete(this.seenIds.values().next().value as string);
    if (this.away) { this.queue.push(item); return true; } // paused: takes its turn after away
    if (this.current) { this.queue.push(item); this.emit('notifications'); return true; }
    this.show(item);
    return true;
  }
  private show(item: AmbientNotification, dwellMs?: number): void {
    this.current = item;
    this.shown++;
    this.emit('notifications');
    const dwell = dwellMs ?? item.dwellMs ?? this.opts.defaultDwellMs ?? 5000;
    this.dwellEndsAt = this.scheduler.now() + dwell;
    this.setTimer('notifications', () => {
      this.current = null;
      const next = this.queue.shift();
      if (next) this.show(next); else this.emit('notifications');
    }, dwell);
  }
  /** Dismiss the visible notification early; the next in queue takes its turn. */
  dismissCurrent(): void {
    if (!this.current) return;
    this.clearTimer('notifications');
    this.current = null;
    const next = this.queue.shift();
    if (next) this.show(next); else this.emit('notifications');
  }

  /** Live presence (music/download/calendar/mic). Ignored while its module is off. */
  setLive(item: LiveItem | null, kind?: LiveItem['kind']): void {
    const k = item?.kind ?? kind;
    if (!k) return;
    const module = this.moduleFor(k)!;
    if (!this.enabled[module]) return; // off module does not run
    if (this.away) { this.heldLive.set(k, item); return; } // paused until away ends
    if (item) this.live.set(k, item); else this.live.delete(k);
    this.emit(module);
  }

  setExpanded(on: boolean): void {
    if (this.expanded === on || this.destroyed) return;
    this.expanded = on;
    this.onChange(this.state()); // UI interaction: counted via recordPaint, not a module render
  }
  /** UI reports each real paint and how many DOM nodes it rewrote. */
  recordPaint(domWrites: number): void { this.paints++; this.domWrites += domWrites; }

  // --- away mode -----------------------------------------------------------
  private armIdle(): void {
    this.setTimer('away', () => this.enterAway(), this.opts.idleMs ?? 5 * 60_000);
  }
  /**
   * Any real input. Returns true when the input was consumed to exit away
   * mode (caller must stop it reaching the app). Idle rearm is throttled to
   * at most once per second so pointermove storms cost almost nothing;
   * both raw events and actual rearms are counted in the receipt.
   */
  noteInput(): boolean {
    this.inputEvents++;
    if (this.away) { this.exitAway(); return true; }
    if (!this.enabled.away || this.destroyed) return false;
    const now = this.scheduler.now();
    if (now - this.lastRearmAt < 1000) return false;
    this.lastRearmAt = now;
    this.idleRearms++;
    this.armIdle();
    return false;
  }
  enterAway(): void {
    if (!this.enabled.away || this.away || this.destroyed) return;
    if (this.live.has('music') || this.live.has('mic')) {
      // Never blank the screen mid-playback or with the mic open (user present);
      // check again after another idle span.
      this.awaySuppressed++;
      this.armIdle();
      return;
    }
    this.snapshot = { expanded: this.expanded, live: [...this.live.values()] };
    this.away = true;
    this.awayEntries++;
    this.clearTimer('away');
    if (this.current) { // pause the dwell clock; resume with what was left
      this.dwellRemainingMs = Math.max(0, this.dwellEndsAt - this.scheduler.now());
      this.clearTimer('notifications');
    }
    this.emit('away');
  }
  exitAway(): void {
    if (!this.away) return;
    this.away = false;
    if (this.snapshot) {
      this.expanded = this.snapshot.expanded;
      this.live = new Map(this.snapshot.live.map((i) => [i.kind, i]));
      this.snapshot = null;
    }
    for (const [kind, item] of this.heldLive) {
      if (item) this.live.set(kind, item); else this.live.delete(kind);
    }
    this.heldLive.clear();
    this.emit('away');
    if (this.enabled.notifications) {
      if (this.current && this.dwellRemainingMs !== null) {
        const remaining = this.dwellRemainingMs;
        this.dwellRemainingMs = null;
        this.shown--; // resume, not a new showing
        this.show(this.current, remaining);
      } else if (!this.current) {
        const next = this.queue.shift();
        if (next) this.show(next);
      }
    }
    this.armIdle();
  }
  /** Exact pre-away snapshot, for proof that restore is lossless. */
  awaySnapshot(): { expanded: boolean; live: LiveItem[] } | null {
    return this.snapshot ? { expanded: this.snapshot.expanded, live: [...this.snapshot.live] } : null;
  }

  private armClock(): void {
    // One minute-aligned one-shot, re-armed only while the clock module is on.
    const ms = 60_000 - (this.scheduler.now() % 60_000) + 50;
    this.setTimer('clock', () => { this.emit('clock'); this.armClock(); }, ms);
  }

  receipt(): BudgetReceipt {
    const activeTimers = zeroCounts();
    for (const m of this.timers.keys()) activeTimers[m] = 1;
    const totalActiveTimers = this.timers.size;
    const offClean = AMBIENT_MODULES.every((m) => this.enabled[m] || activeTimers[m] === 0);
    return {
      activeTimers,
      totalActiveTimers,
      renders: { ...this.renders },
      totalRenders: Object.values(this.renders).reduce((a, b) => a + b, 0),
      notificationsShown: this.shown,
      paints: this.paints,
      domWrites: this.domWrites,
      inputEvents: this.inputEvents,
      idleRearms: this.idleRearms,
      awaySuppressedForPlayback: this.awaySuppressed,
      notificationsDeduped: this.deduped,
      notificationsRefusedWhileOff: this.refused,
      awayEntries: this.awayEntries,
      budget: REST_BUDGET,
      withinBudget: offClean && totalActiveTimers <= AMBIENT_MODULES.filter((m) => this.enabled[m]).length,
    };
  }

  destroy(): void {
    this.destroyed = true;
    for (const m of AMBIENT_MODULES) this.clearTimer(m);
  }
}
