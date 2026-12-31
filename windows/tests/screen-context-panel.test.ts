import test from 'node:test';
import assert from 'node:assert/strict';

// Synthetic deferred tests: fake picker/tracks/canvas only — no real
// screen, OCR or private data. Each test drives the real panel code
// through a Stop/supersede race and asserts zero stale effects.
class FakeEl {
  tag: string; className = ''; children: FakeEl[] = []; attrs: Record<string, string> = {};
  listeners: Record<string, (() => void)[]> = {}; _text = ''; value = ''; hidden = false;
  style: Record<string, string> = {}; checked = false; disabled = false;
  src = ''; srcObject: unknown = null; files: unknown[] = [];
  videoWidth = 0; videoHeight = 0; width = 0; height = 0;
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
  removeAttribute(k: string) { delete this.attrs[k]; if (k === 'src') this.src = ''; }
  remove() { /* detached download anchor */ }
  addEventListener(ev: string, fn: () => void) { (this.listeners[ev] ??= []).push(fn); }
  click() { for (const fn of this.listeners.click ?? []) fn(); }
  play() { return Promise.resolve(); }
  getContext() {
    return { drawImage() {}, fillRect() {}, fillText() {}, strokeRect() {},
      fillStyle: '', strokeStyle: '', font: '' };
  }
  toBlob(cb: (b: Blob | null) => void) { blobCallbacks.push(cb); }
  toDataURL() { return 'data:image/png;base64,fixture'; }
  find(pred: (e: FakeEl) => boolean): FakeEl | undefined {
    if (pred(this)) return this;
    for (const c of this.children) { const hit = c.find(pred); if (hit) return hit; }
    return undefined;
  }
}

let blobCallbacks: ((b: Blob | null) => void)[] = [];
let objectUrls = 0;
const flush = async () => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
};

interface FakeTrack {
  label: string; stopped: boolean; stop(): void;
  getSettings(): { displaySurface: string };
  addEventListener(ev: string, fn: () => void): void;
}
function fakeStream(label: string) {
  const track: FakeTrack = {
    label, stopped: false,
    stop() { this.stopped = true; },
    getSettings: () => ({ displaySurface: 'window' }),
    addEventListener() {},
  };
  return { track, stream: {
    getTracks: () => [track], getVideoTracks: () => [track],
  } };
}

function setup(picker: () => Promise<unknown>) {
  blobCallbacks = []; objectUrls = 0;
  const g = globalThis as Record<string, unknown>;
  const storage = new Map<string, string>();
  g.document = {
    createElement: (tag: string) => new FakeEl(tag),
    createTextNode: (t: string) => { const e = new FakeEl('#text'); e._text = t; return e; },
    body: new FakeEl('body'),
  };
  g.localStorage = {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => { storage.set(k, v); },
    removeItem: (k: string) => { storage.delete(k); },
  };
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { mediaDevices: { getDisplayMedia: picker } },
  });
  (URL as unknown as Record<string, unknown>).createObjectURL =
    () => `blob:fake-${++objectUrls}`;
  (URL as unknown as Record<string, unknown>).revokeObjectURL = () => {};
  return storage;
}
function teardown() {
  const g = globalThis as Record<string, unknown>;
  delete g.document; delete g.localStorage; delete g.AnFAndroid;
  delete g.anfScreenCaptureEvent;
}
const btn = (panel: FakeEl, text: string) =>
  panel.find((e) => e.tag === 'button' && e.textContent === text)!;
const byLabel = (panel: FakeEl, label: string) =>
  panel.find((e) => e.attrs['aria-label'] === label)!;
const byClass = (panel: FakeEl, cls: string) =>
  panel.find((e) => e.className.includes(cls))!;

