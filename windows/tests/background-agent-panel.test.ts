import test from 'node:test';
import assert from 'node:assert/strict';

// Minimal fake DOM/localStorage to drive the real panel code.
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
  find(pred: (e: FakeEl) => boolean): FakeEl | undefined {
    if (pred(this)) return this;
    for (const c of this.children) { const hit = c.find(pred); if (hit) return hit; }
    return undefined;
  }
  findAll(pred: (e: FakeEl) => boolean, out: FakeEl[] = []): FakeEl[] {
    if (pred(this)) out.push(this);
    for (const c of this.children) c.findAll(pred, out);
    return out;
  }
}

function setup(storage: Map<string, string>, failSaves: { on: boolean },
  opts: { failKeys?: (k: string) => boolean; osNotes?: { title: string; body?: string }[] } = {}) {
  const g = globalThis as Record<string, unknown>;
  g.document = {
    createElement: (tag: string) => new FakeEl(tag),
    createTextNode: (t: string) => { const e = new FakeEl('#text'); e._text = t; return e; },
  };
  const windowListeners: Record<string, ((e: unknown) => void)[]> = {};
  g.window = { addEventListener: (ev: string, fn: (e: unknown) => void) => {
    (windowListeners[ev] ??= []).push(fn);
  } };
  g.localStorage = {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (failSaves.on || opts.failKeys?.(k)) throw new Error('storage full');
      storage.set(k, v);
    },
    removeItem: (k: string) => { storage.delete(k); },
  };
  if (opts.osNotes) {
    const notes = opts.osNotes;
    g.Notification = class {
      static permission = 'granted';
      constructor(title: string, o?: { body?: string }) { notes.push({ title, body: o?.body }); }
    };
  }
  return { windowListeners };
}
function teardown() {
  const g = globalThis as Record<string, unknown>;
  delete g.document; delete g.window; delete g.localStorage; delete g.Notification;
}

test('panel: save-failure warning survives refresh until a save succeeds', async () => {
  const storage = new Map<string, string>();
  const fail = { on: false };
  setup(storage, fail);
  try {
    const { createBackgroundAgentPanel } =
      await import('../src/workspace/background-agent-panel.js');
    const panel = createBackgroundAgentPanel(() => {}) as unknown as FakeEl;
    const byLabel = (label: string) =>
      panel.find((e) => e.attrs['aria-label'] === label)!;
    byLabel('Background task title').value = 'Notes';
    byLabel('Background task steps, one per line').value = 'note: hello\nsend: it';
    fail.on = true; // checkpoint save will fail
    panel.find((e) => e.tag === 'button' && e.textContent === 'Queue background task')!.click();
    const warning = panel.find((e) => e.className.includes('save-warning'))!;
    assert.match(warning.textContent, /NOT saved/);
    assert.equal(warning.hidden, false);
    // Refresh (via another action) must not clear the warning.
    panel.find((e) => e.tag === 'button' && e.textContent === 'Run due queue')!.click();
    assert.match(warning.textContent, /NOT saved/, 'warning survived refresh');
    assert.equal(warning.hidden, false);
    // Honest copy: runs only while open, proposals never done.
    assert.match(panel.textContent, /run only while the app is open/);
    assert.match(panel.textContent, /never marked done by the app/);
    // A successful save clears it.
    fail.on = false;
    panel.find((e) => e.tag === 'button' && e.textContent === 'Run due queue')!.click();
    assert.equal(warning.textContent, '');
    assert.equal(warning.hidden, true);
  } finally { teardown(); }
});

