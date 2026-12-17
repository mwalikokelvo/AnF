import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  proposeDefense, detectConflicts, leaveByTimes, approvedPlan,
  type DefenseEvent, type DefenseInput,
} from '../src/workspace/calendar-defense.ts';

// A plain day in epoch ms; h(9,30) = 09:30 that day, zone-agnostic.
const DAY = Date.UTC(2027, 0, 4);
const h = (hour: number, min = 0) => DAY + (hour * 60 + min) * 60_000;
const ev = (p: Partial<DefenseEvent> & { id: string; start: number; end: number }): DefenseEvent =>
  ({ title: p.id, kind: 'fixed', ...p });
const base = (p: Partial<DefenseInput>): DefenseInput => ({
  events: [], habits: [], horizonStart: h(6), horizonEnd: h(22), ...p,
});
const study = { id: 'study', label: 'Study', minutes: 90, windowStart: h(13), windowEnd: h(18) };

test('fits a defended block into free time, moving nothing', () => {
  const r = proposeDefense(base({
    events: [ev({ id: 'class', start: h(9), end: h(11) }), ev({ id: 'vespers', start: h(17, 30), end: h(18) })],
    habits: [study],
  }));
  assert.equal(r.proposals.length, 1);
  assert.equal(r.proposals[0].start, h(13));
  assert.deepEqual(r.proposals[0].moves, []);
  assert.equal(r.proposals[0].requiresApproval, true);
});

test('never moves fixed or protected events; says so instead', () => {
  const r = proposeDefense(base({
    events: [
      ev({ id: 'class', start: h(13), end: h(16) }),
      ev({ id: 'prayer', start: h(16), end: h(18), kind: 'protected' }),
    ],
    habits: [study],
  }));
  assert.equal(r.proposals.length, 0);
  assert.deepEqual(r.undefended[0].blockedBy, ['class', 'prayer']);
  assert.match(r.undefended[0].reason, /never does/);
});

test('proposes moving a flexible event, showing where, changing nothing', () => {
  const events = [
    ev({ id: 'class', start: h(15), end: h(18) }),
    ev({ id: 'errands', start: h(13), end: h(14), kind: 'flexible' }),
  ];
  const before = structuredClone(events);
  const r = proposeDefense(base({ events, habits: [study] }));
  assert.equal(r.proposals.length, 1);
  assert.equal(r.proposals[0].moves.length, 1);
  assert.equal(r.proposals[0].moves[0].eventId, 'errands');
  const m = r.proposals[0].moves[0];
  assert.equal(m.toEnd - m.toStart, 60 * 60_000); // duration preserved
  assert.ok(m.toEnd <= r.proposals[0].start || m.toStart >= r.proposals[0].end);
  assert.match(r.proposals[0].reason, /nothing has moved/);
  assert.deepEqual(events, before); // no silent calendar moves
});

test('a flexible event is never proposed outside its own bounds', () => {
  const r = proposeDefense(base({
    events: [
      ev({ id: 'class', start: h(15), end: h(18) }),
      ev({ id: 'call', start: h(13), end: h(14), kind: 'flexible', earliest: h(13), latest: h(15) }),
    ],
    habits: [study],
  }));
  // 90 min cannot fit 13:00-15:00 beside a 60 min call bounded to that span.
  assert.equal(r.proposals.length, 0);
  assert.equal(r.undefended.length, 1);
});

test('buffer keeps quiet time around the block', () => {
  const r = proposeDefense(base({
    events: [ev({ id: 'class', start: h(12), end: h(13, 30) })],
    habits: [study], bufferMinutes: 15,
  }));
  assert.equal(r.proposals[0].start, h(13, 45));
});

test('already-defended habits are not proposed again', () => {
  const r = proposeDefense(base({
    events: [ev({ id: 's1', start: h(14), end: h(15, 30), kind: 'protected', habitId: 'study' })],
    habits: [study],
  }));
  assert.deepEqual(r.alreadyDefended, ['study']);
  assert.equal(r.proposals.length, 0);
});

test('priority wins scarce time; later proposals declare their dependency', () => {
  const r = proposeDefense(base({
    events: [ev({ id: 'class', start: h(16), end: h(22) })],
    habits: [
      { id: 'focus', label: 'Focus', minutes: 60, windowStart: h(13), windowEnd: h(16), priority: 2 },
      { id: 'prayer', label: 'Prayer', minutes: 60, windowStart: h(13), windowEnd: h(16), priority: 1 },
    ],
  }));
  assert.equal(r.proposals[0].habitId, 'prayer');
  assert.deepEqual(r.proposals[1].dependsOn, [r.proposals[0].id]);
  assert.ok(r.proposals[1].start >= r.proposals[0].end);
  assert.throws(() => approvedPlan(r, [r.proposals[1].id]), /approve those first/);
  const plan = approvedPlan(r, r.proposals.map((p) => p.id));
  assert.equal(plan.creates.length, 2);
  assert.equal(plan.requiresExplicitCalendarWrite, true);
});

test('approval gate: nothing approved, nothing planned; unknown ids refused', () => {
  const r = proposeDefense(base({ habits: [study] }));
  assert.deepEqual(approvedPlan(r, []).creates, []);
  assert.throws(() => approvedPlan(r, ['defend:nope:1']), /unknown proposal/);
});

test('leave-by uses only known travel and flags what is still running', () => {
  const events = [
    ev({ id: 'lunch', start: h(12), end: h(13, 15) }),
    ev({ id: 'parish', start: h(14), end: h(16), travelMinutes: 45 }),
    ev({ id: 'desk', start: h(9), end: h(10) }), // no travel known: skipped
  ];
  const [l] = leaveByTimes(events, { prepMinutes: 10, bufferMinutes: 5 });
  assert.equal(l.leaveBy, h(13)); // 14:00 - 45 - 10 - 5
  assert.deepEqual(l.blockers, ['lunch']);
  assert.equal(l.atRisk, true);
  assert.equal(leaveByTimes(events).length, 1);
});

test('conflicts flag protected invasions', () => {
  const c = detectConflicts([
    ev({ id: 'prayer', start: h(17), end: h(18), kind: 'protected' }),
    ev({ id: 'meeting', start: h(17, 30), end: h(18, 30) }),
    ev({ id: 'class', start: h(9), end: h(10) }),
  ]);
  assert.equal(c.length, 1);
  assert.equal(c[0].overlapMinutes, 30);
  assert.equal(c[0].invadesProtected, true);
});

test('deterministic, and bad input is refused plainly', () => {
  const input = base({
    events: [ev({ id: 'errands', start: h(13), end: h(14), kind: 'flexible' })],
    habits: [study],
  });
  assert.deepEqual(proposeDefense(input), proposeDefense(input));
  assert.throws(() => proposeDefense(base({ events: [ev({ id: 'x', start: h(10), end: h(9) })] })), /end must be after start/);
  assert.throws(() => proposeDefense(base({ habits: [{ ...study, minutes: 0 }] })), /minutes must be positive/);
  const tooShort = proposeDefense(base({ habits: [{ ...study, minutes: 600 }] }));
  assert.match(tooShort.undefended[0].reason, /shorter/);
});