test('panel P1: stale picker cannot orphan the newer capture', async () => {
  const resolvers: ((s: unknown) => void)[] = [];
  setup(() => new Promise((resolve) => { resolvers.push(resolve); }));
  try {
    const { createScreenContextPanel } =
      await import('../src/workspace/screen-context-panel.js');
    const panel = createScreenContextPanel() as unknown as FakeEl;
    const a = fakeStream('A'); const b = fakeStream('B');
    btn(panel, 'Start — pick a window/screen').click(); // picker A pending
    btn(panel, 'Stop (one tap)').click();
    btn(panel, 'Start — pick a window/screen').click(); // picker B pending
    resolvers[1](b.stream); await flush(); // B live
    assert.match(byClass(panel, 'screen-context-pill').textContent, /LIVE/);
    resolvers[0](a.stream); await flush(); // stale A resolves late
    assert.equal(a.track.stopped, true, 'stale picker tracks stopped');
    assert.equal(b.track.stopped, false, 'newer capture untouched by stale picker');
    assert.match(byClass(panel, 'screen-context-pill').textContent, /LIVE/);
    btn(panel, 'Stop (one tap)').click();
    assert.equal(b.track.stopped, true, 'Stop stops the current (B) capture');
    assert.match(byClass(panel, 'screen-context-pill').textContent, /off \(stopped\)/);
  } finally { teardown(); }
});

test('panel P1: frame resolving after Stop installs no image/receipt', async () => {
  const live = fakeStream('Notes');
  setup(() => Promise.resolve(live.stream));
  try {
    const { createScreenContextPanel } =
      await import('../src/workspace/screen-context-panel.js');
    const panel = createScreenContextPanel() as unknown as FakeEl;
    btn(panel, 'Start — pick a window/screen').click(); await flush();
    const video = byClass(panel, 'screen-context-video');
    video.videoWidth = 640; video.videoHeight = 480;
    btn(panel, 'Look at this frame').click(); // toBlob deferred
    assert.equal(blobCallbacks.length, 1);
    btn(panel, 'Stop (one tap)').click();
    blobCallbacks[0](new Blob(['synthetic'], { type: 'image/png' }));
    await flush();
    const img = byClass(panel, 'screen-context-frame');
    assert.equal(img.src, '', 'no screenshot installed after Stop');
    assert.equal(img.style.display, 'none');
    assert.equal(objectUrls, 0, 'no object URL created for the stale frame');
    assert.equal(byClass(panel, 'screen-context-receipt').hidden, true);
    assert.equal(byClass(panel, 'screen-context-receipt').textContent, '');
  } finally { teardown(); }
});

test('panel P1: file OCR after Stop shows no receipt; Stop clears inputs', async () => {
  setup(() => Promise.reject(new Error('no picker in this test')));
  try {
    const { createScreenContextPanel } =
      await import('../src/workspace/screen-context-panel.js');
    const panel = createScreenContextPanel() as unknown as FakeEl;
    const image = byLabel(panel, 'Pick a recipe or handwriting image to read on-device');
    image.files = [{ type: 'image/png', size: 1000 }];
    byLabel(panel, 'Element to find on screen').value = 'Export';
    byLabel(panel, 'Ask about this or it').value = 'what is this?';
    btn(panel, 'Read image (OCR/handwriting)').click(); // readiness deferred
    btn(panel, 'Stop (one tap)').click(); // revoke before it resolves
    await flush();
    assert.equal(byClass(panel, 'screen-context-receipt').hidden, true,
      'no OCR receipt after Stop');
    assert.equal(byClass(panel, 'screen-context-receipt').textContent, '');
    assert.equal(byClass(panel, 'screen-context-frame').src, '');
    assert.equal(byLabel(panel, 'Element to find on screen').value, '');
    assert.equal(byLabel(panel, 'Ask about this or it').value, '');
    assert.equal(image.value, '');
  } finally { teardown(); }
});

test('panel P1: Android scope is gated and labelled unverified', async () => {
  setup(() => Promise.reject(new Error('desktop picker unused')));
  const g = globalThis as Record<string, unknown>;
  let starts = 0;
  g.AnFAndroid = {
    screenCaptureStart: () => { starts++; },
    screenCaptureStop: () => {},
  };
  try {
    const { createScreenContextPanel } =
      await import('../src/workspace/screen-context-panel.js');
    const panel = createScreenContextPanel() as unknown as FakeEl;
    byLabel(panel, 'Target surface').value = 'window';
    btn(panel, 'Start — pick a window/screen').click(); await flush();
    assert.equal(starts, 0, 'window label cannot bind Android scope: gated');
    assert.match(panel.textContent, /scope cannot be verified/);
    byLabel(panel, 'Target surface').value = 'screen';
    btn(panel, 'Start — pick a window/screen').click(); await flush();
    assert.equal(starts, 1);
    const fire = g.anfScreenCaptureEvent as (json: string) => void;
    fire(JSON.stringify({ live: true })); await flush();
    assert.match(byClass(panel, 'screen-context-pill').textContent,
      /scope unverified, treat as whole screen/);
    assert.match(panel.textContent, /excluded apps cannot be kept out on Android/);
    btn(panel, 'Stop (one tap)').click();
    fire(JSON.stringify({ live: true })); await flush();
    assert.match(byClass(panel, 'screen-context-pill').textContent, /off \(stopped\)/,
      'stale Android event after Stop ignored');
  } finally { teardown(); }
});

