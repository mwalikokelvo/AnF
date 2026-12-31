import test from 'node:test';
import assert from 'node:assert/strict';
import {createOfflineJourneysPanel} from '../src/workspace/offline-journeys-panel.js';

class El {
  children: El[] = [];
  attrs = new Map<string, string>();
  events = new Map<string, (() => void)[]>();
  textContent = '';
  className = '';
  value = '';
  checked = false;
  readonly tag: string;
  constructor(tag: string) { this.tag = tag; }
  append(...children: El[]) {
    this.children.push(...children);
    if (this.tag === 'select' && !this.value) this.value = children[0]?.value ?? '';
  }
  replaceChildren(...children: El[]) { this.children = []; this.append(...children); }
  setAttribute(k: string, v: string) {
    this.attrs.set(k, v);
    if (k === 'value') this.value = v;
  }
  addEventListener(name: string, fn: () => void) {
    this.events.set(name, [...(this.events.get(name) ?? []), fn]);
  }
  fire(name: string) { for (const fn of this.events.get(name) ?? []) fn(); }
  click() { this.fire('click'); }
}

class FakeUtterance {
  voice: {name: string; lang: string; localService?: boolean} | null = null;
  lang = '';
  onstart?: () => void;
  onend?: () => void;
  onerror?: () => void;
  readonly text: string;
  constructor(text: string) { this.text = text; }
}

function fixture(run: (f: {
  input: El; direction: El; translate: El; speak: El; out: El;
  spoken: FakeUtterance[]; voices: FakeUtterance['voice'][];
  cancels: () => number; busy: {speaking: boolean; pending: boolean};
}) => void) {
  const originals = new Map<string, PropertyDescriptor | undefined>();
  const replace = (key: string, value: unknown) => {
    originals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, {value, configurable: true, writable: true});
  };
  const spoken: FakeUtterance[] = [];
  const voices: FakeUtterance['voice'][] = [];
  let cancels = 0;
  const busy = {speaking: false, pending: false};
  replace('document', {
    createElement: (tag: string) => new El(tag),
    createTextNode: (text: string) => Object.assign(new El('#text'), {textContent: text}),
  });
  replace('localStorage', {getItem: () => null, setItem: () => { throw new Error('no test writes'); }});
  replace('SpeechSynthesisUtterance', FakeUtterance);
  replace('window', {speechSynthesis: {
    get speaking() { return busy.speaking; },
    get pending() { return busy.pending; },
    getVoices: () => voices,
    speak: (u: FakeUtterance) => { spoken.push(u); },
    cancel: () => { cancels++; },
  }});
  try {
    const root = createOfflineJourneysPanel() as unknown as El;
    const find = (p: (e: El) => boolean, e = root): El | undefined =>
      p(e) ? e : e.children.map((c) => find(p, c)).find(Boolean);
    const label = (name: string) => find((e) => e.attrs.get('aria-label') === name)!;
    run({
      input: label('Phrase to translate offline'),
      direction: label('Translate direction'),
      translate: find((e) => e.textContent === 'Translate offline')!,
      speak: find((e) => e.textContent === 'Speak translation')!,
      out: find((e) => e.className.includes('offline-translate-out'))!,
      spoken, voices, cancels: () => cancels, busy,
    });
  } finally {
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
}

test('offline translation refuses raw, unknown, stale or changed-direction input', () => fixture((f) => {
  f.voices.push({name: 'Local ES', lang: 'es-ES', localService: true});
  f.input.value = 'hello';
  f.speak.click();
  assert.equal(f.spoken.length, 0);
  f.translate.click();
  f.input.value = 'good morning'; f.input.fire('input');
  f.input.value = 'hello'; f.input.fire('input');
  f.speak.click();
  assert.equal(f.spoken.length, 0, 'ABA edit requires a fresh translation');
  f.translate.click();
  f.direction.value = 'en'; f.direction.fire('change');
  f.direction.value = 'es'; f.direction.fire('change');
  f.speak.click();
  assert.equal(f.spoken.length, 0);
  f.input.value = 'unknown phrase xxyyzz'; f.translate.click(); f.speak.click();
  assert.equal(f.spoken.length, 0);
}));

