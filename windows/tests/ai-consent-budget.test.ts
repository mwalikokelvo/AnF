import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  budgetReceipt, eligibleText, grantConsent, healthCheck, initialBudget,
  remainingCents, reserve, resume, revokeConsent, settle,
} from '../src/workspace/ai-consent-budget.js';

const on = (cap = 100) => grantConsent(initialBudget(cap), 'before-my-place', '2026-12-23').state;

describe('AI consent / budget / health', () => {
  test('off by default: reserve refuses with no consent', () => {
    const s = initialBudget();
    assert.equal(s.enabled, false);
    assert.equal(s.consent, null);
    const r = reserve(s, 10);
    assert.equal(r.ok, false);
    assert.match(r.ok ? '' : r.reason, /off/);
  });

  test('whole-document scope needs the full-text warning ack', () => {
    const refused = grantConsent(initialBudget(), 'whole-document', '2026-12-23', false);
    assert.equal(refused.ok, false);
    assert.equal(refused.state.enabled, false);
    const ok = grantConsent(initialBudget(), 'whole-document', '2026-12-23', true);
    assert.equal(ok.ok, true);
    assert.equal(ok.state.consent?.scope, 'whole-document');
  });

  test('reserve is up front, warns at 80%, and pauses instead of overspending', () => {
    const r1 = reserve(on(100), 80);
    assert.equal(r1.ok, true);
    if (!r1.ok) return;
    assert.match(r1.warning ?? '', /80%/);
    assert.equal(remainingCents(r1.state), 20);
    const r2 = reserve(r1.state, 40);
    assert.equal(r2.ok, false);
    assert.equal(r2.state.paused, 'cap-reached');
    assert.equal(r2.state.spentCents, 0, 'nothing overspent');
    const back = resume(r2.state);
    assert.equal(back.ok, true);
    assert.equal(back.state.monthlyCapCents, 100, 'resume never raises the cap');
  });

  test('settle over 3x the estimate pauses for a human decision', () => {
    const r = reserve(on(1000), 40);
    assert.equal(r.ok, true);
    if (!r.ok) return;
    const s = settle(r.state, r.reservation, 150);
    assert.equal(s.pausedForDecision, true);
    assert.equal(s.state.paused, 'overrun-needs-decision');
    assert.equal(s.state.spentCents, 150, 'charge recorded honestly');
    assert.equal(reserve(s.state, 10).ok, false, 'no new work while paused');
    assert.equal(resume(s.state).ok, true);
  });

  test('revoke turns off and resume cannot resurrect it', () => {
    const off = revokeConsent(on());
    assert.equal(off.enabled, false);
    assert.equal(off.consent, null);
    assert.equal(resume(off).ok, false);
    const r = reserve(on(1000), 40);
    assert.equal(r.ok, true);
    if (r.ok) assert.equal(revokeConsent(r.state).reservedCents, 0, 'revoke releases reservations');
    assert.equal(reserve(off, 1).ok, false);
  });

  test('spoiler/place boundary: after-place text is structurally excluded', () => {
    const text = 'before the place. AFTER THE PLACE SPOILER.';
    assert.equal(eligibleText('before-my-place', text, 17), 'before the place.');
    assert.equal(eligibleText('local-only', text, 17), '');
    assert.equal(eligibleText('whole-document', text, 17), text);
    assert.equal(eligibleText('before-my-place', text, 9999), text);
    assert.equal(eligibleText('before-my-place', text, -5), '');
  });

  test('health: unknown stays unknown, device mismatch fails loud', () => {
    const rows = healthCheck({ requestedDevice: 'gpu', reportedDevice: 'cpu', freeSpaceMb: 100 });
    const by = Object.fromEntries(rows.map((r) => [r.check, r]));
    assert.equal(by['Provider reachable'].status, 'unknown');
    assert.equal(by['Device'].status, 'fail');
    assert.match(by['Device'].detail, /refusing silent fallback/);
    assert.equal(by['Free space'].status, 'fail');
    const ok = healthCheck({ providerReachable: true, keyPresent: true, requestedDevice: 'cpu', reportedDevice: 'cpu' });
    assert.equal(ok.find((r) => r.check === 'Device')?.status, 'pass');
    assert.doesNotMatch(JSON.stringify(ok), /sk-|api[_-]?key/i, 'no key material in health rows');
  });

  test('receipt names scope, cap maths, and the not-connected boundary', () => {
    const r = reserve(on(100), 40);
    assert.equal(r.ok, true);
    if (!r.ok) return;
    const receipt = budgetReceipt(r.state, healthCheck({}), '2026-12-23');
    assert.match(receipt, /before my place/);
    assert.match(receipt, /cap: 100c · spent 0c · reserved 40c · remaining 60c/);
    assert.match(receipt, /no provider is connected, none was called/);
    assert.match(receipt, /unknown stays unknown/);
    assert.match(receipt, /Off by default/);
  });
});
