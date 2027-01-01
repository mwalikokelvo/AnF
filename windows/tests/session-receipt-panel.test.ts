import test from 'node:test';
import assert from 'node:assert/strict';

// Minimal fake DOM/localStorage to drive the real panel code with
// synthetic throwing storage only (no real transcript touched).
class FakeEl {
  tag: string; className = ''; children: FakeEl[] = []; attrs: Record<string, string> = {};
  listeners: Record<string, (() => void)[]> = {}; _text = ''; value = ''; hidden = false;
  constructor(tag: string) { this.tag = tag; }
  get textContent(): string {
    return this._text + this.children.map((c) => c.textContent).join('');
  }
  set textContent(v: string) { this._text = v; this.children = []; }
  append(...nodes: unknown[]) {
    for (const n of nodes) {
      if (typeof n === 'string') { const t = new FakeEl('#text'); t._text = n; this.children.push(t); }
      else if (n instanceof FakeEl) this.children.push(n);
    }
  }
  replaceChildren(...nodes: unknown[]) { this.children = []; this.append(...nodes); }
  setAttribute(k: string, v: string) {
    this.attrs[k] = v;
    if (k === 'value') this.value = v;
    if (k === 'hidden') this.hidden = true;
  }
  addEventListener(ev: string, fn: () => void) { (this.listeners[ev] ??= []).push(fn); }
  click() { for (const fn of this.listeners.click ?? []) fn(); }
  fire(ev: string) { for (const fn of this.listeners[ev] ?? []) fn(); }
  find(pred: (e: FakeEl) => boolean): FakeEl | undefined {
    if (pred(this)) return this;
    for (const c of this.children) { const hit = c.find(pred); if (hit) return hit; }
    return undefined;
  }
}

function setup(storage: Map<string, string>,
  opts: { failSetKeys?: (k: string) => boolean; failRemove?: boolean } = {}) {
  const g = globalThis as Record<string, unknown>;
  const docListeners: Record<string, (() => void)[]> = {};
  const globalListeners: Record<string, (() => void)[]> = {};
  g.document = {
    createElement: (tag: string) => new FakeEl(tag),
    createTextNode: (t: string) => { const e = new FakeEl('#text'); e._text = t; return e; },
    body: new FakeEl('body'),
    hidden: false,
    addEventListener: (ev: string, fn: () => void) => { (docListeners[ev] ??= []).push(fn); },
    fire: (ev: string) => { for (const fn of docListeners[ev] ?? []) fn(); },
  };
  g.addEventListener = (ev: string, fn: () => void) => { (globalListeners[ev] ??= []).push(fn); };
  g.fireGlobal = (ev: string) => { for (const fn of globalListeners[ev] ?? []) fn(); };
  g.localStorage = {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (opts.failSetKeys?.(k)) throw new Error('storage blocked');
      storage.set(k, v);
    },
    removeItem: (k: string) => {
      if (opts.failRemove) throw new Error('remove blocked');
      storage.delete(k);
    },
  };
}
function teardown() {
  const g = globalThis as Record<string, unknown>;
  delete g.document; delete g.localStorage;
  delete g.addEventListener; delete g.fireGlobal;
}
const SESSION_KEY = 'anf.session-receipt.v1';
const WEEK_KEY = 'anf.session-receipt.week.v1';

async function panelWithLine(storage: Map<string, string>) {
  const { createSessionReceiptPanel } =
    await import('../src/workspace/session-receipt-panel.js');
  const panel = createSessionReceiptPanel() as unknown as FakeEl;
  const input = panel.find((e) => e.attrs['aria-label'] === 'Transcript line')!;
  panel.find((e) => e.attrs['aria-label'] === 'Line source')!.value = 'typed';
  input.value = 'synthetic line to keep';
  panel.find((e) => e.tag === 'button' && e.textContent === 'Add line')!.click();
  assert.match(storage.get(SESSION_KEY) ?? '', /synthetic line to keep/);
  return { panel, input };
}

test('panel P1: delete failure retains state, never claims deleted', async () => {
  const storage = new Map<string, string>();
  setup(storage, { failRemove: true });
  try {
    const { panel } = await panelWithLine(storage);
    const del = () => panel.find((e) => e.tag === 'button' &&
      /Delete session|Tap again/.test(e.textContent))!;
    del().click(); // arm
    del().click(); // confirm -> removeItem throws
    assert.match(panel.textContent, /Delete NOT confirmed/);
    assert.doesNotMatch(panel.textContent, /transcript deleted from this device/);
    assert.match(panel.textContent, /synthetic line to keep/, 'visible state retained');
    assert.match(storage.get(SESSION_KEY) ?? '', /synthetic line to keep/,
      'persistent transcript retained');
  } finally { teardown(); }
});

