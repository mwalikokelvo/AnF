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

test('non-finite and negative numerics are refused everywhere, not just in ranges', () => {
  // NaN buffer used to pass `< 0` and then hide protected blocks from the
  // overlap test (every NaN comparison is false).
  assert.throws(() => proposeDefense(base({
    events: [ev({ id: 'prayer', start: h(13), end: h(18), kind: 'protected' })],
    habits: [study], bufferMinutes: NaN,
  })), /bufferMinutes must be a finite number/);
  assert.throws(() => proposeDefense(base({ habits: [study], bufferMinutes: Infinity })), /finite/);
  assert.throws(() => proposeDefense(base({ habits: [study], bufferMinutes: -5 })), /cannot be negative/);
  assert.throws(() => proposeDefense(base({ habits: [{ ...study, minutes: NaN }] })), /finite/);
  assert.throws(() => proposeDefense(base({ habits: [{ ...study, minutes: Infinity }] })), /finite/);
  assert.throws(() => proposeDefense(base({ habits: [{ ...study, minutes: -30 }] })), /minutes must be positive/);
  assert.throws(() => proposeDefense(base({ habits: [{ ...study, priority: NaN }] })), /priority must be a finite/);
  assert.throws(() => proposeDefense(base({ habits: [{ ...study, preferredStart: Infinity }] })), /preferredStart must be a finite/);
  assert.throws(() => proposeDefense(base({
    events: [ev({ id: 'x', start: h(9), end: h(10), kind: 'flexible', earliest: NaN })],
  })), /earliest must be a finite/);
  assert.throws(() => proposeDefense(base({
    events: [ev({ id: 'x', start: h(9), end: h(10), travelMinutes: NaN })],
  })), /travelMinutes must be a finite/);
  assert.throws(() => proposeDefense(base({
    events: [ev({ id: 'x', start: h(9), end: h(10), travelMinutes: -1 })],
  })), /cannot be negative/);
  // leaveByTimes and detectConflicts validate their own inputs too: NaN
  // travel must never come back as a calm atRisk: false.
  assert.throws(() => leaveByTimes([ev({ id: 'x', start: h(14), end: h(15), travelMinutes: NaN })]), /finite/);
  assert.throws(() => leaveByTimes([ev({ id: 'x', start: h(14), end: h(15), travelMinutes: Infinity })]), /finite/);
  assert.throws(() => leaveByTimes([], { prepMinutes: NaN }), /prepMinutes must be a finite/);
  assert.throws(() => leaveByTimes([], { bufferMinutes: Infinity }), /finite/);
  // A negative prep hidden inside a larger buffer is still negative.
  assert.throws(() => leaveByTimes([], { prepMinutes: -10, bufferMinutes: 30 }), /prepMinutes cannot be negative/);
  assert.throws(() => detectConflicts([ev({ id: 'x', start: NaN, end: h(10) })]), /end must be after start/);
  assert.throws(() => detectConflicts([
    ev({ id: 'x', start: h(9), end: h(10) }), ev({ id: 'x', start: h(11), end: h(12) }),
  ]), /duplicated/);
});

test('the same flexible event displaced twice collapses to one original-to-final move', () => {
  const r = proposeDefense(base({
    events: [
      ev({ id: 'class', start: h(15), end: h(18) }),
      ev({ id: 'errands', start: h(13), end: h(14), kind: 'flexible' }),
    ],
    habits: [
      { ...study, priority: 1 },
      { id: 'focus', label: 'Focus', minutes: 60, windowStart: h(12, 30), windowEnd: h(13, 30), priority: 2 },
    ],
  }));
  // Study pushes errands 13:00 -> 12:30; Focus then takes 12:30 and pushes
  // it again to 11:30. Both proposals honestly show their own step...
  assert.equal(r.proposals.length, 2);
  assert.equal(r.proposals[0].moves[0].toStart, h(12, 30));
  assert.equal(r.proposals[1].moves[0].eventId, 'errands');
  assert.match(r.proposals[0].reason, /later proposal moves "errands" again.*final destination/);
  // ...but the approved plan moves it once, original to final.
  const plan = approvedPlan(r, r.proposals.map((p) => p.id));
  assert.deepEqual(plan.moves, [{
    eventId: 'errands', title: 'errands',
    fromStart: h(13), fromEnd: h(14), toStart: h(11, 30), toEnd: h(12, 30),
  }]);
});

