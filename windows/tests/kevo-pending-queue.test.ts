import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createPendingQueue, decideBusySend, enqueueFailureMessage, PENDING_QUEUE_CAP } from '../src/workspace/jarvis/kevo-pending-queue';

test('busy-send policy: idle runs now, busy queue waits', () => {
  assert.equal(decideBusySend({ running: false, mode: 'queue' }).action, 'run-now');
  assert.equal(decideBusySend({ running: true, mode: 'queue' }).action, 'queue');
});

test('busy-send policy: steer only where the turn accepts it, else honest queue fallback', () => {
  assert.equal(decideBusySend({ running: true, mode: 'steer', steerAvailable: true }).action, 'steer');
  const fallback = decideBusySend({ running: true, mode: 'steer', steerAvailable: false });
  assert.equal(fallback.action, 'queue');
  assert.match(fallback.reason, /cannot be steered/);
});

test('busy-send policy: interrupt stops then runs; unknown mode fails closed even when idle', () => {
  assert.equal(decideBusySend({ running: true, mode: 'interrupt' }).action, 'interrupt-then-run');
  for (const mode of ['send-anyway', '', null, undefined, 3, {}]) {
    assert.equal(decideBusySend({ running: true, mode }).action, 'refuse');
    assert.equal(decideBusySend({ running: false, mode }).action, 'refuse');
  }
});

test('queue keeps deterministic order and claims in that order', () => {
  const q = createPendingQueue();
  q.enqueue('first');
  q.enqueue('second');
  q.enqueue('urgent', { front: true });
  assert.deepEqual(q.list().map((m) => m.text), ['urgent', 'first', 'second']);
  assert.deepEqual(q.list().map((m) => m.seq), [3, 1, 2]);
  const claimed = q.claimNext();
  assert.equal(claimed.ok && claimed.message.text, 'urgent');
  assert.deepEqual(q.list().map((m) => m.text), ['first', 'second']);
});

test('pending messages can be edited, reordered and removed before they run', () => {
  const q = createPendingQueue();
  const a = q.enqueue('alpha');
  const b = q.enqueue('beta');
  const c = q.enqueue('gamma');
  assert.ok(a.ok && b.ok && c.ok);
  assert.equal(q.edit(b.message.id, 'beta, corrected'), true);
  assert.equal(q.move(c.message.id, 0), true);
  assert.deepEqual(q.list().map((m) => m.text), ['gamma', 'alpha', 'beta, corrected']);
  assert.equal(q.move(a.message.id, 99), true); // clamped to the end
  assert.deepEqual(q.list().map((m) => m.text), ['gamma', 'beta, corrected', 'alpha']);
  assert.equal(q.remove(b.message.id), true);
  assert.equal(q.remove(b.message.id), false);
  assert.equal(q.edit('nope', 'x'), false);
  assert.equal(q.edit(a.message.id, '   '), false);
  assert.deepEqual(q.list().map((m) => m.text), ['gamma', 'alpha']);
});

test('a message never executes twice: double claim and reused id are refused', () => {
  const q = createPendingQueue();
  const added = q.enqueue('run me once', { id: 'msg-1' });
  assert.ok(added.ok);
  assert.deepEqual(q.enqueue('same id again', { id: 'msg-1' }), { ok: false, reason: 'duplicate-id' });
  const first = q.claim('msg-1');
  assert.equal(first.ok && first.message.text, 'run me once');
  assert.deepEqual(q.claim('msg-1'), { ok: false, reason: 'already-consumed' });
  assert.deepEqual(q.enqueue('resurrected', { id: 'msg-1' }), { ok: false, reason: 'duplicate-id' });
  assert.equal(q.wasConsumed('msg-1'), true);
  assert.deepEqual(q.claimNext(), { ok: false, reason: 'empty' });
  assert.deepEqual(q.claim('never-existed'), { ok: false, reason: 'unknown-id' });
});

test('queue is bounded and refuses empty, over-long and unknown-mode sends', () => {
  const q = createPendingQueue(2);
  assert.ok(q.enqueue('one').ok);
  assert.ok(q.enqueue('two').ok);
  assert.deepEqual(q.enqueue('three'), { ok: false, reason: 'full' });
  assert.equal(q.size(), 2);
  const room = createPendingQueue();
  assert.deepEqual(room.enqueue('  '), { ok: false, reason: 'empty' });
  assert.deepEqual(room.enqueue('x'.repeat(2001)), { ok: false, reason: 'too-long' });
  assert.deepEqual(room.enqueue('hi', { mode: 'blast' }), { ok: false, reason: 'unknown-mode' });
  assert.equal(PENDING_QUEUE_CAP, 20);
});

