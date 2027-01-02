import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  COMPANION_CAPTIONS, gazeOffset, isSecretField, moodForField, poseFor,
} from '../src/workspace/reactive-companion.js';

describe('reactive onboarding companion', () => {
  it('looks away for password and secret fields, by type, autocomplete or label', () => {
    assert.equal(isSecretField({type: 'password'}), true);
    assert.equal(isSecretField({type: 'text', autocomplete: 'current-password'}), true);
    assert.equal(isSecretField({type: 'text', autocomplete: 'one-time-code'}), true);
    assert.equal(isSecretField({type: 'text', ariaLabel: 'Secret access key'}), true);
    assert.equal(isSecretField({type: 'text', ariaLabel: 'Access key ID'}), true);
    assert.equal(isSecretField({type: 'text', name: 'api_key'}), true);
    assert.equal(isSecretField({type: 'text', ariaLabel: 'Backup passphrase'}), true);
  });

  it('watches ordinary fields: email, username, bucket, endpoint', () => {
    for (const ariaLabel of ['Email', 'Username', 'Bucket name', 'S3 endpoint URL', 'Region', 'Device name']) {
      assert.equal(isSecretField({type: 'text', ariaLabel}), false, ariaLabel);
    }
    assert.equal(isSecretField({type: 'email', autocomplete: 'email'}), false);
    assert.equal(isSecretField({type: 'checkbox'}), false);
  });

  it('secret focus triggers look-away even while typing; typing leans in otherwise', () => {
    assert.equal(moodForField({type: 'password'}, true), 'secret');
    assert.equal(moodForField({type: 'password'}, false), 'secret');
    assert.equal(moodForField({type: 'text', ariaLabel: 'Bucket name'}, true), 'typing');
    assert.equal(moodForField({type: 'text', ariaLabel: 'Bucket name'}, false), 'attentive');
    assert.equal(moodForField(undefined, true), 'idle');
  });

  it('reduced motion renders still, keeping the secret look-away pose unanimated', () => {
    assert.deepEqual(poseFor('typing', true), {rendered: 'still', lookAway: false, animated: false});
    assert.deepEqual(poseFor('secret', true), {rendered: 'still', lookAway: true, animated: false});
    assert.deepEqual(poseFor('secret', false), {rendered: 'secret', lookAway: true, animated: true});
    assert.deepEqual(poseFor('idle', false), {rendered: 'idle', lookAway: false, animated: true});
  });

  it('gaze follows the pointer and is clamped inside the face', () => {
    assert.deepEqual(gazeOffset(0, 0), {x: 0, y: 0});
    const near = gazeOffset(24, 0);
    assert.ok(near.x > 0 && near.x < 3);
    const far = gazeOffset(10000, 10000);
    assert.ok(Math.hypot(far.x, far.y) <= 3.001);
    assert.deepEqual(gazeOffset(Number.NaN, 5), {x: 0, y: 0});
  });

  it('captions name the privacy signal plainly', () => {
    assert.match(COMPANION_CAPTIONS.secret, /Not looking/);
    assert.match(COMPANION_CAPTIONS.success, /worked/);
  });

  it('never reads a field value, and is wired into real surfaces', () => {
    const src = readFileSync(new URL('../src/workspace/reactive-companion.ts', import.meta.url), 'utf8');
    assert.doesNotMatch(src, /\.value\b/, 'companion must not read field values');
    assert.doesNotMatch(src, /fetch\(|XMLHttpRequest|WebSocket/, 'companion is local only');
    const firstRun = readFileSync(new URL('../src/workspace/first-run-setup.ts', import.meta.url), 'utf8');
    assert.match(firstRun, /createReactiveCompanion\(\)/);
    assert.match(firstRun, /companion\.watch\(card\)/);
    const cloud = readFileSync(new URL('../src/workspace/cloud-backup-panel.ts', import.meta.url), 'utf8');
    assert.match(cloud, /createReactiveCompanion\(\)/);
    assert.match(cloud, /companion\.watch\(root\)/);
    const css = readFileSync(new URL('../src/workspace/reactive-companion.css', import.meta.url), 'utf8');
    assert.match(css, /prefers-reduced-motion:reduce/);
    assert.match(css, /data-look-away="true"/);
  });
});

// --- Settle-timer race regressions (review FAIL on PR #675) ---
// A pending settle (typing->attentive, success/error->idle) must never
// clobber a newer mood — above all the secret look-away.
import {mock} from 'node:test';
import {createReactiveCompanion} from '../src/workspace/reactive-companion.js';

class FakeEl {
  children: FakeEl[] = [];
  attrs = new Map<string, string>();
  listeners = new Map<string, ((e: unknown) => void)[]>();
  dataset: Record<string, string> = {};
  className = '';
  id = '';
  type = '';
  text = '';
  innerHTML = '';
  style = {setProperty() {}};
  classList = {
    set: new Set<string>(),
    add(c: string) { this.set.add(c); },
    toggle(c: string, on?: boolean) { if (on) this.set.add(c); else this.set.delete(c); },
    contains(c: string) { return this.set.has(c); },
  };
  constructor(public tagName: string) {}
  get textContent(): string { return this.text + this.children.map(c => c.textContent).join(''); }
  set textContent(t: string) { this.text = t; this.children = []; }
  setAttribute(k: string, v: string) { this.attrs.set(k, v); if (k === 'id') this.id = v; }
  getAttribute(k: string) { return this.attrs.get(k) ?? null; }
  append(...kids: FakeEl[]) { this.children.push(...kids); }
  addEventListener(name: string, fn: (e: unknown) => void) {
    this.listeners.set(name, [...(this.listeners.get(name) ?? []), fn]);
  }
  removeEventListener(name: string, fn: (e: unknown) => void) {
    this.listeners.set(name, (this.listeners.get(name) ?? []).filter(f => f !== fn));
  }
  emit(name: string, event: unknown) { for (const f of this.listeners.get(name) ?? []) f(event); }
  contains(node: unknown): boolean {
    return this.children.some(c => c === node || c.contains(node));
  }
  getBoundingClientRect() { return {left: 0, top: 0, width: 72, height: 72}; }
  remove() {}
}

function companionFixture() {
  Object.assign(globalThis, {
    HTMLElement: FakeEl,
    document: {
      createElement: (tag: string) => new FakeEl(tag.toUpperCase()),
      createTextNode: (s: string) => { const e = new FakeEl('#text'); e.text = s; return e; },
    },
  });
  const companion = createReactiveCompanion({reducedMotion: false});
  const scope = new FakeEl('FORM');
  const ordinary = new FakeEl('INPUT'); ordinary.type = 'text';
  ordinary.setAttribute('aria-label', 'Bucket name');
  const secret = new FakeEl('INPUT'); secret.type = 'password';
  secret.setAttribute('aria-label', 'Secret access key');
  scope.append(ordinary, secret);
  companion.watch(scope as unknown as HTMLElement);
  return {companion, scope, ordinary, secret};
}

describe('reactive companion settle timer', () => {
  it('rapid ordinary typing -> secret field: pending settle never clobbers look-away', () => {
    mock.timers.enable({apis: ['setTimeout']});
    try {
      const {companion, scope, ordinary, secret} = companionFixture();
      scope.emit('input', {target: ordinary});
      assert.equal(companion.mood(), 'typing');
      scope.emit('focusin', {target: secret});
      assert.equal(companion.mood(), 'secret');
      mock.timers.tick(10_000);
      assert.equal(companion.mood(), 'secret', 'stale typing settle must not fire');
      assert.equal((companion.root as unknown as FakeEl).dataset.lookAway, 'true');
    } finally { mock.timers.reset(); }
  });

  it('error -> secret field: pending idle settle never clobbers look-away', () => {
    mock.timers.enable({apis: ['setTimeout']});
    try {
      const {companion, scope, secret} = companionFixture();
      companion.setMood('error');
      assert.equal(companion.mood(), 'error');
      scope.emit('focusin', {target: secret});
      assert.equal(companion.mood(), 'secret');
      mock.timers.tick(10_000);
      assert.equal(companion.mood(), 'secret', 'stale error settle must not fire');
      assert.equal((companion.root as unknown as FakeEl).dataset.lookAway, 'true');
    } finally { mock.timers.reset(); }
  });

  it('settle still fires when nothing newer happens', () => {
    mock.timers.enable({apis: ['setTimeout']});
    try {
      const {companion, scope, ordinary} = companionFixture();
      scope.emit('input', {target: ordinary});
      mock.timers.tick(1_200);
      assert.equal(companion.mood(), 'attentive');
      companion.setMood('success');
      mock.timers.tick(2_700);
      assert.equal(companion.mood(), 'idle');
    } finally { mock.timers.reset(); }
  });
});

describe('reactive companion reduced-motion tracking', () => {
  it('tracks prefers-reduced-motion live, not sampled once', () => {
    companionFixture(); // installs fake document/HTMLElement
    let listener: ((e: {matches: boolean}) => void) | undefined;
    const query = {
      matches: false,
      addEventListener: (_: string, fn: (e: {matches: boolean}) => void) => { listener = fn; },
      removeEventListener: (_: string, fn: (e: {matches: boolean}) => void) => { if (listener === fn) listener = undefined; },
    };
    Object.assign(globalThis, {matchMedia: () => query});
    const companion = createReactiveCompanion();
    const root = companion.root as unknown as FakeEl;
    companion.setMood('typing');
    assert.equal(root.dataset.mood, 'typing');
    listener?.({matches: true});
    assert.equal(root.dataset.mood, 'still', 'OS toggle mid-session stills the companion');
    listener?.({matches: false});
    assert.equal(root.dataset.mood, 'typing');
    companion.destroy();
    assert.equal(listener, undefined, 'destroy unsubscribes the motion listener');
  });
});