test('a collapsed move that ends where it started is dropped as a no-op', () => {
  const proposal = (id: string, dependsOn: string[], from: number, to: number) => ({
    id, habitId: id, label: id, start: h(9), end: h(10), dependsOn,
    status: 'proposed' as const, requiresApproval: true as const, reason: '',
    moves: [{ eventId: 'flex', title: 'flex', fromStart: from, fromEnd: from + 3_600_000, toStart: to, toEnd: to + 3_600_000 }],
  });
  const r = {
    proposals: [proposal('p1', [], h(13), h(11)), proposal('p2', ['p1'], h(11), h(13))],
    alreadyDefended: [], undefended: [],
  };
  assert.deepEqual(approvedPlan(r, ['p1', 'p2']).moves, []);
  assert.equal(approvedPlan(r, ['p1']).moves.length, 1);
});

test('protected-vs-protected is an invasion; relocation keeps earlier buffers and finds flush slots', () => {
  const c = detectConflicts([
    ev({ id: 'study', start: h(9), end: h(10), kind: 'protected' }),
    ev({ id: 'prayer', start: h(9, 30), end: h(10, 30), kind: 'protected' }),
  ]);
  assert.equal(c[0].invadesProtected, true);

  // Earlier defended block's 15-minute buffer is not erased by a later
  // relocation: the only slot for the flexible event was flush against it.
  const r = proposeDefense({
    horizonStart: h(9), horizonEnd: h(13), bufferMinutes: 15,
    events: [
      ev({ id: 'fixed', start: h(11, 15), end: h(11, 45) }),
      ev({ id: 'flex', start: h(12), end: h(13), kind: 'flexible' }),
    ],
    habits: [
      { id: 'a', label: 'A', minutes: 60, windowStart: h(10), windowEnd: h(11), priority: 1 },
      { id: 'b', label: 'B', minutes: 60, windowStart: h(12), windowEnd: h(13), priority: 2 },
    ],
  });
  assert.equal(r.proposals.length, 1);
  assert.equal(r.undefended[0].habitId, 'b');
  assert.match(r.undefended[0].reason, /not proof/);

  // Exact fit flush against an off-grid defended block is considered.
  const flush = proposeDefense({
    horizonStart: h(9, 1), horizonEnd: h(11, 1),
    events: [ev({ id: 'flex', start: h(9, 1), end: h(10, 1), kind: 'flexible' })],
    habits: [{ id: 'a', label: 'A', minutes: 60, windowStart: h(9, 1), windowEnd: h(10, 1) }],
  });
  assert.equal(flush.proposals[0].moves[0].toStart, h(10, 1));
  assert.equal(flush.proposals[0].moves[0].toEnd, h(11, 1));
});

test('leave-by blockers include events starting during the drive; horizon is capped', () => {
  const [l] = leaveByTimes([
    ev({ id: 'parish', start: h(14), end: h(16), travelMinutes: 45 }),
    ev({ id: 'call', start: h(13, 30), end: h(13, 45) }), // starts after leave-by 13:15
  ]);
  assert.deepEqual(l.blockers, ['call']);
  assert.equal(l.atRisk, true);
  assert.throws(() => proposeDefense(base({ horizonEnd: h(6) + 32 * 24 * 3_600_000 })), /31 days/);
  assert.throws(() => proposeDefense(base({
    habits: [{ ...study, windowEnd: h(13) + 32 * 24 * 3_600_000 }],
  })), /31 days/);
});

