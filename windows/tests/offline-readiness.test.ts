import test from 'node:test';
import assert from 'node:assert/strict';
import { createOfflineReadinessPanel } from '../src/workspace/offline-readiness-panel.js';
import {
  FIXED_KIT_GB, KNOWLEDGE_TIERS, PILLARS, emptyReadiness, isStale,
  loadReadiness, normalizeReadiness, planKit, renderKitText,
  saveReadiness, summarize, type ReadinessState, type ReadinessStore,
} from '../../shared/domain/offline-readiness.js';

function mapStore(): ReadinessStore & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
}

test('kit has the five offline pillars plus power', () => {
  assert.deepEqual(PILLARS.map((p) => p.id),
    ['knowledge', 'ai', 'maps', 'translate', 'mesh', 'power']);
  for (const p of PILLARS) assert.ok(p.steps.length >= 2, p.id);
});

test('planner picks the largest tier that fits with headroom', () => {
  assert.equal(planKit(200).tier?.id, 'all-maxi');       // 119 fits
  assert.equal(planKit(64).tier?.id, 'all-nopic');       // 49 fits, 119 does not
  assert.equal(planKit(32).tier?.id, 'all-mini');        // 13 fits
  assert.equal(planKit(16).tier?.id, 'top-maxi');        // 6.5 fits
  assert.equal(planKit(8).tier?.id, 'medicine-maxi');    // 1.7 fits
  const plan = planKit(32);
  assert.ok(plan.totalGb + plan.headroomGb <= 32, 'never fills the device');
  assert.ok(Math.abs(plan.fixedKitGb - FIXED_KIT_GB) < 1e-9);
});

test('planner is honest when nothing fits and on bad input', () => {
  assert.equal(planKit(3).tier, null);
  assert.equal(planKit(3).fits, false);
  assert.match(planKit(3).note, /Not enough free space/);
  assert.equal(planKit(Number.NaN).tier, null);
  assert.equal(planKit(-5).freeGb, null);
});

test('tier sizes match the published packs and stay ordered', () => {
  assert.deepEqual(KNOWLEDGE_TIERS.map((t) => t.gb), [119, 49, 13, 6.5, 1.7, 0.22]);
});

test('summary counts only user-checked pillars and names the next step', () => {
  const state: ReadinessState = { pillars: {
    knowledge: { status: 'ready', checkedAt: '2026-12-20' },
    ai: { status: 'missing', checkedAt: '' },
  } };
  const s = summarize(state, '2026-12-26');
  assert.equal(s.ready, 1);
  assert.equal(s.total, 6);
  assert.equal(s.next?.id, 'ai');
  assert.match(s.headline, /1\/6 pillars ready/);
  assert.equal(summarize(emptyReadiness(), '2026-12-26').next?.id, 'knowledge');
});

test('stale checks are flagged after 90 days, unknown dates are stale', () => {
  assert.equal(isStale('2026-12-01', '2026-12-26'), false);
  assert.equal(isStale('2026-08-01', '2026-12-26'), true);
  assert.equal(isStale('', '2026-12-26'), true);
  assert.equal(isStale('not-a-date', '2026-12-26'), true);
  const all: ReadinessState = { pillars: Object.fromEntries(
    PILLARS.map((p) => [p.id, { status: 'ready' as const, checkedAt: '2026-08-01' }])) };
  const s = summarize(all, '2026-12-26');
  assert.equal(s.ready, 0);
  assert.equal(s.stale.length, 6);
  assert.match(s.headline, /need re-checking/);
});

test('state round-trips through the store and junk is normalized away', () => {
  const store = mapStore();
  const state: ReadinessState = { pillars: {
    mesh: { status: 'ready', checkedAt: '2026-12-26' } } };
  saveReadiness(store, state);
  assert.deepEqual(loadReadiness(store), state);
  assert.deepEqual(normalizeReadiness(null), emptyReadiness());
  assert.deepEqual(normalizeReadiness({ pillars: { mesh: { status: 'bogus' }, nope: {} } }),
    emptyReadiness());
  store.map.set('anf-offline-readiness-v1', '{broken json');
  assert.throws(() => loadReadiness(store));
});