test('panel P2: Stop clears target input; kept download named honestly', async () => {
  setup(() => Promise.reject(new Error('no picker in this test')));
  try {
    const { createScreenContextPanel } =
      await import('../src/workspace/screen-context-panel.js');
    const panel = createScreenContextPanel() as unknown as FakeEl;
    btn(panel, 'Try synthetic fixture').click();
    btn(panel, 'Export annotations (JSON)').click(); // explicit keep/export download
    byLabel(panel, 'Target app or window name').value = 'Notes';
    btn(panel, 'Stop (one tap)').click();
    assert.equal(byLabel(panel, 'Target app or window name').value, '',
      'target input cleared on Stop');
    const status = byClass(panel, 'screen-context-status').textContent;
    assert.match(status, /kept\/exported by download remains where you saved it/);
    assert.match(status, /Stop cannot delete that download/);
    assert.doesNotMatch(status, /Nothing was stored\./);
  } finally { teardown(); }
});

test('panel P2: Android frame size measured actual, never the fixture size', async () => {
  setup(() => Promise.reject(new Error('desktop picker unused')));
  const g = globalThis as Record<string, unknown>;
  g.AnFAndroid = {
    screenCaptureStart: () => {},
    screenCaptureStop: () => {},
    screenCaptureFrame: () => Buffer.from('synthetic-jpeg').toString('base64'),
  };
  g.createImageBitmap = async () => ({width: 1080, height: 2400, close() {}});
  try {
    const { createScreenContextPanel } =
      await import('../src/workspace/screen-context-panel.js');
    const panel = createScreenContextPanel() as unknown as FakeEl;
    byLabel(panel, 'Target surface').value = 'screen';
    btn(panel, 'Start — pick a window/screen').click(); await flush();
    (g.anfScreenCaptureEvent as (json: string) => void)(JSON.stringify({live: true}));
    await flush();
    btn(panel, 'Look at this frame').click(); await flush();
    const receipt = byClass(panel, 'screen-context-receipt').textContent;
    assert.match(receipt, /Frame: 1080×2400 \(measured/);
    assert.doesNotMatch(receipt, /800×500/, 'fixture size never claimed for Android');
    btn(panel, 'Stop (one tap)').click();
  } finally { delete g.createImageBitmap; teardown(); }
});

test('panel P2: unmeasurable Android frame labelled unknown', async () => {
  setup(() => Promise.reject(new Error('desktop picker unused')));
  const g = globalThis as Record<string, unknown>;
  g.AnFAndroid = {
    screenCaptureStart: () => {},
    screenCaptureStop: () => {},
    screenCaptureFrame: () => Buffer.from('synthetic-jpeg').toString('base64'),
  };
  g.createImageBitmap = async () => { throw new Error('cannot decode'); };
  try {
    const { createScreenContextPanel } =
      await import('../src/workspace/screen-context-panel.js');
    const panel = createScreenContextPanel() as unknown as FakeEl;
    byLabel(panel, 'Target surface').value = 'screen';
    btn(panel, 'Start — pick a window/screen').click(); await flush();
    (g.anfScreenCaptureEvent as (json: string) => void)(JSON.stringify({live: true}));
    await flush();
    btn(panel, 'Look at this frame').click(); await flush();
    const receipt = byClass(panel, 'screen-context-receipt').textContent;
    assert.match(receipt, /Frame size unknown/);
    assert.doesNotMatch(receipt, /800×500/);
    btn(panel, 'Stop (one tap)').click();
  } finally { delete g.createImageBitmap; teardown(); }
});