test('re-review probes: unknown kind is immovable, touching events do not clash, input may be frozen', () => {
  // Runtime data can carry a kind TypeScript never saw; anything that is
  // not exactly 'flexible' must be treated as immovable, never moved.
  const odd = ev({ id: 'odd', start: h(13), end: h(18) });
  (odd as { kind: string }).kind = 'tentative';
  const r = proposeDefense(base({ events: [odd], habits: [study] }));
  assert.equal(r.proposals.length, 0);
  assert.deepEqual(r.undefended[0].blockedBy, ['odd']);

  // End-exclusive: back-to-back events are not a conflict, and a block
  // fits flush between them.
  assert.deepEqual(detectConflicts([
    ev({ id: 'a', start: h(9), end: h(10) }), ev({ id: 'b', start: h(10), end: h(11) }),
  ]), []);
  const flush = proposeDefense(base({
    events: [ev({ id: 'a', start: h(12), end: h(13) }), ev({ id: 'b', start: h(14, 30), end: h(18) })],
    habits: [study],
  }));
  assert.equal(flush.proposals[0].start, h(13));
  assert.equal(flush.proposals[0].end, h(14, 30));

  // Propose-only means propose-only: deeply frozen input works, so nothing
  // here writes to the caller's events, habits, or the input object.
  const frozen = base({
    events: [ev({ id: 'errands', start: h(13), end: h(14), kind: 'flexible' })],
    habits: [{ ...study }],
  });
  Object.freeze(frozen.events[0]); Object.freeze(frozen.events);
  Object.freeze(frozen.habits[0]); Object.freeze(frozen.habits); Object.freeze(frozen);
  assert.equal(proposeDefense(frozen).proposals.length, 1);
  assert.equal(frozen.events[0].start, h(13));
});

test('re-review probes: DST is elapsed time, leave-by edges and overflow are honest', () => {
  // 2027-03-14 spring-forward in US zones: 01:30 EST is 06:30Z, and one
  // real hour later is 07:30Z (03:30 EDT) — the missing wall hour is not
  // invented back, because all arithmetic is epoch ms.
  const start = Date.UTC(2027, 2, 14, 6, 30);
  const r = proposeDefense({
    events: [], horizonStart: start - 3_600_000, horizonEnd: start + 6 * 3_600_000,
    habits: [{ id: 'prayer', label: 'Prayer', minutes: 60, windowStart: start, windowEnd: start + 3_600_000 }],
  });
  assert.equal(r.proposals[0].end - r.proposals[0].start, 3_600_000);
  assert.equal(r.proposals[0].end, Date.UTC(2027, 2, 14, 7, 30));

  // No known travel = skipped, never an invented drive. Zero known travel
  // is a real answer with an empty window nothing can block.
  assert.deepEqual(leaveByTimes([ev({ id: 'x', start: h(14), end: h(15) })]), []);
  const [zero] = leaveByTimes([
    ev({ id: 'x', start: h(14), end: h(15), travelMinutes: 0 }),
    ev({ id: 'over', start: h(13), end: h(15) }),
  ]);
  assert.equal(zero.leaveBy, h(14));
  assert.deepEqual(zero.blockers, []);
  // Ending exactly at leave-by, or starting exactly at the event, blocks nothing.
  const [edge] = leaveByTimes([
    ev({ id: 'x', start: h(14), end: h(15), travelMinutes: 30 }),
    ev({ id: 'before', start: h(12), end: h(13, 30) }),
    ev({ id: 'at', start: h(14), end: h(16) }),
  ]);
  assert.deepEqual(edge.blockers, []);
  // Finite but absurd minutes overflow to Infinity; refused, not reported.
  assert.throws(
    () => leaveByTimes([ev({ id: 'x', start: h(14), end: h(15), travelMinutes: 1e308 })]),
    /not a real duration/);
});