test('exported plan carries sizes, marks, and the no-download honesty line', () => {
  const state: ReadinessState = { pillars: {
    knowledge: { status: 'ready', checkedAt: '2026-12-20' } } };
  const text = renderKitText(state, 32, '2026-12-26');
  assert.match(text, /OFFLINE READINESS KIT/);
  assert.match(text, /\[x\] Offline knowledge/);
  assert.match(text, /\[ \] No-signal messaging/);
  assert.match(text, /introductions.*13 GB/);
  assert.match(text, /Nothing here was downloaded by AnF/);
  assert.match(text, /re-check the listing/);
});


test('budget counts exactly the selected tier, with extra packs explicitly excluded', () => {
  for (const free of [11.1, 8, 3.1, 0, 200]) {
    const plan = planKit(free);
    if (plan.fits) {
      assert.ok(plan.totalGb + plan.headroomGb <= free + 1e-9);
      assert.equal(plan.totalGb, plan.fixedKitGb + plan.tier!.gb);
      assert.match(plan.note, /Extra packs are not included/);
    }
    const output = renderKitText(emptyReadiness(), free, '2026-12-26');
    assert.doesNotMatch(output, /Add the small medical and survival packs|headroom kept/);
    assert.match(output, /additional packs need their own storage budget/);
  }
  assert.equal(planKit(11.1).tier?.id, 'top-maxi');
  assert.equal(planKit(8).tier?.id, 'medicine-maxi');
  assert.equal(planKit(3.1).tier?.id, 'survival-minis');
  assert.equal(planKit(0).freeGb, 0);
  assert.equal(planKit(NaN).freeGb, null);
  assert.doesNotMatch(renderKitText(emptyReadiness(), 0, '2026-12-26'), /reserve kept|0 GB estimated total/);
});

test('fresh ready counts require real calendar dates no more than 90 days old', () => {
  const today = '2026-12-26';
  assert.equal(isStale('2026-09-27', today), false);
  assert.equal(isStale('2026-09-26', today), true);
  for (const date of ['2026-12-27', '2026-11-31', '2026-02-30', '2026-12-25junk', '']) {
    assert.equal(isStale(date, today), true);
    const state: ReadinessState = {pillars: {knowledge: {status: 'ready', checkedAt: date}}};
    assert.equal(summarize(state, today).ready, 0);
    assert.equal(summarize(state, today).next?.id, 'ai');
    assert.match(renderKitText(state, 11.1, today), /\[ \] Offline knowledge.*previous ready mark — re-check/);
  }
});

class TestElement {
  children: TestElement[] = [];
  listeners = new Map<string, (() => void)[]>();
  attributes = new Map<string, string>();
  value = '';
  textContent = '';
  className = '';
  readonly tag: string;
  constructor(tag: string) { this.tag = tag; }
  append(child: TestElement) { this.children.push(child); }
  setAttribute(k: string, v: string) {
    this.attributes.set(k, v);
    if (k === 'value') this.value = v;
  }
  addEventListener(k: string, cb: () => void) {
    this.listeners.set(k, [...(this.listeners.get(k) ?? []), cb]);
  }
  fire(k: string) { for (const cb of this.listeners.get(k) ?? []) cb(); }
  get valueAsNumber() { return this.value.trim() ? Number(this.value) : NaN; }
  get hidden() { return this.attributes.has('hidden'); }
  set hidden(v: boolean) { if (!v) this.attributes.delete('hidden'); }
  find(test: (el: TestElement) => boolean): TestElement | undefined {
    if (test(this)) return this;
    for (const child of this.children) {
      const found = child.find(test); if (found) return found;
    }
  }
}

