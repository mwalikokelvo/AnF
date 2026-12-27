import test from 'node:test';
import assert from 'node:assert/strict';
import {buildSignalExport, detectStuck, emptyStuckState, startStuckSignal, STUCK_COOLDOWN_MS, type SignalStorage, type StuckEvent} from '../src/workspace/stuck-signal.js';

const now = 1_700_000_000_000;
const ev = (kind: StuckEvent['kind'], agoMs: number, key?: string): StuckEvent => ({kind, at: now - agoMs, key});

test('each detector fires at its threshold with fact, labelled guess and choices', () => {
  const wake = detectStuck([ev('wake-miss', 1000), ev('wake-miss', 2000), ev('wake-miss', 3000)], now);
  assert.equal(wake?.kind, 'wake-miss');
  assert.match(wake!.fact, /missed 3 times/);
  assert.ok(wake!.guess.length > 0 && wake!.choices.length >= 3);

  const repeat = detectStuck([ev('command-repeat', 1, 'open notes'), ev('command-repeat', 2, 'open notes'), ev('command-repeat', 3, 'open notes')], now);
  assert.equal(repeat?.kind, 'command-repeat');

  const rage = detectStuck(Array.from({length: 5}, (_, i) => ev('rage-click', i * 200, 'Save')), now);
  assert.equal(rage?.kind, 'rage-click');
  assert.equal(rage?.count, 5);

  const setup = detectStuck([ev('setup-abandoned', 1000), ev('setup-abandoned', 2000)], now);
  assert.equal(setup?.kind, 'setup-abandoned');
});

test('below threshold, stale events and different commands stay quiet', () => {
  assert.equal(detectStuck([ev('wake-miss', 1), ev('wake-miss', 2)], now), null);
  assert.equal(detectStuck([ev('wake-miss', 11 * 60 * 1000), ev('wake-miss', 12 * 60 * 1000), ev('wake-miss', 13 * 60 * 1000)], now), null);
  assert.equal(detectStuck([ev('command-repeat', 1, 'a'), ev('command-repeat', 2, 'b'), ev('command-repeat', 3, 'c')], now), null);
  assert.equal(detectStuck(['Home', 'Chat', 'Music', 'Audio', 'Settings'].map((k, i) => ev('rage-click', i * 100, k)), now), null);
});

test('productive repeats never count as stuck', () => {
  const events = ['Volume up', 'Shuffle queue', 'Next track', 'Play', 'Pause'].flatMap(label =>
    Array.from({length: 6}, (_, i) => ev('rage-click', i * 100, label)));
  assert.equal(detectStuck(events, now), null);
  const commands = Array.from({length: 5}, (_, i) => ev('command-repeat', i, 'shuffle'));
  assert.equal(detectStuck(commands, now), null);
});

test('dismissed moment stays quiet through its cooldown', () => {
  const state = emptyStuckState();
  state.dismissedUntil['wake-miss'] = now + 1000;
  assert.equal(detectStuck([ev('wake-miss', 1), ev('wake-miss', 2), ev('wake-miss', 3)], now, state), null);
});

test('export is allowlisted: cause, count, correction, version — no heard text or notes', () => {
  const state = emptyStuckState();
  state.counts['wake-miss'] = 2;
  state.corrections['wake-miss'] = 'Noisy room';
  const poisoned = {version: '0.1.67', state, exportedAt: now, heardText: 'secret words', notes: 'private note'} as never;
  const text = buildSignalExport(poisoned);
  const parsed = JSON.parse(text);
  assert.equal(parsed.format, 'anf-signal-export/1');
  assert.equal(parsed.version, '0.1.67');
  assert.deepEqual(parsed.signals, [{kind: 'wake-miss', count: 2, correction: 'Noisy room'}]);
  assert.ok(!text.includes('secret words') && !text.includes('private note'));
  assert.deepEqual(Object.keys(parsed).sort(), ['exportedAt', 'format', 'signals', 'unverified', 'version']);
});

// Small DOM fixture for the production capture listener and rendered controls.
class FixtureElement {
  className = '';
  textContent = '';
  parent: FixtureElement | null = null;
  children: FixtureElement[] = [];
  private attrs = new Map<string, string>();
  private listeners = new Map<string, EventListener>();