test('panel: corrupt checkpoint is not overwritten; export/start-fresh offered', async () => {
  const storage = new Map<string, string>([['anf-background-agent-v1', '{corrupt']]);
  const fail = { on: false };
  setup(storage, fail);
  try {
    const { createBackgroundAgentPanel } =
      await import('../src/workspace/background-agent-panel.js');
    const panel = createBackgroundAgentPanel(() => {}) as unknown as FakeEl;
    assert.equal(storage.get('anf-background-agent-v1'), '{corrupt',
      'launch did not overwrite the corrupt checkpoint');
    assert.equal(storage.get('anf-background-agent-v1-backup'), '{corrupt',
      'corrupt checkpoint backed up');
    assert.match(panel.textContent, /could not be restored/);
    const exportBtn = panel.find((e) => e.tag === 'button' &&
      /Export corrupt checkpoint/.test(e.textContent))!;
    exportBtn.click();
    assert.match(panel.textContent, /\{corrupt/, 'export shows the backup');
    // Queueing is refused while corrupt; storage untouched.
    const steps = panel.find((e) =>
      e.attrs['aria-label'] === 'Background task steps, one per line')!;
    steps.value = 'note: x';
    panel.find((e) => e.tag === 'button' && e.textContent === 'Queue background task')!.click();
    assert.equal(storage.get('anf-background-agent-v1'), '{corrupt');
    // Start fresh keeps the backup.
    panel.find((e) => e.tag === 'button' && /Start fresh/.test(e.textContent))!.click();
    assert.equal(storage.get('anf-background-agent-v1-backup'), '{corrupt');
    assert.notEqual(storage.get('anf-background-agent-v1'), '{corrupt');
  } finally { teardown(); }
});

test('panel: multi-tab storage event reloads instead of clobbering', async () => {
  const storage = new Map<string, string>();
  const fail = { on: false };
  const { windowListeners } = setup(storage, fail);
  try {
    const { createBackgroundAgentPanel } =
      await import('../src/workspace/background-agent-panel.js');
    const panel = createBackgroundAgentPanel(() => {}) as unknown as FakeEl;
    assert.ok(windowListeners.storage?.length, 'storage listener registered');
    // Another tab writes a checkpoint with one task.
    const { createTask, parseSteps, saveCheckpoint } =
      await import('../../shared/domain/background-agent.js');
    const other = createTask({ title: 'From other tab', now: Date.now(),
      steps: parseSteps('note: x') });
    saveCheckpoint({ getItem: (k) => storage.get(k) ?? null,
      setItem: (k, v) => { storage.set(k, v); },
      removeItem: (k) => { storage.delete(k); } }, { tasks: [other] }, Date.now());
    for (const fn of windowListeners.storage) fn({ key: 'anf-background-agent-v1' });
    assert.match(panel.textContent, /From other tab/);
  } finally { teardown(); }
});

test('panel P1: Start fresh refused when backup write fails; original kept', async () => {
  const storage = new Map<string, string>([['anf-background-agent-v1', '{corrupt-only-original']]);
  const fail = { on: false };
  // Backup writes throw, queue writes would succeed (review repro).
  setup(storage, fail, { failKeys: (k) => k.startsWith('anf-background-agent-v1-backup') });
  try {
    const { createBackgroundAgentPanel } =
      await import('../src/workspace/background-agent-panel.js');
    const notes: string[] = [];
    const panel = createBackgroundAgentPanel((t) => notes.push(t)) as unknown as FakeEl;
    assert.match(panel.textContent, /could NOT be backed up/);
    panel.find((e) => e.tag === 'button' && /Start fresh/.test(e.textContent))!.click();
    assert.equal(storage.get('anf-background-agent-v1'), '{corrupt-only-original',
      'empty queue NOT persisted over the only original');
    assert.match(panel.textContent, /could NOT be backed up|could not be restored/,
      'corrupt state retained, not cleared');
    assert.ok(notes.some((n) => /Start fresh refused/.test(n)));
    assert.ok(!notes.some((n) => /^Started fresh/.test(n)), 'no false success receipt');
  } finally { teardown(); }
});

test('panel P1: OS notification body is generic, in-app keeps detail', async () => {
  const storage = new Map<string, string>();
  const fail = { on: false };
  const osNotes: { title: string; body?: string }[] = [];
  setup(storage, fail, { osNotes });
  try {
    const { createBackgroundAgentPanel } =
      await import('../src/workspace/background-agent-panel.js');
    const inApp: string[] = [];
    const panel = createBackgroundAgentPanel((t) => inApp.push(t)) as unknown as FakeEl;
    const byLabel = (label: string) =>
      panel.find((e) => e.attrs['aria-label'] === label)!;
    byLabel('Background task title').value = 'SecretTitleXYZ';
    byLabel('Background task steps, one per line').value = 'Research SecretStepXYZ';
    panel.find((e) => e.tag === 'button' && e.textContent === 'Queue background task')!.click();
    panel.find((e) => e.tag === 'button' && e.textContent === 'Run due queue')!.click();
    assert.ok(osNotes.length >= 1, 'OS notification fired');
    for (const n of osNotes) {
      assert.doesNotMatch(`${n.title} ${n.body ?? ''}`, /SecretTitleXYZ|SecretStepXYZ/);
      assert.match(n.body ?? '', /Open AnF/);
    }
    assert.ok(inApp.some((t) => /SecretStepXYZ/.test(t)), 'in-app detail retained');
  } finally { teardown(); }
});