function panelWith(store: ReadinessStore, run: (panel: TestElement) => void) {
  const globals = ['document', 'localStorage'] as const;
  const previous = globals.map(k => Object.getOwnPropertyDescriptor(globalThis, k));
  Object.defineProperty(globalThis, 'document', {configurable: true, value: {
    createElement: (tag: string) => new TestElement(tag),
    createTextNode: () => new TestElement('#text'),
  }});
  Object.defineProperty(globalThis, 'localStorage', {configurable: true, value: store});
  try {
    run(createOfflineReadinessPanel() as unknown as TestElement);
  } finally {
    globals.forEach((key, i) => {
      if (previous[i]) Object.defineProperty(globalThis, key, previous[i]!);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
}

test('actual panel starts with blank space and shows same plan in export', () => {
  panelWith(mapStore(), panel => {
    const input = panel.find(el => el.tag === 'input')!;
    const plan = panel.find(el => el.className.includes('offline-readiness-plan'))!;
    const preview = panel.find(el => el.tag === 'pre')!;
    assert.equal(input.value, '');
    assert.match(plan.textContent, /Enter your measured free space/);
    panel.find(el => el.tag === 'button')!.fire('click');
    assert.ok(preview.textContent.includes(plan.textContent));
    for (const value of ['11.1', '0', '', '-1', 'NaN']) {
      input.value = value;
      input.fire('input');
      assert.ok(preview.textContent.includes(plan.textContent));
      assert.doesNotMatch(plan.textContent, /headroom kept/);
    }
  });
});

test('actual panel never replaces unreadable or malformed checklist, even on attempted change', () => {
  for (const raw of ['{broken', '{}', '{"pillars":[]}', '{"pillars":{"ai":{"status":"bogus","checkedAt":""}}}']) {
    const store = mapStore();
    store.map.set('anf-offline-readiness-v1', raw);
    let writes = 0;
    store.setItem = () => { writes++; };
    panelWith(store, panel => {
      const select = panel.find(el => el.tag === 'select')!;
      assert.ok(select.attributes.has('disabled'));
      select.value = 'ready'; select.fire('change');
      assert.equal(writes, 0);
      assert.equal(store.map.get('anf-offline-readiness-v1'), raw);
      const status = panel.find(el => el.className.includes('offline-readiness-status'))!;
      assert.match(status.textContent, /Could not read the saved checklist/);
      panel.find(el => el.tag === 'button')!.fire('click');
      assert.doesNotMatch(panel.find(el => el.tag === 'pre')!.textContent, /0\/6 pillars/);
    });
  }
  const store = mapStore();
  let writes = 0;
  store.getItem = () => { throw new Error('read denied'); };
  store.setItem = () => { writes++; };
  panelWith(store, panel => {
    const select = panel.find(el => el.tag === 'select')!;
    select.value = 'ready'; select.fire('change');
    assert.equal(writes, 0);
  });
});

test('actual panel rolls back failed writes and retains stale marks for re-check', () => {
  const store = mapStore();
  const initial: ReadinessState = {pillars: {knowledge: {status: 'ready', checkedAt: '2000-01-01'}}};
  saveReadiness(store, initial);
  const setItem = store.setItem;
  store.setItem = () => { throw new Error('quota'); };
  panelWith(store, panel => {
    const select = panel.find(el => el.tag === 'select')!;
    const status = panel.find(el => el.className.includes('offline-readiness-status'))!;
    const preview = panel.find(el => el.tag === 'pre')!;
    assert.equal(select.value, 'stale');
    panel.find(el => el.tag === 'button')!.fire('click');
    select.value = 'ready'; select.fire('change');
    assert.equal(select.value, 'stale');
    assert.deepEqual(loadReadiness(store), initial);
    assert.match(status.textContent, /Could not save.*Previous marks retained/);
    assert.match(preview.textContent, /\[ \] Offline knowledge.*re-check/);
    const input = panel.find(el => el.tag === 'input')!;
    input.value = '8'; input.fire('change');
    assert.match(status.textContent, /Could not save/);
    store.setItem = setItem;
    select.value = 'ready'; select.fire('change');
    assert.equal(select.value, 'ready');
    assert.equal(loadReadiness(store).pillars.knowledge?.checkedAt, new Date().toISOString().slice(0, 10));
    assert.match(preview.textContent, /\[x\] Offline knowledge/);
    assert.doesNotMatch(status.textContent, /Could not save/);
  });
});