  constructor(readonly tagName: string) {}
  setAttribute(k: string, v: string) { this.attrs.set(k, v); }
  getAttribute(k: string) { return this.attrs.get(k) ?? null; }
  append(child: FixtureElement) { child.parent = this; this.children.push(child); }
  remove() {
    if (this.parent) this.parent.children = this.parent.children.filter(child => child !== this);
    this.parent = null;
  }
  closest(selector: string): FixtureElement | null {
    const matches = selector === '.stuck-ask' ? this.className === 'stuck-ask' : this.tagName === 'button';
    return matches ? this : this.parent?.closest(selector) ?? null;
  }
  querySelector(selector: string) {
    assert.equal(selector, '.stuck-ask');
    return this.children.find(child => child.className === 'stuck-ask') ?? null;
  }
  addEventListener(type: string, listener: EventListener) { this.listeners.set(type, listener); }
  removeEventListener(type: string) { this.listeners.delete(type); }
  click() {
    const event = {target: this} as unknown as Event;
    const ancestors: FixtureElement[] = [];
    for (let el = this.parent; el; el = el.parent) ancestors.unshift(el);
    for (const el of ancestors) el.listeners.get('click')?.(event);
    this.listeners.get('click')?.(event);
  }
}

function clickFixture(storage: SignalStorage | null) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', {
    configurable: true, value: {createElement: (tag: string) => new FixtureElement(tag)},
  });
  const root = new FixtureElement('main');
  const stop = startStuckSignal(root as unknown as HTMLElement, storage);
  function button(label: string) {
    const el = new FixtureElement('button');
    el.textContent = label;
    root.append(el);
    return el;
  }
  function close() {
    stop();
    if (original) Object.defineProperty(globalThis, 'document', original);
    else Reflect.deleteProperty(globalThis, 'document');
  }
  return {root, button, close, ask: () => root.querySelector('.stuck-ask')};
}

const repeatClick = (el: FixtureElement, times: number) => {
  for (let i = 0; i < times; i++) el.click();
};
const askAction = (ask: FixtureElement, label: string) => {
  const action = ask.children[1].children.find(button => button.textContent === label);
  assert.ok(action);
  action.click();
};

test('the live click listener separates identical labels and excludes productive controls', (t) => {
  t.mock.method(Date, 'now', () => now);
  const fx = clickFixture(null);
  try {
    for (let i = 0; i < 5; i++) fx.button('Remove').click();
    assert.equal(fx.ask(), null);
    repeatClick(fx.button('Next track'), 6);
    assert.equal(fx.ask(), null);
    const save = fx.button('Save');
    repeatClick(save, 4);
    assert.equal(fx.ask(), null);
    save.click();
    const ask = fx.ask();
    assert.ok(ask);
    assert.match(ask.children[0].textContent, /tapped 5 times/);
    askAction(ask, 'Dismiss');
    repeatClick(save, 6);
    assert.equal(fx.ask(), null);
  } finally {
    fx.close();
  }
});

test('a read or write failure cannot repeat a dismissed or answered question', (t) => {
  t.mock.method(Date, 'now', () => now);
  for (const [getItem, choice] of [
    [() => { throw new Error('storage read denied'); }, 'Dismiss'],
    [() => null, 'Did nothing'],
  ] as const) {
    const storage = {getItem, setItem() { throw new Error('storage write denied'); }};
    const fx = clickFixture(storage);
    try {
      const save = fx.button('Save');
      repeatClick(save, 5);
      const ask = fx.ask();
      assert.ok(ask);
      askAction(ask, choice);
      repeatClick(save, 6);
      assert.equal(fx.ask(), null);
    } finally {
      fx.close();
    }
  }
});

test('normal storage keeps the cooldown and correction without persisting click text', (t) => {
  t.mock.method(Date, 'now', () => now);
  let saved: string | null = null;
  const store = (): SignalStorage => ({
    getItem: () => saved, setItem: (_key, value) => { saved = value; },
  });
  const fx = clickFixture(store());
  try {
    repeatClick(fx.button('Fixture title should not be stored'), 5);
    const ask = fx.ask();
    assert.ok(ask);
    askAction(ask, 'Did nothing');
    assert.ok(saved);
    assert.deepEqual(JSON.parse(saved), {
      counts: {'rage-click': 1},
      corrections: {'rage-click': 'Did nothing'},
      dismissedUntil: {'rage-click': now + STUCK_COOLDOWN_MS},
    });
  } finally {
    fx.close();
  }
  const reopened = clickFixture(store());
  try {
    repeatClick(reopened.button('Save'), 6);
    assert.equal(reopened.ask(), null);
  } finally {
    reopened.close();
  }
});
