import assert from 'node:assert';
import { focusReceipt } from '../src/workspace/focus-session.ts';

const MIN = 60000;
const t0 = 1_700_000_000_000;

// Honest empty state
let r = focusReceipt([], t0);
assert.strictEqual(r.empty, true);
assert.strictEqual(r.focusedMinutes, 0);
assert.match(r.label, /No focus sessions/);

// Real totals from actual sessions
r = focusReceipt(
  [
    { startedAt: t0, endedAt: t0 + 25 * MIN, interruptions: 2 },
    { startedAt: t0 + 60 * MIN, endedAt: t0 + 70 * MIN, interruptions: 0 },
  ],
  t0 + 100 * MIN,
);
assert.strictEqual(r.sessions, 2);
assert.strictEqual(r.focusedMinutes, 35);
assert.strictEqual(r.longestMinutes, 25);
assert.strictEqual(r.interruptions, 2);
assert.strictEqual(r.empty, false);

// Running session counts up to now, no further
r = focusReceipt([{ startedAt: t0, endedAt: null, interruptions: 1 }], t0 + 12 * MIN);
assert.strictEqual(r.focusedMinutes, 12);

// Invalid sessions are excluded, never repaired into invented time
r = focusReceipt([{ startedAt: t0 + 10 * MIN, endedAt: t0, interruptions: 5 }], t0 + 20 * MIN);
assert.strictEqual(r.empty, true);

// Future end is capped at now; future start excluded
r = focusReceipt([{ startedAt: t0, endedAt: t0 + 120 * MIN, interruptions: 0 }], t0 + 10 * MIN);
assert.strictEqual(r.focusedMinutes, 10);
r = focusReceipt([{ startedAt: t0 + 60 * MIN, endedAt: null, interruptions: 0 }], t0);
assert.strictEqual(r.empty, true);

// Non-finite values never reach the receipt
r = focusReceipt([{ startedAt: t0, endedAt: Infinity, interruptions: Infinity }], t0 + 10 * MIN);
assert.strictEqual(r.empty, true);

// Overlapping sessions union, never double-count
r = focusReceipt(
  [
    { startedAt: t0, endedAt: t0 + 60 * MIN, interruptions: 0 },
    { startedAt: t0, endedAt: t0 + 60 * MIN, interruptions: 0 },
  ],
  t0 + 120 * MIN,
);
assert.strictEqual(r.focusedMinutes, 60);
assert.strictEqual(r.sessions, 2);

console.log('focus-session: all tests pass');