test('offline translation selects an explicitly local exact-locale voice, no fallback', () => fixture((f) => {
  f.input.value = 'hello'; f.translate.click();
  f.voices.push({name: 'Cloud', lang: 'es-ES', localService: false},
    {name: 'Unknown', lang: 'es-ES'}, {name: 'Other locale', lang: 'es-MX', localService: true});
  f.speak.click();
  assert.equal(f.spoken.length, 0);
  assert.match(f.out.textContent, /hola.*nothing was requested/i);
  const local = {name: 'Local ES', lang: 'es-ES', localService: true};
  f.voices.push(local);
  f.speak.click();
  assert.equal(f.spoken.length, 1);
  assert.equal(f.spoken[0].text, 'hola');
  assert.equal(f.spoken[0].voice, local);
  assert.match(f.out.textContent, /not yet verified/i);
  f.spoken[0].onerror?.();
  assert.match(f.out.textContent, /failed.*no fallback/i);
}));

test('offline translation never cancels shared speech and ignores stale callbacks', () => fixture((f) => {
  f.voices.push({name: 'Local ES', lang: 'es-ES', localService: true});
  f.input.value = 'hello'; f.translate.click();
  f.busy.speaking = true; f.speak.click();
  f.busy.speaking = false; f.busy.pending = true; f.speak.click();
  assert.equal(f.spoken.length, 0, 'unrelated speech is not preempted');
  f.busy.pending = false; f.speak.click();
  const old = f.spoken[0];
  f.busy.pending = true; // other feature queues speech after ours
  f.input.value = 'good morning'; f.input.fire('input');
  assert.equal(f.cancels(), 0);
  assert.match(f.out.textContent, /previously requested local voice may finish/i);
  const afterEdit = f.out.textContent;
  old.onstart?.();
  assert.equal(f.out.textContent, afterEdit);
  f.translate.click(); f.speak.click();
  assert.equal(f.spoken.length, 1, 'own request still outstanding');
  const waiting = f.out.textContent;
  old.onend?.(); old.onerror?.();
  assert.equal(f.out.textContent, waiting, 'late receipt cannot restore old status');
  f.speak.click();
  assert.equal(f.spoken.length, 1, 'unrelated queue still pending');
  f.busy.pending = false;
  f.speak.click();
  assert.equal(f.spoken[1].text, 'buenos días');
  old.onend?.();
  assert.match(f.out.textContent, /buenos días.*not yet verified/i);
  f.spoken[1].onstart?.();
  assert.match(f.out.textContent, /started.*not independently verified/i);
  assert.equal(f.cancels(), 0);
}));

test('offline rough translation remains labelled; English requires local English locale', () => fixture((f) => {
  f.input.value = 'good water';
  f.voices.push({name: 'Local ES', lang: 'es-ES', localService: true});
  f.translate.click(); f.speak.click();
  assert.equal(f.spoken[0].text, 'bueno agua');
  assert.match(f.out.textContent, /grammar will be rough/i);
  f.spoken[0].onend?.();
  f.direction.value = 'en';
  f.speak.click();
  assert.equal(f.spoken.length, 1, 'programmatic direction change also invalidates');
  f.input.value = 'hola'; f.translate.click(); f.speak.click();
  assert.equal(f.spoken.length, 1);
  f.voices.push({name: 'Local EN', lang: 'en-US', localService: true});
  f.speak.click();
  assert.equal(f.spoken[1].text, 'hello');
  assert.equal(f.spoken[1].voice?.lang, 'en-US');
}));

test('offline edited ABA request needs fresh translation after old request ends', () => fixture((f) => {
  f.voices.push({name: 'Local ES', lang: 'es-ES', localService: true});
  f.input.value = 'hello'; f.translate.click(); f.speak.click();
  f.input.value = 'good morning'; f.input.fire('input');
  f.input.value = 'hello'; f.input.fire('input');
  f.spoken[0].onend?.();
  f.speak.click();
  assert.equal(f.spoken.length, 1);
  f.translate.click(); f.speak.click();
  assert.equal(f.spoken.length, 2);
  assert.equal(f.cancels(), 0);
}));
