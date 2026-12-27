import test from 'node:test';
import assert from 'node:assert/strict';
import {createKitchenPanel} from '../src/workspace/kitchen-panel.js';

// A small inert DOM/speech fixture: exercises actual panel event handlers,
// never opens a browser, microphone, native speech service or network.
class Element {
  children: Element[] = [];
  attrs = new Map<string, string>();
  listeners = new Map<string, ((e: {key?: string}) => void)[]>();
  text = '';
  value = '';
  open = true;
  isConnected = true;
  constructor(public tag: string) {}
  get textContent(): string { return this.text + this.children.map(c => c.textContent).join(''); }
  set textContent(text: string) { this.text = text; this.children = []; }
  setAttribute(k: string, v: string) { this.attrs.set(k, v); }
  append(...children: Element[]) { this.children.push(...children); }
  replaceChildren(...children: Element[]) { this.children = children; }
  addEventListener(name: string, handler: (e: {key?: string}) => void) {
    this.listeners.set(name, [...(this.listeners.get(name) ?? []), handler]);
  }
  emit(name: string, event: {key?: string} = {}) {
    for (const h of this.listeners.get(name) ?? []) h(event);
  }
  click() { this.emit('click'); }
  find(predicate: (element: Element) => boolean): Element | undefined {
    if (predicate(this)) return this;
    for (const c of this.children) {
      const found = c.find(predicate);
      if (found) return found;
    }
  }
}

type Voice = {lang: string; localService?: boolean};
class Utterance {
  voice: Voice | null = null;
  onerror: (() => void) | null = null;
  constructor(public text: string) {}
}

function fixture(voices: Voice[], Rec?: unknown) {
  const spoken: Utterance[] = [];
  const synth = {getVoices: () => voices, cancel() {}, speak: (u: Utterance) => spoken.push(u)};
  Object.assign(globalThis, {
    document: {
      createElement: (tag: string) => new Element(tag),
      createTextNode: (s: string) => { const e = new Element('#text'); e.text = s; return e; },
    },
    window: {speechSynthesis: synth, SpeechRecognition: Rec},
    speechSynthesis: synth,
    SpeechSynthesisUtterance: Utterance,
    localStorage: {getItem: () => null, setItem() {}},
  });
  const panel = createKitchenPanel() as unknown as Element;
  const button = (name: RegExp) => {
    const b = panel.find(e => e.tag === 'button' && name.test(e.textContent));
    assert.ok(b, String(name));
    return b;
  };
  const labelled = (name: string) => {
    const el = panel.find(e => e.attrs.get('aria-label') === name);
    assert.ok(el, name);
    return el;
  };
  const load = (text: string) => {
    labelled('Paste recipe text').value = text;
    button(/^Load recipe$/).click();
  };
  load('Synthetic fixture\nIngredients\n1 cup water\nSteps\nPrivate fixture first step.\nPrivate fixture second step.');
  const type = (value: string) => {
    const el = labelled('Kitchen command: next, back, repeat, timer');
    el.value = value;
    el.emit('keydown', {key: 'Enter'});
  };
  return {panel, button, load, type, spoken};
}

const remote = {lang: 'en-US', localService: false};
const unknown = {lang: 'en-US'};
const local = {lang: 'en-US', localService: true};
const flush = async () => { await Promise.resolve(); await Promise.resolve(); };

test('read button and typed repeat refuse remote, unknown and empty default voice lists', () => {
  for (const voices of [[remote], [unknown], []]) {
    const f = fixture(voices);
    f.button(/^Read aloud$/).click();
    f.type('repeat');
    assert.equal(f.spoken.length, 0, 'no pasted content sent even when a default service exists');
    assert.match(f.panel.textContent, /On-device read aloud is unavailable/);
    f.type('next');
    assert.match(f.panel.textContent, /STEP 2 OF 2/);
    f.button(/Back/).click();
    assert.match(f.panel.textContent, /STEP 1 OF 2/);
  }
});

test('explicit verified local synthesis is selected rather than the remote default', () => {
  const f = fixture([remote, unknown, local]);
  f.button(/^Read aloud$/).click();
  f.type('read');
  assert.deepEqual(f.spoken.map(u => [u.text, u.voice]), [
    ['Private fixture first step.', local], ['Private fixture first step.', local],
  ]);
  f.spoken[1].onerror?.();
  assert.match(f.panel.textContent, /On-device read aloud is unavailable/);
});

