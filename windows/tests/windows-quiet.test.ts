import test from 'node:test';
import assert from 'node:assert/strict';
import {
  QUIET_CHECKS, auditOwnApp, loadQuietState, quietDrift,
  quietProgress, renderQuietText, saveQuietState,
} from '../../shared/domain/windows-quiet.js';

const byId = (id: string) => {
  const c = QUIET_CHECKS.find((x) => x.id === id);
  assert.ok(c, id);
  return c;
};

test('video core three are present with exact paths', () => {
  assert.equal(byId('start-tips').source, 'video-core');
  assert.match(byId('start-tips').path.join(' '), /Personalization.*Start/);
  assert.match(byId('optional-diagnostic').path.join(' '), /Diagnostics & feedback/);
  assert.match(byId('edge-background').path.join(' '), /System and performance/);
  assert.equal(byId('edge-startup-boost').deepLink, 'edge://settings/system/manageSystem');
});

test('honest floors: required telemetry and Edge removal are not oversold', () => {
  assert.match(byId('optional-diagnostic').floor, /cannot be turned off on Windows Home\/Pro/);
  assert.match(byId('edge-uninstall').effect, /system component/);
  assert.match(byId('debloat-scripts').floor, /runs no debloat script/);
  assert.match(byId('linux-switch').floor, /anti-cheat/);
});

test('full set labelled by source, nothing hidden', () => {
  const sources = new Set(QUIET_CHECKS.map((c) => c.source));
  assert.deepEqual([...sources].sort(),
    ['comment-claim', 'creator-adjacent', 'primary-doc', 'video-core']);
  assert.equal(byId('hover-focus').source, 'creator-adjacent');
  assert.equal(byId('hover-focus').stance, 'choice');
  assert.ok(QUIET_CHECKS.length >= 15);
});

test('progress counts remaining recommended-off work', () => {
  const p = quietProgress({'start-tips': 'done', 'hover-focus': 'skipped'});
  assert.equal(p.done, 1);
  assert.equal(p.skipped, 1);
  assert.ok(p.remainingOff.includes('optional-diagnostic'));
  assert.ok(!p.remainingOff.includes('hover-focus'));
  const all = Object.fromEntries(QUIET_CHECKS.map((c) => [c.id, 'done']));
  assert.deepEqual(quietProgress(all).remainingOff, []);
});

test('drift names toggles that flipped back after an update', () => {
  const before = {'start-tips': 'done', 'optional-diagnostic': 'done'} as const;
  const after = {'start-tips': 'done', 'optional-diagnostic': 'unknown'} as const;
  assert.deepEqual(quietDrift({...before}, {...after}), ['optional-diagnostic']);
  assert.deepEqual(quietDrift({...before}, {...before}), []);
});

test('own-app audit enforces the same three promises', () => {
  assert.deepEqual(auditOwnApp('AnF', {
    recommendations: false, telemetry: false, backgroundAfterClose: false,
  }), []);
  const bad = auditOwnApp('Other', {
    recommendations: true, telemetry: true, backgroundAfterClose: true,
  });
  assert.equal(bad.length, 3);
});

test('rendered checklist carries paths, floors, and no-script promise', () => {
  const text = renderQuietText({'start-tips': 'done'});
  assert.match(text, /WINDOWS QUIET/);
  assert.match(text, /\[x\] Start menu tips/);
  assert.match(text, /ms-settings:privacy-feedback/);
  assert.match(text, /Honest floor:/);
  assert.match(text, /runs no debloat script/);
  assert.match(text, /Still on \(recommended off\)/);
});

test('state round-trips and rejects junk', () => {
  const store = new Map<string, string>();
  const storage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
  };
  saveQuietState(storage, {'start-tips': 'done'});
  assert.deepEqual(loadQuietState(storage), {'start-tips': 'done'});
  store.set('anf.windows-quiet.v1', '{"start-tips":"bogus","nope":"done"}');
  assert.deepEqual(loadQuietState(storage), {});
  store.set('anf.windows-quiet.v1', 'not json');
  assert.deepEqual(loadQuietState(storage), {});
});