test('list snapshots are copies; clear reports how many were dropped', () => {
  const q = createPendingQueue();
  q.enqueue('keep');
  q.list()[0].text = 'tampered';
  assert.equal(q.list()[0].text, 'keep');
  q.enqueue('also here');
  assert.equal(q.clear(), 2);
  assert.equal(q.size(), 0);
});

test('a non-empty queue counts as busy: a send queues behind it, never jumps it', () => {
  // thinking is already false while the previous answer is still being
  // spoken; the desk passes running = thinking || queue non-empty, so
  // the new send waits its turn instead of starving what is queued.
  const q = createPendingQueue();
  assert.equal(decideBusySend({ running: false || q.size() > 0, mode: 'queue' }).action, 'run-now');
  q.enqueue('waiting already');
  const decision = decideBusySend({ running: false || q.size() > 0, mode: 'queue' });
  assert.equal(decision.action, 'queue');
  assert.match(decision.reason, /Queued behind/);
  const behind = q.enqueue('sent while speaking');
  assert.equal(behind.ok && behind.position, 2);
  assert.deepEqual(q.list().map((m) => m.text), ['waiting already', 'sent while speaking']);
});

test('wiring: desk counts the queue as busy, drains after failed speech, keeps text on failure', () => {
  // Source scan, the pattern other desk wiring tests use.
  const desk = readFileSync(new URL('../src/workspace/jarvis/jarvis-command-desk.ts', import.meta.url), 'utf8');
  assert.match(desk, /running: thinking \|\| pendingQueue\.size\(\) > 0/);
  // Speech rejection is caught before the claim/drain below it.
  assert.match(desk, /try \{\s*await \(live \? live\.end\(\) : speaker\.speak\(reply\)\);\s*\} catch \{/);
  assert.match(desk, /if \(drainPendingQueue\(\)\) return;/);
  // The input is cleared only on a successful enqueue.
  assert.match(desk, /if \(queued\.ok\) \{\s*typeInput\.value = '';/);
  assert.match(desk, /enqueueFailureMessage\(queued\.reason\)/);
});

test('auto-ids skip explicit and consumed ids instead of colliding with them', () => {
  const q = createPendingQueue();
  assert.ok(q.enqueue('explicit', { id: 'pq-2' }).ok);
  const first = q.enqueue('auto one');
  const second = q.enqueue('auto two'); // pq-2 is taken: must skip, not refuse
  assert.equal(first.ok && first.message.id, 'pq-1');
  assert.equal(second.ok && second.message.id, 'pq-3');
  const spent = createPendingQueue();
  assert.ok(spent.enqueue('explicit', { id: 'pq-1' }).ok);
  assert.ok(spent.claimNext().ok);
  const after = spent.enqueue('auto after claim'); // pq-1 consumed: skip it
  assert.equal(after.ok && after.message.id, 'pq-2');
});

test('an invalid cap fails closed instead of silently widening; failure wording is honest', () => {
  for (const cap of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => createPendingQueue(cap), RangeError, String(cap));
  }
  const one = createPendingQueue(1);
  assert.ok(one.enqueue('only').ok);
  assert.deepEqual(one.enqueue('extra'), { ok: false, reason: 'full' });
  assert.match(enqueueFailureMessage('full'), /Queue is full/);
  for (const reason of ['empty', 'too-long', 'duplicate-id', 'unknown-mode'] as const) {
    assert.doesNotMatch(enqueueFailureMessage(reason), /full/, reason);
    assert.match(enqueueFailureMessage(reason), /not queued|nothing was queued|not queued twice/, reason);
  }
});

test('consumed-id memory ages out after the last 200 claims, as documented', () => {
  const q = createPendingQueue();
  for (let i = 0; i < 201; i++) {
    assert.ok(q.enqueue(`m${i}`, { id: `id-${i}` }).ok);
    assert.ok(q.claimNext().ok);
  }
  assert.equal(q.wasConsumed('id-0'), false); // aged out
  assert.equal(q.wasConsumed('id-200'), true); // still remembered
  assert.deepEqual(q.claim('id-200'), { ok: false, reason: 'already-consumed' });
});
