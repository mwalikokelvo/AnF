import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceTask, cancelTask, createTask, handoffPacket, isDue, loadCheckpoint,
  parseSteps, pauseTask, pickRunnable, recoverOnLaunch, renderTaskText,
  resumeTask, saveCheckpoint, taskFromHandoff,
  type BgState, type BgStore,
} from '../../shared/domain/background-agent.js';

function mapStore(): BgStore & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
}
const H = 3_600_000;

test('synthetic long task: checkpoint -> kill -> resume -> done across simulated restart, >24h span labelled simulated', () => {
  const store = mapStore();
  const t0 = Date.UTC(2026, 11, 26, 9);
  const task = createTask({
    id: 'sim-1', title: 'Overnight research', now: t0, clockMode: 'simulated',
    steps: parseSteps('Gather sources\nSummarise\nDraft\nPolish\nFile'),
    budget: { maxTokens: 100000, maxMinutes: 60 * 72 },
  });
  const state: BgState = { tasks: [task] };
  // Accelerated clock: one step every 7 simulated hours.
  let now = t0;
  advanceTask(task, now); now += 7 * H;
  advanceTask(task, now); now += 7 * H;
  saveCheckpoint(store, state, now);
  assert.equal(task.cursor, 2);

  // Kill: only the checkpoint survives. Relaunch 10 simulated hours later.
  now += 10 * H;
  const recovered = recoverOnLaunch(store, now);
  assert.equal(recovered.corruptReason, '');
  const resumed = recovered.state.tasks[0];
  assert.equal(resumed.cursor, 2, 'resumes from proven step, not from scratch');
  assert.ok(resumed.receipts.some((r) => r.event === 'resumed-after-restart'));
  assert.ok(recovered.notifications.some((n) => n.type === 'resumed'));

  let last;
  while (resumed.status !== 'done') {
    last = advanceTask(resumed, now);
    saveCheckpoint(store, recovered.state, now);
    now += 7 * H;
  }
  const spanH = (now - 7 * H - t0) / H;
  assert.ok(spanH > 24, `simulated span ${spanH}h exceeds 24h`);
  assert.ok(last!.notifications.some((n) => n.type === 'done'));
  const text = renderTaskText(resumed);
  assert.match(text, /SIMULATED clock \(not a real elapsed run\)/);
  assert.match(text, /\[SIMULATED clock\]/);
  // Checkpoint after done reloads as done.
  const again = loadCheckpoint(store);
  assert.ok(again.ok && again.state.tasks[0].status === 'done');
});

test('send/delete/purchase pause for review; approval runs exactly that step', () => {
  const t0 = 1_000_000;
  const task = createTask({
    title: 'Mail run', now: t0,
    steps: parseSteps('Draft the note\nsend: the note to the list\ndelete: the old draft\npurchase: stamps'),
  });
  advanceTask(task, t0);
  assert.equal(task.cursor, 1);
  const paused = advanceTask(task, t0 + 1000);
  assert.equal(task.status, 'awaiting-review');
  assert.equal(task.cursor, 1, 'risky step did not run');
  assert.ok(paused.notifications.some((n) => n.type === 'awaiting-review'));
  // Advancing without approval changes nothing.
  advanceTask(task, t0 + 2000);
  assert.equal(task.cursor, 1);
  advanceTask(task, t0 + 3000, { approveReview: true });
  assert.equal(task.cursor, 2);
  assert.equal(task.status, 'running');
  // Next risky step pauses again.
  advanceTask(task, t0 + 4000);
  assert.equal(task.status, 'awaiting-review');
  assert.match(task.receipts.at(-1)!.detail, /nothing sent, deleted or bought/);
});

test('budget overrun is named in receipt and blocked task notifies', () => {
  const t0 = 2_000_000;
  const task = createTask({
    title: 'Cheap task', now: t0,
    steps: parseSteps('One\nTwo\nThree'),
    budget: { maxTokens: 900, maxMinutes: 600 },
  });
  advanceTask(task, t0); // 500 tokens
  const r = advanceTask(task, t0 + 1000); // 1000 > 900
  assert.equal(task.status, 'blocked');
  assert.match(task.blockedReason, /token budget overrun: spent 1000 of 900/);
  assert.ok(r.notifications.some((n) => n.type === 'blocked' && /overrun/.test(n.message)));
  assert.match(renderTaskText(task), /Blocked: token budget overrun/);
  // Raising the budget resumes from the proven cursor.
  assert.ok(resumeTask(task, t0 + 2000, { raiseBudget: { maxTokens: 5000 } }));
  advanceTask(task, t0 + 3000);
  assert.equal(task.status, 'done');

  const slow = createTask({
    title: 'Slow task', now: t0, steps: parseSteps('One\nTwo'),
    budget: { maxTokens: 100000, maxMinutes: 30 },
  });
  advanceTask(slow, t0);
  const r2 = advanceTask(slow, t0 + 31 * 60_000);
  assert.equal(slow.status, 'blocked');
  assert.match(slow.blockedReason, /time budget overrun/);
  assert.ok(r2.notifications.some((n) => n.type === 'blocked'));
});

