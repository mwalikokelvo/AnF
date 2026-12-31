import test from 'node:test';
import assert from 'node:assert/strict';
import {createKitchenPanel} from '../src/workspace/kitchen-panel.js';

// Inert actual panel DOM with a deterministic fake clock; no real alarms/audio.
class El {
  tag: string;
  attrs: Record<string, string> = {};
  className = '';
  text = '';
  value = '';
  children: El[] = [];
  events: Record<string, Array<(e: {key?: string}) => void>> = {};
  open = true;
  isConnected = true;
  constructor(tag: string) { this.tag = tag; }
  setAttribute(k: string, v: string) { this.attrs[k] = v; }
  get textContent(): string { return this.text + this.children.map(c => c.textContent).join(''); }
  set textContent(v: string) { this.text = v; this.children = []; }
  append(...xs: El[]) { this.children.push(...xs); }
  replaceChildren(...xs: El[]) { this.children = xs; }
  addEventListener(n: string, f: (e: {key?: string}) => void) { (this.events[n] ??= []).push(f); }
  emit(n: string, e: {key?: string} = {}) { for (const f of this.events[n] ?? []) f(e); }
  click() { this.emit('click'); }
  all(): El[] { return [this, ...this.children.flatMap(c => c.all())]; }
  querySelectorAll(q: string) { return this.all().filter(e => q === '.kitchen-timer' && e.className === 'kitchen-timer'); }
  querySelector(q: string) {
    if (q !== '.kitchen-step .row button') return null;
    const step = this.all().find(e => e.className === 'kitchen-step');
    const row = step?.all().find(e => e.className === 'row');
    return row?.all().find(e => e.tag === 'button') ?? null;
  }
}
function fixture() {
  let now = 1000, serial = 0;
  const ticks = new Map<number, () => void>();
  const originals = new Map<string, PropertyDescriptor | undefined>();
  function set(k: string, v: unknown) {
    originals.set(k, Object.getOwnPropertyDescriptor(globalThis, k));
    Object.defineProperty(globalThis, k, {configurable: true, value: v, writable: true});
  }
  const oldNow = Date.now;
  const docEvents: Record<string, ((e: any) => void)[]> = {};
  set('document', {createElement: (t: string) => new El(t),
    createTextNode: (t: string) => Object.assign(new El('#text'), {text: t}),
    addEventListener: (n: string, f: (e: any) => void) => { (docEvents[n] ??= []).push(f); },
    removeEventListener: (n: string, f: (e: any) => void) => {
      docEvents[n] = (docEvents[n] ?? []).filter((g) => g !== f); }});
  set('window', {});
  set('localStorage', {getItem: () => null, setItem() {}});
  set('speechSynthesis', {speak() {}, cancel() {}, getVoices: () => []});
  set('SpeechSynthesisUtterance', class { constructor(_text: string) {} });
  set('setInterval', (f: () => void) => { ticks.set(++serial, f); return serial; });
  set('clearInterval', (id: number) => ticks.delete(id));
  Date.now = () => now;
  const panel = createKitchenPanel() as unknown as El;
  const button = (text: string, i = 0) => {
    const el = panel.all().filter(e => e.tag === 'button' && e.textContent === text)[i]; assert.ok(el, text); return el;
  };
  const aria = (v: string) => { const e = panel.all().find(e => e.attrs['aria-label'] === v); assert.ok(e, v); return e; };
  const load = (steps: string) => { aria('Paste recipe text').value = 'Synthetic\nIngredients\n1 cup water\nSteps\n' + steps; button('Load recipe').click(); };
  const type = (value: string) => { const e = aria('Kitchen command: next, back, repeat, timer');e.value = value;e.emit('keydown', {key: 'Enter'}); };
  const advance = (ms: number) => { now += ms; for (const f of [...ticks.values()]) f(); };
  const labels = () => panel.querySelectorAll('.kitchen-timer').map(e => e.textContent);
  const restore = () => { Date.now = oldNow; for (const [k,d] of originals) { if (d) Object.defineProperty(globalThis,k,d); else Reflect.deleteProperty(globalThis,k); } };
  return {panel,button,load,type,advance,labels,ticks,restore};
}
test('new recipe resets previous duration and running timer', () => {
  const f=fixture(); try {
    f.load('Wait for 10 seconds.'); f.button('Start timer').click(); f.advance(1000);
    f.load('Wait for 60 seconds.'); assert.match(f.labels()[0],/1:00/); assert.equal(f.ticks.size,0);
  } finally { f.restore(); }
});
test('timer command on untimed step never navigates', () => {
  const f=fixture(); try {
    f.load('Wait for 10 seconds.\nUntimed step.'); f.type('next'); f.type('timer'); assert.match(f.panel.textContent,/STEP 2 OF 2/);
  } finally { f.restore(); }
});
test('timer tick updates every currently displayed timer after navigation', () => {
  const f=fixture(); try {
    f.load('Wait for 10 seconds.\nWait for 30 seconds and 60 seconds.'); f.button('Start timer').click(); f.type('next');
    f.button('Start timer').click(); f.button('Start timer').click(); f.advance(2000);
    assert.match(f.labels()[0],/0:28/); assert.match(f.labels()[1],/0:58/);
  } finally { f.restore(); }
});
test('completed timer restarts with original duration', () => {
  const f=fixture(); try {
    f.load('Wait for 5 seconds.'); f.button('Start timer').click(); f.advance(5000);
    assert.match(f.labels()[0],/0:00/); f.button('Restart timer').click();
    f.advance(1000); assert.match(f.labels()[0],/0:04/);
  } finally { f.restore(); }
});
