// Stuck signal, on-device only (queue anf-stuck-signal-local + anf-signal-export).
// Detects stuck moments from counters, never from heard text or notes, asks once
// with the observed fact plus a labelled best guess, and lets the correction ride
// a user-tapped local export. Nothing leaves the machine on its own; there is no
// telemetry. A wrong guess is corrected by the user, never planted on purpose.
import {h} from '../views/dom';
import './stuck-signal.css';

export type StuckKind = 'wake-miss' | 'command-repeat' | 'rage-click' | 'setup-abandoned';
export type StuckEvent = {kind: StuckKind; at: number; key?: string};
export type StuckAsk = {kind: StuckKind; count: number; fact: string; guess: string; choices: string[]};
export type StuckState = {
  counts: Partial<Record<StuckKind, number>>;
  corrections: Partial<Record<StuckKind, string>>;
  dismissedUntil: Partial<Record<StuckKind, number>>;
};
export type SignalStorage = {getItem(key: string): string | null; setItem(key: string, value: string): void};

const STORAGE_KEY = 'anf-stuck-signal';
export const STUCK_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;
// Productive repeats are use, not stuck: never count them.
const PRODUCTIVE = /volume|shuffle|repeat|next|previous|play|pause|seek|typing|scroll/i;

const RULES: Record<StuckKind, {need: number; windowMs: number; fact: (n: number) => string; guess: string; choices: string[]}> = {
  'wake-miss': {
    need: 3, windowMs: 10 * 60 * 1000,
    fact: n => `The wake word was missed ${n} times in the last 10 minutes.`,
    guess: 'the room was noisy', choices: ['Noisy room', 'Too quiet', 'Other'],
  },
  'command-repeat': {
    need: 3, windowMs: 5 * 60 * 1000,
    fact: n => `The same command ran ${n} times in 5 minutes without the result you wanted.`,
    guess: 'it did the wrong thing, or nothing visible', choices: ['Wrong thing', 'Nothing happened', 'Other'],
  },
  'rage-click': {
    need: 5, windowMs: 2000,
    fact: n => `That control was tapped ${n} times in 2 seconds.`,
    guess: 'it looked unresponsive', choices: ['Too slow', 'Did nothing', 'Other'],
  },
  'setup-abandoned': {
    need: 2, windowMs: 24 * 60 * 60 * 1000,
    fact: n => `Setup was left unfinished ${n} times.`,
    guess: 'a step was unclear or too long', choices: ['Unclear step', 'Too long', 'Other'],
  },
};

/** Pure detector: returns an ask when a threshold is crossed, else null. */
export function detectStuck(events: StuckEvent[], now: number, state: StuckState = {counts: {}, corrections: {}, dismissedUntil: {}}): StuckAsk | null {
  for (const kind of Object.keys(RULES) as StuckKind[]) {
    if ((state.dismissedUntil[kind] ?? 0) > now) continue;
    const rule = RULES[kind];
    const recent = events.filter(e => e.kind === kind && now - e.at <= rule.windowMs && !(e.key && PRODUCTIVE.test(e.key)));
    // Repeats only count when they are the same command / same control:
    // fast navigation across different controls is use, not stuck.
    const count = kind === 'command-repeat' || kind === 'rage-click'
      ? Math.max(0, ...[...new Set(recent.map(e => e.key ?? ''))].map(k => recent.filter(e => (e.key ?? '') === k).length))
      : recent.length;
    if (count >= rule.need) return {kind, count, fact: rule.fact(count), guess: rule.guess, choices: rule.choices};
  }
  return null;
}

export function emptyStuckState(): StuckState { return {counts: {}, corrections: {}, dismissedUntil: {}}; }

export function loadStuckState(storage: SignalStorage | null): StuckState {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (!raw) return emptyStuckState();
    const parsed = JSON.parse(raw) as Partial<StuckState>;
    return {counts: parsed.counts ?? {}, corrections: parsed.corrections ?? {}, dismissedUntil: parsed.dismissedUntil ?? {}};
  } catch { return emptyStuckState(); }
}