test('corrupt checkpoint fails closed and never fakes progress', () => {
  const store = mapStore();
  const task = createTask({ title: 'X', now: 5, steps: parseSteps('One\nTwo') });
  advanceTask(task, 5);
  saveCheckpoint(store, { tasks: [task] }, 6);
  const raw = store.map.get('anf-background-agent-v1')!;
  store.map.set('anf-background-agent-v1', raw.replace('One', 'Hax'));
  const loaded = loadCheckpoint(store);
  assert.equal(loaded.ok, false);
  const recovered = recoverOnLaunch(store, 100);
  assert.equal(recovered.state.tasks.length, 0, 'no invented tasks');
  assert.match(recovered.corruptReason, /checksum mismatch/);
  assert.ok(recovered.notifications.some((n) => n.type === 'blocked'));
  store.map.set('anf-background-agent-v1', '{broken');
  assert.equal(loadCheckpoint(store).ok, false);
  store.map.delete('anf-background-agent-v1');
  const empty = loadCheckpoint(store);
  assert.ok(empty.ok && empty.state.tasks.length === 0);
});

test('pause/resume/cancel transitions guard terminal states', () => {
  const t0 = 3_000_000;
  const task = createTask({ title: 'P', now: t0, steps: parseSteps('One\nTwo') });
  advanceTask(task, t0);
  assert.ok(pauseTask(task, t0 + 1));
  assert.equal(advanceTask(task, t0 + 2).progressed, false);
  assert.ok(resumeTask(task, t0 + 3));
  advanceTask(task, t0 + 4);
  assert.equal(task.status, 'done');
  assert.equal(pauseTask(task, t0 + 5), false);
  assert.equal(cancelTask(task, t0 + 5), false);
  const other = createTask({ title: 'C', now: t0, steps: parseSteps('One') });
  assert.ok(cancelTask(other, t0));
  assert.equal(advanceTask(other, t0).progressed, false);
});

test('multi-task queue respects FIFO, due time and concurrency cap', () => {
  const t0 = 4_000_000;
  const mk = (id: string, at: number, nextRunAt = t0) => createTask({
    id, title: id, now: at, steps: parseSteps('One'),
    schedule: { kind: 'once', nextRunAt },
  });
  const state: BgState = { tasks: [mk('b', t0 + 2), mk('a', t0 + 1), mk('c', t0 + 3), mk('later', t0, t0 + H)] };
  assert.deepEqual(pickRunnable(state, t0, 2).map((t) => t.id), ['a', 'b']);
  assert.equal(isDue(state.tasks[3], t0), false);
  state.tasks[1].status = 'running';
  assert.deepEqual(pickRunnable(state, t0, 2).map((t) => t.id), ['b']);
});

test('recurring task reschedules itself; missed run while closed is named on launch', () => {
  const store = mapStore();
  const t0 = Date.UTC(2026, 11, 26, 8);
  const task = createTask({
    title: 'Daily digest', now: t0, steps: parseSteps('Collect\nWrite'),
    schedule: { kind: 'daily', nextRunAt: t0 },
  });
  advanceTask(task, t0);
  const r = advanceTask(task, t0 + 1000);
  assert.equal(task.status, 'queued', 'recurring task re-queues');
  assert.equal(task.runCount, 1);
  assert.equal(task.cursor, 0);
  assert.equal(task.schedule.nextRunAt, t0 + 1000 + 24 * H);
  assert.ok(r.notifications.some((n) => n.type === 'done'));
  saveCheckpoint(store, { tasks: [task] }, t0 + 1000);
  // App closed for 3 days: missed schedule named, task due now.
  const recovered = recoverOnLaunch(store, t0 + 3 * 24 * H);
  assert.ok(recovered.notifications.some((n) => n.type === 'missed-schedule'));
  assert.ok(recovered.state.tasks[0].receipts.some((x) => x.event === 'missed-schedule'));
});

test('live-loop handoff packet round-trips cursor, budget and receipts', () => {
  const t0 = 5_000_000;
  const task = createTask({
    title: 'Hand me over', now: t0, steps: parseSteps('One\nsend: it'),
    budget: { maxTokens: 1234, maxMinutes: 45 },
  });
  advanceTask(task, t0);
  const packet = handoffPacket(task);
  assert.equal(packet.to, 'live-loop');
  const back = taskFromHandoff(JSON.parse(JSON.stringify(packet)), t0 + 10);
  assert.ok(back);
  assert.equal(back!.cursor, 1);
  assert.equal(back!.budget.maxTokens, 1234);
  assert.ok(back!.receipts.some((r) => r.event === 'handoff-received'));
  // Review gate survives the handoff.
  advanceTask(back!, t0 + 20);
  assert.equal(back!.status, 'awaiting-review');
  assert.equal(taskFromHandoff({ kind: 'nope' }, t0), null);
  assert.equal(taskFromHandoff(null, t0), null);
});

test('blocked and awaiting-review tasks re-notify on launch', () => {
  const store = mapStore();
  const t0 = 6_000_000;
  const blocked = createTask({
    title: 'B', now: t0, steps: parseSteps('One\nTwo'),
    budget: { maxTokens: 100, maxMinutes: 60 },
  });
  advanceTask(blocked, t0);
  const waiting = createTask({ title: 'W', now: t0, steps: parseSteps('send: hi') });
  advanceTask(waiting, t0);
  saveCheckpoint(store, { tasks: [blocked, waiting] }, t0);
  const recovered = recoverOnLaunch(store, t0 + H);
  assert.ok(recovered.notifications.some((n) => n.type === 'blocked' && /overrun/.test(n.message)));
  assert.ok(recovered.notifications.some((n) => n.type === 'awaiting-review'));
});