test('panel P1: finish weekly-save failure retains session, never claims folded', async () => {
  const storage = new Map<string, string>();
  setup(storage, { failSetKeys: (k) => k === WEEK_KEY });
  try {
    const { panel } = await panelWithLine(storage);
    panel.find((e) => e.tag === 'button' && e.textContent === 'Finish session')!.click();
    assert.match(panel.textContent, /Finish NOT confirmed/);
    assert.match(panel.textContent, /Folding is NOT confirmed/);
    assert.doesNotMatch(panel.textContent, /finished and folded/);
    assert.match(panel.textContent, /synthetic line to keep/, 'session retained for retry');
    assert.match(storage.get(SESSION_KEY) ?? '', /synthetic line to keep/);
    assert.equal(storage.has(WEEK_KEY), false);
  } finally { teardown(); }
});

test('panel P1: budget edit does not persist the unsubmitted draft', async () => {
  const storage = new Map<string, string>();
  setup(storage);
  try {
    const { panel, input } = await panelWithLine(storage);
    input.value = 'UNSUBMITTED-DRAFT-XYZ';
    input.fire('input'); // interim only, never added
    const budget = panel.find((e) =>
      e.attrs['aria-label'] === 'Weekly budget in minutes')!;
    budget.value = '240';
    budget.fire('change'); // persists session for the budget
    const raw = storage.get(SESSION_KEY) ?? '';
    assert.doesNotMatch(raw, /UNSUBMITTED-DRAFT-XYZ/);
    assert.match(raw, /synthetic line to keep/);
    assert.equal(JSON.parse(raw).budgetMinWeek, 240);
  } finally { teardown(); }
});

test('panel: delete and finish success receipts only after verified writes', async () => {
  const storage = new Map<string, string>();
  setup(storage);
  try {
    const { panel } = await panelWithLine(storage);
    panel.find((e) => e.tag === 'button' && e.textContent === 'Finish session')!.click();
    assert.match(panel.textContent, /finished and folded into the week meter \(save verified\)/);
    assert.ok(storage.has(WEEK_KEY));
    assert.doesNotMatch(storage.get(SESSION_KEY) ?? '', /synthetic line to keep/);
  } finally { teardown(); }
});

test('panel P2: stale week resets, preview cleared on finish/delete, clock resets', async () => {
  const storage = new Map<string, string>([
    [WEEK_KEY, JSON.stringify({weekKey: '2000-W01', listeningSec: 999 * 60, sessions: 9})],
  ]);
  setup(storage);
  const realNow = Date.now;
  let fakeNow = realNow();
  Date.now = () => fakeNow;
  try {
    const { panel, input } = await panelWithLine(storage);
    assert.match(panel.textContent, /Usage meter: 0 of 300 min this week/,
      'previous week never shown as this week');
    const preview = () => panel.find((e) => e.className.includes('session-receipt-preview'))!;
    panel.find((e) => e.tag === 'button' && e.textContent === 'Preview receipt')!.click();
    assert.match(preview().textContent, /synthetic line to keep/);
    assert.doesNotMatch(preview().textContent, /999 of 300|1009 of 300/,
      'previous week never exported as this week');
    fakeNow += 3600_000; // an hour passes before finishing
    panel.find((e) => e.tag === 'button' && e.textContent === 'Finish session')!.click();
    assert.equal(preview().textContent, '', 'preview transcript cleared from DOM on finish');
    assert.equal(preview().hidden, true);
    input.value = 'first line of the new session';
    panel.find((e) => e.tag === 'button' && e.textContent === 'Add line')!.click();
    const stored = JSON.parse(storage.get(SESSION_KEY) ?? '{}');
    assert.equal(stored.lines[0].atSec, 0, 'transcript clock reset on finish, not 3600');
    panel.find((e) => e.tag === 'button' && e.textContent === 'Preview receipt')!.click();
    assert.match(preview().textContent, /first line of the new session/);
    const del = () => panel.find((e) => e.tag === 'button' &&
      /Delete session|Tap again/.test(e.textContent))!;
    del().click(); del().click();
    assert.equal(preview().textContent, '', 'preview transcript cleared from DOM on delete');
    assert.doesNotMatch(panel.textContent, /first line of the new session/);
  } finally { Date.now = realNow; teardown(); }
});

test('panel P2: listening elapsed persists on visibility hide and pagehide', async () => {
  const storage = new Map<string, string>();
  setup(storage);
  const realNow = Date.now;
  let fakeNow = realNow();
  Date.now = () => fakeNow;
  let panel: FakeEl | undefined;
  try {
    const { createSessionReceiptPanel } =
      await import('../src/workspace/session-receipt-panel.js');
    panel = createSessionReceiptPanel() as unknown as FakeEl;
    panel.find((e) => e.tag === 'button' &&
      e.textContent === 'Start listening meter')!.click();
    fakeNow += 65_000;
    const g = globalThis as Record<string, any>;
    g.document.hidden = true;
    g.document.fire('visibilitychange');
    assert.equal(JSON.parse(storage.get(SESSION_KEY) ?? '{}').listeningSec, 65,
      'elapsed persisted when hidden, not lost on close');
    fakeNow += 30_000;
    g.fireGlobal('pagehide');
    assert.equal(JSON.parse(storage.get(SESSION_KEY) ?? '{}').listeningSec, 95,
      'pagehide flush adds only the new elapsed, no double count');
  } finally {
    panel?.find((e) => e.tag === 'button' && e.textContent === 'Stop listening meter')?.click();
    Date.now = realNow; teardown();
  }
});