class FakeRecognition {
  static starts: FakeRecognition[] = [];
  static checked: unknown[] = [];
  static async available(options: unknown) {
    FakeRecognition.checked.push(options);
    return 'available';
  }
  lang = '';
  processLocally = false;
  onresult: ((event: {results: [{0: {transcript: string}}]}) => void) | null = null;
  onerror: (() => void) | null = null;
  onend: (() => void) | null = null;
  aborted = false;
  start() { FakeRecognition.starts.push(this); }
  abort() { this.aborted = true; }
}
const result = {results: [{0: {transcript: 'next'}}]} as {results: [{0: {transcript: string}}]};

test('recognition never starts when local availability or local-only support is missing', async () => {
  class LegacyRecognition {
    static async available() { return 'available'; }
    lang = '';
    onresult = null; onerror = null;
    start() { assert.fail('unverified recognition must not start'); }
    abort() {}
  }
  class Unavailable extends FakeRecognition {
    static async available() { return 'downloadable'; }
    static async install() { assert.fail('local language packs must not be installed'); }
  }
  class NoAvailability extends FakeRecognition {
    static available = undefined as unknown as typeof FakeRecognition.available;
  }
  class IgnoredLocalFlag {
    static async available() { return 'available'; }
    lang = '';
    get processLocally() { return false; }
    set processLocally(_v: boolean) {}
    start() { assert.fail('ignored local-only flag must not start'); }
    abort() {}
  }
  for (const Rec of [undefined, LegacyRecognition, Unavailable, NoAvailability, IgnoredLocalFlag]) {
    FakeRecognition.starts.length = 0;
    const f = fixture([remote], Rec);
    f.button(/voice step/i).click();
    await flush();
    assert.equal(FakeRecognition.starts.length, 0);
    assert.match(f.panel.textContent, /On-device voice input is unavailable/);
    f.type('next');
    assert.match(f.panel.textContent, /STEP 2 OF 2/);
  }
});

test('available local recognizer starts explicitly local; stale results cannot change a new recipe or step', async () => {
  FakeRecognition.starts.length = 0;
  FakeRecognition.checked.length = 0;
  const f = fixture([local], FakeRecognition);
  f.button(/voice step/i).click();
  await flush();
  assert.deepEqual(FakeRecognition.checked, [{langs: ['en-US'], processLocally: true}]);
  const first = FakeRecognition.starts[0];
  assert.equal(first.processLocally, true);
  const oldCallback = first.onresult!;
  f.load('Another fixture\nIngredients\n1 cup water\nSteps\nNew first.\nNew second.');
  assert.equal(first.aborted, true);
  oldCallback(result);
  assert.match(f.panel.textContent, /STEP 1 OF 2/);

  f.button(/voice step/i).click();
  await flush();
  const second = FakeRecognition.starts[1];
  assert.equal(second.processLocally, true);
  const callback = second.onresult!;
  callback(result);
  assert.equal(second.aborted, true);
  assert.match(f.panel.textContent, /STEP 2 OF 2/);
  f.type('back');
  callback(result);
  assert.match(f.panel.textContent, /STEP 1 OF 2/);
});

test('waiting for local availability cannot start after a step change or panel close', async () => {
  let resolve!: (answer: string) => void;
  class Delayed extends FakeRecognition {
    static available() { return new Promise<string>((done) => { resolve = done; }); }
  }
  FakeRecognition.starts.length = 0;
  const f = fixture([], Delayed);
  f.button(/voice step/i).click();
  f.type('next');
  resolve('available');
  await flush();
  assert.equal(FakeRecognition.starts.length, 0);
  f.button(/voice step/i).click();
  f.panel.open = false;
  f.panel.emit('toggle');
  resolve('available');
  await flush();
  assert.equal(FakeRecognition.starts.length, 0);
});


test('closing the panel aborts active recognition and fences its late result', async () => {
  FakeRecognition.starts.length = 0;
  const f = fixture([], FakeRecognition);
  f.button(/voice step/i).click();
  await flush();
  const rec = FakeRecognition.starts[0];
  const callback = rec.onresult!;
  f.panel.open = false;
  f.panel.emit('toggle');
  assert.equal(rec.aborted, true);
  callback(result);
  assert.match(f.panel.textContent, /STEP 1 OF 2/);
});