function saveStuckState(storage: SignalStorage | null, state: StuckState): void {
  try { storage?.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* keep the active session's state if persistence fails */ }
}

/** Allowlisted export: kind, count, correction label and version only.
 *  Heard text, notes and any extra field a caller passes cannot ride along,
 *  because the file is built field by field, never spread from input. */
export function buildSignalExport(input: {version: string; state: StuckState; exportedAt: number}): string {
  const kinds = Object.keys(RULES) as StuckKind[];
  const signals = kinds
    .filter(kind => (input.state.counts[kind] ?? 0) > 0)
    .map(kind => ({
      kind,
      count: input.state.counts[kind] ?? 0,
      correction: input.state.corrections[kind] ?? null,
    }));
  return JSON.stringify({
    format: 'anf-signal-export/1',
    version: String(input.version).slice(0, 32),
    exportedAt: new Date(input.exportedAt).toISOString(),
    signals,
    unverified: ['device', 'laptop-acoustic'],
  }, null, 2);
}

function defaultStorage(): SignalStorage | null {
  try { return localStorage; } catch { return null; }
}

/** Live wiring: rage-click detection plus the one-time ask. Wake-miss,
 *  command-repeat and setup-abandoned callers record through `recordStuck`
 *  (exported for the ears/self-test and first-run paths). */
const liveEvents: StuckEvent[] = [];
let liveRoot: HTMLElement | null = null;
let liveStorage: SignalStorage | null = null;
let liveState = emptyStuckState();

export function recordStuck(kind: StuckKind, key?: string, now = Date.now()): StuckAsk | null {
  liveEvents.push({kind, at: now, key});
  while (liveEvents.length && now - liveEvents[0].at > 24 * 60 * 60 * 1000) liveEvents.shift();
  const ask = detectStuck(liveEvents, now, liveState);
  if (ask && liveRoot && !liveRoot.querySelector('.stuck-ask')) showStuckAsk(liveRoot, ask, liveStorage, now, liveState);
  return ask;
}

export function showStuckAsk(root: HTMLElement, ask: StuckAsk, storage: SignalStorage | null = defaultStorage(), now = Date.now(), state = loadStuckState(storage)): HTMLElement {
  state.counts[ask.kind] = (state.counts[ask.kind] ?? 0) + 1;
  // Ask once per moment: cooldown starts when the ask appears, answered or not.
  state.dismissedUntil[ask.kind] = now + STUCK_COOLDOWN_MS;
  saveStuckState(storage, state);
  const bar = h('section', {class: 'stuck-ask', role: 'status', 'aria-label': 'Something seemed stuck'},
    h('p', {class: 'stuck-ask-fact', text: `${ask.fact} My best guess: ${ask.guess}. Wrong?`}),
    h('div', {class: 'stuck-ask-actions'},
      ...ask.choices.map(choice => {
        const btn = h('button', {type: 'button', text: choice});
        btn.addEventListener('click', () => {
          state.corrections[ask.kind] = choice;
          saveStuckState(storage, state);
          bar.remove();
        });
        return btn;
      }),
      (() => {
        const btn = h('button', {type: 'button', text: 'Dismiss', 'aria-label': 'Dismiss stuck question'});
        btn.addEventListener('click', () => bar.remove());
        return btn;
      })(),
    ));
  root.append(bar);
  return bar;
}

export function startStuckSignal(root: HTMLElement, storage: SignalStorage | null = defaultStorage()): () => void {
  liveRoot = root;
  if (liveStorage !== storage) liveState = loadStuckState(storage);
  liveStorage = storage;
  liveEvents.length = 0;
  const controlKeys = new WeakMap<Element, string>();
  let nextControl = 0;
  const onClick = (event: Event) => {
    const target = (event.target as Element | null)?.closest?.('button,[role=button],a[href]');
    if (!target || target.closest('.stuck-ask')) return;
    // Inspect the label only to exclude productive repeats. Store an opaque,
    // mount-local ID so unrelated same-label controls (and their text) never mix.
    const label = target.getAttribute('aria-label') || target.textContent?.trim().slice(0, 40) || target.tagName;
    if (PRODUCTIVE.test(label)) return;
    let key = controlKeys.get(target);
    if (key === undefined) {
      key = `control-${++nextControl}`;
      controlKeys.set(target, key);
    }
    recordStuck('rage-click', key);
  };
  root.addEventListener('click', onClick, true);
  return () => { root.removeEventListener('click', onClick, true); if (liveRoot === root) liveRoot = null; };
}
