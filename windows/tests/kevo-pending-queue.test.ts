import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { claimNextWhenIdle, createPendingQueue, createTurnGate, decideBusySend, enqueueFailureMessage, PENDING_QUEUE_CAP } from '../src/workspace/jarvis/kevo-pending-queue';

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
  // Merged with the voice loop: either gate (JobGate flag or turn gate) counts as busy.
  assert.match(desk, /running: thinking \|\| isThinking\(\) \|\| pendingQueue\.size\(\) > 0/);
  // Speech rejection is caught; the drain lives in the turn's finally,
  // gated on that turn still being current.
  assert.match(desk, /await live\.end\(\);[\s\S]*?await speaker\.speak\(reply\);[\s\S]*?\} catch \{/);
  assert.match(desk, /if \(turnGate\.finish\(asked\)\) \{/);
  assert.match(desk, /if \(turnGate\.endThinking\(asked\)\) kevoRunStatus\.finish/);
  // Thinking clears only through its owning gate; stale turns are
  // checked against both tokens before speaking or draining.
  assert.match(desk, /if \(jobs\.finishThinking\(job\)\) thinking = false;/);
  assert.match(desk, /job !== turn \|\| !turnGate\.isCurrent\(asked\)/);
  assert.doesNotMatch(desk, /asked !== turn/);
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

test('Stop, restart, queue: the stale turn clears nothing and drains nothing', () => {
  // The desk itself needs DOM/Tauri/speaker, so this drives the same
  // gate + queue + claim primitives the desk delegates to, in the
  // desk's sequence; the wiring scan above pins the desk to them.
  const gate = createTurnGate();
  const q = createPendingQueue();
  const stale = gate.begin(); // first turn thinking
  assert.equal(decideBusySend({ running: gate.thinking() || q.size() > 0, mode: 'queue' }).action, 'queue');
  assert.ok(q.enqueue('queued behind first').ok);
  gate.stop(); // Stop: stale turn invalidated, queue dropped with it
  assert.equal(q.clear(), 1);
  const newer = gate.begin(); // restart runs now
  assert.ok(q.enqueue('queued behind newer').ok);
  // The stale turn finally returns late: it must not clear the newer
  // turn's thinking, and it owns no drain, so nothing is claimed into
  // a concurrent turn and the newer answer is not discarded.
  assert.equal(gate.endThinking(stale), false);
  assert.equal(gate.thinking(), true);
  assert.equal(gate.finish(stale), false);
  assert.equal(claimNextWhenIdle(q, gate), null); // busy: no concurrent claim
  assert.deepEqual(q.list().map((m) => m.text), ['queued behind newer']);
  // The newer turn owns draining: it claims the queued message once.
  assert.equal(gate.endThinking(newer), true);
  assert.equal(gate.finish(newer), true);
  const claimed = claimNextWhenIdle(q, gate);
  assert.equal(claimed?.text, 'queued behind newer');
  assert.equal(claimNextWhenIdle(q, gate), null);
  assert.equal(q.size(), 0);
});

test('a throw after the answer, or in a claimed turn prefix, still drains the queue', async () => {
  // Same primitives and try/finally shape as the desk turn: finish in
  // the finally drains on the current turn, closing every throw path
  // (a non-empty queue counts as busy, so a stranded queue would
  // never drain again).
  const gate = createTurnGate();
  const q = createPendingQueue();
  const ran: string[] = [];
  async function turn(text: string, failAt?: 'prefix' | 'post'): Promise<void> {
    const asked = gate.begin();
    try {
      if (failAt === 'prefix') throw new Error('prefix boom');
      gate.endThinking(asked); // answer written; post-processing follows
      if (failAt === 'post') throw new Error('post boom');
      ran.push(text);
    } finally {
      if (gate.finish(asked)) {
        const next = claimNextWhenIdle(q, gate);
        if (next) await turn(next.text, next.text === 'second' ? 'prefix' : undefined).catch(() => {});
      }
    }
  }
  assert.ok(q.enqueue('second').ok);
  assert.ok(q.enqueue('third').ok);
  // First turn throws in post-processing; second is claimed and
  // throws in its synchronous prefix; third must still run.
  await assert.rejects(turn('first', 'post'), /post boom/);
  assert.deepEqual(ran, ['third']);
  assert.equal(q.size(), 0);
  assert.equal(gate.thinking(), false);
});

test('interrupt: front-enqueued request runs next, waiting queue keeps its order behind it', () => {
  const gate = createTurnGate();
  const q = createPendingQueue();
  const running = gate.begin();
  assert.ok(q.enqueue('waiting one').ok);
  assert.ok(q.enqueue('waiting two', { source: 'link' }).ok);
  assert.equal(decideBusySend({ running: true, mode: 'interrupt' }).action, 'interrupt-then-run');
  // Desk order: enqueue at the front first, only then abandon the turn.
  const queued = q.enqueue('interrupt now', { mode: 'interrupt', front: true });
  assert.equal(queued.ok && queued.position, 1);
  gate.stop(); // interruptCurrent: stale turn owns nothing
  assert.equal(gate.finish(running), false);
  const claimed = claimNextWhenIdle(q, gate);
  assert.equal(claimed?.text, 'interrupt now');
  assert.deepEqual(q.list().map((m) => m.text), ['waiting one', 'waiting two']);
  assert.deepEqual(q.list().map((m) => m.source), ['typed', 'link']);
});

test('interrupt refused by a full queue never stops the running turn', () => {
  const gate = createTurnGate();
  const q = createPendingQueue(1);
  const running = gate.begin();
  assert.ok(q.enqueue('only slot').ok);
  const refused = q.enqueue('interrupt now', { mode: 'interrupt', front: true });
  assert.deepEqual(refused, { ok: false, reason: 'full' });
  // The desk interrupts only after a successful enqueue, so the
  // running turn is still current and still owns draining.
  assert.equal(gate.isCurrent(running), true);
  assert.equal(gate.thinking(), true);
  assert.deepEqual(q.list().map((m) => m.text), ['only slot']);
});

test('link and voice sends carry their source; unknown sources read as typed', () => {
  const q = createPendingQueue();
  q.enqueue('from phone', { source: 'link' });
  q.enqueue('spoken', { source: 'voice' });
  q.enqueue('typed here');
  assert.deepEqual(q.list().map((m) => m.source), ['link', 'voice', 'typed']);
});

test('wiring: queue panel, busy-mode control, interrupt, link and voice joins, honest steer', () => {
  const desk = readFileSync(new URL('../src/workspace/jarvis/jarvis-command-desk.ts', import.meta.url), 'utf8');
  const panel = readFileSync(new URL('../src/workspace/jarvis/kevo-pending-queue-panel.ts', import.meta.url), 'utf8');
  // Panel mounted in the desk and re-rendered on enqueue/drain/stop.
  assert.match(desk, /createPendingQueuePanel\(pendingQueue/);
  assert.match(desk, /root\.append\(hud\.root, typeBox, queuePanel\.root/);
  assert.ok((desk.match(/queuePanel\.render\(\)/g) ?? []).length >= 5, 'panel re-renders on queue changes');
  // Panel controls do the real queue work: edit, move both ways, remove, position shown.
  assert.match(panel, /queue\.edit\(message\.id, input\.value\)/);
  assert.match(panel, /queue\.move\(message\.id, index - 1\)/);
  assert.match(panel, /queue\.move\(message\.id, index \+ 1\)/);
  assert.match(panel, /queue\.remove\(message\.id\)/);
  assert.match(panel, /Position \$\{index \+ 1\} of \$\{items\.length\}/);
  // Capture-inbox text is labelled, never shown or editable in the panel.
  assert.match(desk, /captureInboxTurn\(message\.text\) !== null/);
  assert.match(desk, /text: 'Capture inbox request', editable: false/);
  // Busy-mode control offers all three modes; steer carries its honest
  // fallback in the control and the panel, and steerAvailable is false.
  assert.match(desk, /'Queue if busy'/);
  assert.match(desk, /'Steer if busy \(queues — not available yet\)'/);
  assert.match(desk, /'Interrupt & run if busy'/);
  assert.match(desk, /steerAvailable: false/);
  assert.match(panel, /Steering the running answer is not available yet/);
  assert.doesNotMatch(desk, /steerAvailable: true/);
  // Interrupt enqueues at the front before abandoning the turn.
  const interruptAt = desk.indexOf("decision.action === 'interrupt-then-run'");
  assert.ok(interruptAt > 0);
  const interruptBlock = desk.slice(interruptAt, interruptAt + 700);
  assert.ok(interruptBlock.indexOf("front: true") < interruptBlock.indexOf('interruptCurrent()'),
    'enqueue must precede interrupt so a full queue stops nothing');
  // Link-bus and voice sends join the same queue with their source.
  assert.match(desk, /pendingQueue\.enqueue\(clean, \{ source: 'link' \}\)/);
  assert.match(desk, /pendingQueue\.enqueue\(request, \{ source: 'voice' \}\)/);
  assert.match(desk, /Queued \(\$\{queued\.position\} waiting\)\. It will run in order/);
});
