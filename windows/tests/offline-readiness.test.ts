import test from 'node:test';
import assert from 'node:assert/strict';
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
  assert.equal(planKit(-5).freeGb, 0);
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
  assert.equal(s.ready, 6);
  assert.equal(s.stale.length, 6);
  assert.match(s.headline, /older than 90 days/);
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
  assert.deepEqual(loadReadiness(store), emptyReadiness());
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

import { LAN_SERVICES, planHouseLibrary, renderHouseLibraryText } from '../../shared/domain/offline-readiness.js';

test('house library fits a modest laptop and external drive', () => {
  const plan = planHouseLibrary({driveGb: 465, ramGb: 8.3, separateRouter: false});
  assert.equal(plan.tier?.id, 'all-maxi');
  assert.match(plan.aiClass, /4B-class/);
  assert.ok(plan.services.every((s) => s.fits));
  assert.equal(plan.blockers.length, 0);
  assert.ok(plan.warnings.some((w) => /main router/.test(w)), 'shared-fate warning');
});

test('house library is honest about RAM and drive limits', () => {
  const small = planHouseLibrary({driveGb: 10, ramGb: 1, separateRouter: true});
  assert.ok(small.blockers.length >= 1);
  assert.equal(small.services.find((s) => s.service.id === 'ai')?.fits, false);
  const big = planHouseLibrary({driveGb: 4000, ramGb: 32, separateRouter: true});
  assert.match(big.aiClass, /20B-class/);
  assert.ok(!big.warnings.some((w) => /main router/.test(w)));
  const bad = planHouseLibrary({driveGb: Number.NaN, ramGb: Number.NaN, separateRouter: false});
  assert.equal(bad.tier, null);
  assert.ok(bad.blockers.length >= 1);
  // Cumulative RAM: 2 GB cannot run the stack together, whatever each
  // service needs alone; 16 GB total leaves no room for a 20B model.
  const twoGb = planHouseLibrary({driveGb: 465, ramGb: 2, separateRouter: true});
  assert.ok(twoGb.blockers.length >= 1);
  assert.ok(!twoGb.services.every((s) => s.fits));
  assert.match(planHouseLibrary({driveGb: 465, ramGb: 16, separateRouter: true}).aiClass, /4B-class/);
  // Refresh space: a 140 GB drive cannot hold all-maxi twice, so the
  // planner steps down instead of claiming 5/5 with nothing left.
  assert.equal(planHouseLibrary({driveGb: 140, ramGb: 8.3, separateRouter: true}).tier?.id, 'all-nopic');
});

test('house library names the traps and ends with the unplug test', () => {
  const text = renderHouseLibraryText({driveGb: 465, ramGb: 8.3, separateRouter: true});
  assert.match(text, /default password/);
  assert.match(text, /blackout/);
  assert.match(text, /one point of failure/);
  assert.match(text, /phones cannot edit hosts files/);
  assert.match(text, /only as legal as their source/);
  assert.match(text, /Unplug the internet \(WAN\) cable only/);
  assert.match(text, /AnF installs and downloads nothing/);
  assert.deepEqual(LAN_SERVICES.map((s) => s.port), [3001, 8081, 8083, 8096, 8080]);
});
