import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addListening, commitLine, deleteSession, emptySession, foldWeek,
  isoWeekKey, loadSession, loadWeek, meterView, renderReceipt,
  saveSession, saveWeek, setBudget, setInterim, summarize,
  type ReceiptStore,
} from '../src/workspace/session-receipt.js';

function mapStore(): ReceiptStore & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
}

test('interim line shows live but is never kept until committed', () => {
  let s = emptySession('2026-12-26T21:00:00Z');
  s = setInterim(s, 'move the crit to tomor');
  assert.equal(s.interim, 'move the crit to tomor');
  assert.equal(s.lines.length, 0);
  assert.doesNotMatch(renderReceipt(s, null), /move the crit/);
  const r = commitLine(s, 'voice', 'move the crit to tomorrow', 12);
  assert.equal(r.error, undefined);
  assert.equal(r.session.interim, '');
  assert.equal(r.session.lines[0].atSec, 12);
  assert.match(renderReceipt(r.session, null), /\[00:12\] \(voice\) move the crit/);
});

test('blank lines refused; caps named', () => {
  const s = emptySession('2026-12-26T21:00:00Z');
  assert.match(commitLine(s, 'typed', '   ', 0).error ?? '', /empty/);
  let full = s;
  for (let i = 0; i < 500; i++) full = commitLine(full, 'note', `line ${i}`, i).session;
  assert.match(commitLine(full, 'note', 'one more', 501).error ?? '', /full \(500 lines\)/);
});

test('meter is honest: own budget, over-budget visible, never a provider cap', () => {
  const under = meterView(3600, 300); // 60 of 300 min
  assert.equal(under.usedMin, 60);
  assert.equal(under.percent, 20);
  assert.equal(under.overBudget, false);
  assert.match(under.label, /not a provider cap/);
  const over = meterView(6 * 3600, 300); // 360 min
  assert.equal(over.overBudget, true);
  assert.equal(over.percent, 120);
  assert.match(over.label, /never blocked/);
});

test('budget clamps; listening accumulates only when told', () => {
  let s = emptySession('2026-12-26T21:00:00Z');
  assert.equal(s.listeningSec, 0);
  s = addListening(s, 90);
  s = addListening(s, -50); // refused, not subtracted
  s = addListening(s, Number.NaN);
  assert.equal(s.listeningSec, 90);
  assert.equal(setBudget(s, 0).budgetMinWeek, 1);
  assert.equal(setBudget(s, 999999).budgetMinWeek, 10080);
  assert.equal(setBudget(s, Number.NaN).budgetMinWeek, 300);
});

test('week meter folds sessions and resets on a new ISO week', () => {
  const s = addListening(emptySession('2026-12-26T21:00:00Z'), 600);
  const sat = new Date(2026, 11, 26); // Dec 26 2026
  const w1 = foldWeek(null, s, sat);
  assert.equal(w1.listeningSec, 600);
  assert.equal(w1.sessions, 1);
  const w2 = foldWeek(w1, s, sat);
  assert.equal(w2.listeningSec, 1200);
  assert.equal(w2.sessions, 2);
  const later = foldWeek(w2, s, new Date(2027, 0, 20));
  assert.notEqual(later.weekKey, w2.weekKey);
  assert.equal(later.listeningSec, 600);
  assert.equal(later.sessions, 1);
  assert.match(isoWeekKey(sat), /^2026-W\d{2}$/);
});

test('summary is extractive: counts, actions, questions, corrections verbatim', () => {
  let s = emptySession('2026-12-26T21:00:00Z');
  s = commitLine(s, 'voice', 'draft an email to Andrew', 1).session;
  s = commitLine(s, 'typed', 'Correction: make the subject Skydive', 5).session;
  s = commitLine(s, 'action', 'Draft recorded (not sent)', 9).session;
  s = commitLine(s, 'note', 'Did the calendar move work?', 20).session;
  const sum = summarize(s);
  assert.equal(sum.lineCount, 4);
  assert.deepEqual(sum.bySource, { typed: 1, voice: 1, action: 1, note: 1 });
  assert.deepEqual(sum.actions, ['Draft recorded (not sent)']);
  assert.deepEqual(sum.questions, ['Did the calendar move work?']);
  assert.equal(sum.corrections, 1);
  const receipt = renderReceipt(s, null);
  assert.match(receipt, /extractive — no model ran/);
  assert.match(receipt, /opened no microphone/);
  assert.match(receipt, /not a\nprovider quota/);
});

test('persistence round-trips; delete removes; garbage loads empty', () => {
  const store = mapStore();
  let s = emptySession('2026-12-26T21:00:00Z');
  s = commitLine(s, 'typed', 'hello', 3).session;
  s = setInterim(s, 'uncommitted words');
  saveSession(store, s);
  const loaded = loadSession(store, '2026-12-27T00:00:00Z');
  assert.equal(loaded.lines.length, 1);
  assert.equal(loaded.interim, ''); // interim never persisted as final
  saveWeek(store, { weekKey: '2026-W52', listeningSec: 60, sessions: 1 });
  assert.equal(loadWeek(store)?.sessions, 1);
  deleteSession(store);
  assert.equal(loadSession(store, '2026-12-27T00:00:00Z').lines.length, 0);
  store.map.set('anf.session-receipt.v1', '{not json');
  assert.equal(loadSession(store, '2026-12-27T00:00:00Z').lines.length, 0);
});
