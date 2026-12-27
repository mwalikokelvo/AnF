import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceTask, attestStep, backupCheckpoint, BG_BACKUP_KEY, BG_EXECUTED_KEY,
  BG_NOTES_KEY, BG_STORAGE_KEY, cancelTask, createLocalExecutor, createTask,
  handoffPacket, isBudgetBlocked, isDue, loadCheckpoint, MAX_BG_LOCAL_ENTRIES,
  MAX_BG_RECEIPTS, MAX_BG_STEPS, MAX_BG_TASKS, osNotificationText, parseSteps,
  pauseTask, pickRunnable, recoverOnLaunch, renderTaskText, resumeTask,
  saveCheckpoint, taskFromHandoff, verifiedBackupKey, type BgState, type BgStore,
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
const localExec = () => createLocalExecutor(mapStore(), () => {});
const approve = (t: {cursor:number; steps:{label:string}[]}) =>
  ({stepIndex: t.cursor, label: t.steps[t.cursor].label});

test('synthetic long task: checkpoint -> kill -> resume -> done across simulated restart, >24h span labelled simulated', () => {
  const store = mapStore();
  const t0 = Date.UTC(2026, 11, 26, 9);
  const task = createTask({
    id: 'sim-1', title: 'Overnight research', now: t0, clockMode: 'simulated',
    steps: parseSteps('note: Gather sources\nnote: Summarise\ndraft: Draft\nnote: Polish\nnote: File'),
    budget: { maxTokens: 100000, maxMinutes: 60 * 72 },
  });
  const state: BgState = { tasks: [task] };
  // Accelerated clock: one step every 7 simulated hours.
  let now = t0;
  advanceTask(task, now, {executor: localExec()}); now += 7 * H;
  advanceTask(task, now, {executor: localExec()}); now += 7 * H;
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
    last = advanceTask(resumed, now, {executor: localExec()});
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

test('no fake execution: plain and send steps become proposals, never done', () => {
  const t0 = 1_000_000;
  const store = mapStore();
  const task = createTask({ title: 'Mail run', now: t0,
    steps: parseSteps('note: draft the note\nResearch the topic\nsend: the note to the list') });
  const exec = createLocalExecutor(store, () => {});
  advanceTask(task, t0, { executor: exec });
  assert.equal(task.cursor, 1);
  assert.match(store.map.get(BG_NOTES_KEY)!, /draft the note/, 'note really saved');
  // Plain work step: no executor exists, so proposal — not done.
  const r = advanceTask(task, t0 + 1000, { executor: exec });
  assert.equal(task.status, 'proposal');
  assert.equal(task.cursor, 1, 'proposal step not marked done');
  assert.equal(r.progressed, false);
  assert.ok(r.notifications.some((n) => n.type === 'proposal' && /not been done/.test(n.message)));
  assert.match(task.receipts.at(-1)!.detail, /NOT done; no executor/);
  // Advancing a proposal does nothing; only user attestation moves it.
  assert.equal(advanceTask(task, t0 + 2000, { executor: exec }).progressed, false);
  assert.equal(attestStep(task, t0 + 3000, { stepIndex: 0, label: 'wrong' }).progressed, false);
  assert.equal(task.cursor, 1);
  assert.ok(attestStep(task, t0 + 4000, approve(task)).progressed);
  assert.equal(task.cursor, 2);
  assert.match(task.receipts.at(-1)!.detail, /app did not execute it/);
  // Send step pauses for review; approval records a proposal, sends nothing.
  advanceTask(task, t0 + 5000, { executor: exec });
  assert.equal(task.status, 'awaiting-review');
  assert.equal(task.cursor, 2);
  advanceTask(task, t0 + 6000, { executor: exec, approveReview: approve(task) });
  assert.equal(task.status, 'proposal', 'approved send is a proposal, not sent/done');
  assert.equal(task.cursor, 2);
  assert.ok(task.receipts.some((x) => x.event === 'review-approved'));
  attestStep(task, t0 + 7000, approve(task));
  assert.equal(task.status, 'done');
});

test('approval is bound to the specific step awaiting review', () => {
  const t0 = 1_500_000;
  const task = createTask({ title: 'A', now: t0, steps: parseSteps('send: one\nsend: two') });
  // Approval while merely queued must not skip the review gate.
  advanceTask(task, t0, { approveReview: { stepIndex: 0, label: 'one' } });
  assert.equal(task.status, 'awaiting-review');
  assert.equal(task.cursor, 0);
  // Wrong step/label approval is rejected and receipted.
  advanceTask(task, t0 + 1, { approveReview: { stepIndex: 1, label: 'two' } });
  assert.equal(task.status, 'awaiting-review');
  assert.match(task.receipts.at(-1)!.event, /approval-rejected/);
  advanceTask(task, t0 + 2, { approveReview: { stepIndex: 0, label: 'two' } });
  assert.equal(task.status, 'awaiting-review');
  // Exact approval works once, for that step only.
  advanceTask(task, t0 + 3, { approveReview: approve(task) });
  assert.equal(task.status, 'proposal');
  attestStep(task, t0 + 4, approve(task));
  advanceTask(task, t0 + 5);
  assert.equal(task.status, 'awaiting-review', 'second send pauses again');
});

test('local executor: notify/draft really run; storage failure blocks, never done', () => {
  const t0 = 1_600_000;
  const seen: string[] = [];
  const store = mapStore();
  const task = createTask({ title: 'L', now: t0,
    steps: parseSteps('notify: stretch\ndraft: hello world') });
  const exec = createLocalExecutor(store, (t) => seen.push(t));
  advanceTask(task, t0, { executor: exec });
  assert.deepEqual(seen, ['stretch']);
  advanceTask(task, t0 + 1, { executor: exec });
  assert.equal(task.status, 'done');
  // No notify surface -> no executor -> proposal.
  const noNotify = createTask({ title: 'N', now: t0, steps: parseSteps('notify: hi') });
  advanceTask(noNotify, t0, { executor: createLocalExecutor(mapStore()) });
  assert.equal(noNotify.status, 'proposal');
  // Failing storage -> blocked, cursor unmoved.
  const bad: BgStore = { getItem: () => null,
    setItem: () => { throw new Error('full'); }, removeItem: () => {} };
  const failing = createTask({ title: 'F', now: t0, steps: parseSteps('note: x') });
  const r = advanceTask(failing, t0, { executor: createLocalExecutor(bad) });
  assert.equal(failing.status, 'blocked');
  assert.equal(failing.cursor, 0);
  assert.match(failing.blockedReason, /could not be saved/);
  assert.ok(r.notifications.some((n) => n.type === 'blocked'));
  // Executor that throws is caught the same way.
  const throwing = createTask({ title: 'T', now: t0, steps: parseSteps('note: x') });
  advanceTask(throwing, t0, { executor: () => { throw new Error('boom'); } });
  assert.equal(throwing.status, 'blocked');
  assert.equal(throwing.cursor, 0);
});

test('budget enforced before the step (final included); spend labelled estimate', () => {
  const t0 = 2_000_000;
  const estExec = () => ({ ok: true, detail: 'ran (test executor)' });
  const task = createTask({ title: 'Cheap', now: t0,
    steps: parseSteps('note: One\nnote: Two'),
    budget: { maxTokens: 900, maxMinutes: 600 } });
  advanceTask(task, t0, { executor: estExec }); // est. 500
  const r = advanceTask(task, t0 + 1000, { executor: estExec }); // 500+500 > 900
  assert.equal(task.status, 'blocked');
  assert.equal(task.cursor, 1, 'final step blocked BEFORE running, not done');
  assert.match(task.blockedReason, /would be exceeded.*\(estimate\)/);
  assert.ok(r.notifications.some((n) => n.type === 'blocked'));
  assert.match(renderTaskText(task), /estimate/);
  assert.ok(isBudgetBlocked(task));
  // Plain resume does not raise; it re-blocks. Explicit raise resumes.
  assert.ok(resumeTask(task, t0 + 2000));
  assert.equal(task.budget.maxTokens, 900, 'Resume never doubles silently');
  advanceTask(task, t0 + 3000, { executor: estExec });
  assert.equal(task.status, 'blocked');
  assert.ok(resumeTask(task, t0 + 4000, { raiseBudget: { maxTokens: 5000 } }));
  assert.match(task.receipts.at(-1)!.detail, /explicitly raised 900 -> 5000/);
  advanceTask(task, t0 + 5000, { executor: estExec });
  assert.equal(task.status, 'done');

  // Actuals over budget after a real run: blocked, not done, even at end.
  const over = createTask({ title: 'Over', now: t0, steps: parseSteps('note: One'),
    budget: { maxTokens: 900, maxMinutes: 600 } });
  advanceTask(over, t0, { executor: () => ({ ok: true, detail: 'ran', actualTokens: 5000 }) });
  assert.equal(over.status, 'blocked');
  assert.match(over.blockedReason, /token budget overrun: spent 5000 of 900/);

  // Time budget: active time only.
  const slow = createTask({ title: 'Slow', now: t0, steps: parseSteps('note: One\nnote: Two'),
    budget: { maxTokens: 100000, maxMinutes: 30 } });
  advanceTask(slow, t0, { executor: localExec() });
  const r2 = advanceTask(slow, t0 + 31 * 60_000, { executor: localExec() });
  assert.equal(slow.status, 'blocked');
  assert.match(slow.blockedReason, /time budget overrun.*closed-app time excluded/);
  assert.ok(r2.notifications.some((n) => n.type === 'blocked'));
  // Raise ignored when not budget-blocked (paused task).
  const paused = createTask({ title: 'P', now: t0, steps: parseSteps('note: One') });
  pauseTask(paused, t0);
  resumeTask(paused, t0 + 1, { raiseBudget: { maxTokens: 999999 } });
  assert.equal(paused.budget.maxTokens, 20000);
  assert.match(paused.receipts.at(-1)!.detail, /raise ignored/);
});

test('closed-app time is excluded from the time budget on recovery', () => {
  const store = mapStore();
  const t0 = 2_500_000;
  const task = createTask({ title: 'Closed', now: t0,
    steps: parseSteps('note: One\nnote: Two'),
    budget: { maxTokens: 100000, maxMinutes: 30 } });
  advanceTask(task, t0, { executor: localExec() });
  saveCheckpoint(store, { tasks: [task] }, t0 + 60_000);
  const recovered = recoverOnLaunch(store, t0 + 10 * H); // closed 10h
  const back = recovered.state.tasks[0];
  assert.equal(back.status, 'queued');
  assert.ok(back.elapsedMs <= 60_000, `elapsed ${back.elapsedMs} excludes closed gap`);
  advanceTask(back, t0 + 10 * H + 1000, { executor: localExec() });
  assert.equal(back.status, 'done', 'not time-blocked by closed-app hours');
  assert.match(back.receipts.find((r) => r.event === 'resumed-after-restart')!.detail,
    /no steps ran meanwhile/);
});

test('corrupt checkpoint fails closed, is backed up, never overwritten', () => {
  const store = mapStore();
  const task = createTask({ title: 'X', now: 5, steps: parseSteps('note: One') });
  advanceTask(task, 5, { executor: localExec() });
  saveCheckpoint(store, { tasks: [task] }, 6);
  const raw = store.map.get('anf-background-agent-v1')!;
  store.map.set('anf-background-agent-v1', raw.replace('One', 'Hax'));
  assert.equal(loadCheckpoint(store).ok, false);
  const recovered = recoverOnLaunch(store, 100);
  assert.equal(recovered.state.tasks.length, 0);
  assert.match(recovered.corruptReason, /checksum mismatch.*not authentication/);
  assert.equal(store.map.get(BG_BACKUP_KEY), store.map.get('anf-background-agent-v1'),
    'corrupt checkpoint backed up for export');
  assert.match(recovered.notifications[0].message, /backed up \(verified by readback\), not overwritten/);
  // Null / non-object envelopes are corrupt results, never throws.
  for (const bad of ['null', '42', '"text"', '[1]', '{"v":1}', '{broken']) {
    store.map.set('anf-background-agent-v1', bad);
    assert.equal(loadCheckpoint(store).ok, false, bad);
  }
  store.map.delete('anf-background-agent-v1');
  const empty = loadCheckpoint(store);
  assert.ok(empty.ok && empty.state.tasks.length === 0);
});

test('unknown step kind and malformed receipts fail closed, not downgraded', () => {
  const store = mapStore();
  const task = createTask({ title: 'U', now: 5, steps: parseSteps('note: One') });
  const payload = JSON.parse(JSON.stringify({ tasks: [task] }));
  payload.tasks[0].steps[0].kind = 'teleport';
  // Re-checksum so only the shape validation can catch it.
  const { checksum } = requireChecksum();
  const text = JSON.stringify(payload);
  store.map.set('anf-background-agent-v1',
    JSON.stringify({ v: 1, savedAt: 6, payload: text, checksum: checksum(text) }));
  const loaded = loadCheckpoint(store);
  assert.equal(loaded.ok, false);
  assert.match(!loaded.ok ? loaded.reason : '', /unknown step kind "teleport"/);
  payload.tasks[0].steps[0].kind = 'work';
  payload.tasks[0].receipts = [{ at: 'soon', event: 'x', detail: 'y' }];
  const text2 = JSON.stringify(payload);
  store.map.set('anf-background-agent-v1',
    JSON.stringify({ v: 1, savedAt: 6, payload: text2, checksum: checksum(text2) }));
  assert.equal(loadCheckpoint(store).ok, false, 'malformed receipt rejected');
  // Handoff with unknown kind is refused too.
  payload.tasks[0].steps[0].kind = 'teleport';
  payload.tasks[0].receipts = [];
  assert.equal(taskFromHandoff(
    { kind: 'anf-background-handoff', v: 1, to: 'live-loop', task: payload.tasks[0] }, 10), null);
});
function requireChecksum(): { checksum: (t: string) => string } {
  // Imported lazily via the module under test's public surface.
  return { checksum: (t: string) => {
    let h1 = 0x811c9dc5;
    for (let i = 0; i < t.length; i++) { h1 ^= t.charCodeAt(i); h1 = Math.imul(h1, 0x01000193) >>> 0; }
    return `${t.length.toString(36)}.${h1.toString(36)}`;
  } };
}

test('caps: tasks/steps/receipts truncated with named truncation', () => {
  const t0 = 2_600_000;
  const many = createTask({ title: 'Many', now: t0,
    steps: parseSteps(Array.from({ length: MAX_BG_STEPS + 5 }, (_, i) => `note: s${i}`).join('\n')) });
  assert.equal(many.steps.length, MAX_BG_STEPS);
  assert.match(many.receipts[0].detail, /steps truncated: kept first 100 of 105/);
  const store = mapStore();
  const tasks = Array.from({ length: MAX_BG_TASKS + 3 }, (_, i) =>
    createTask({ id: `t${i}`, title: `T${i}`, now: t0, steps: parseSteps('note: x') }));
  const truncations = saveCheckpoint(store, { tasks }, t0);
  assert.match(truncations.join(';'), /tasks truncated: kept first 50 of 53/);
  const loaded = loadCheckpoint(store);
  assert.ok(loaded.ok && loaded.state.tasks.length === MAX_BG_TASKS);
  // Receipt cap keeps a named truncation marker.
  const chatty = createTask({ title: 'Chatty', now: t0, steps: parseSteps('note: x') });
  for (let i = 0; i < MAX_BG_RECEIPTS + 20; i++) {
    chatty.status = 'queued'; pauseTask(chatty, t0 + i); resumeTask(chatty, t0 + i);
  }
  assert.ok(chatty.receipts.length <= MAX_BG_RECEIPTS);
  assert.ok(chatty.receipts.some((r) => r.event === 'receipts-truncated' &&
    /oldest receipt\(s\) truncated/.test(r.detail)));
});

test('pause/resume/cancel transitions guard terminal states', () => {
  const t0 = 3_000_000;
  const task = createTask({ title: 'P', now: t0, steps: parseSteps('note: One\nnote: Two') });
  advanceTask(task, t0, { executor: localExec() });
  assert.ok(pauseTask(task, t0 + 1));
  assert.equal(advanceTask(task, t0 + 2, { executor: localExec() }).progressed, false);
  assert.ok(resumeTask(task, t0 + 3));
  advanceTask(task, t0 + 4, { executor: localExec() });
  assert.equal(task.status, 'done');
  assert.equal(pauseTask(task, t0 + 5), false);
  assert.equal(cancelTask(task, t0 + 5), false);
  const other = createTask({ title: 'C', now: t0, steps: parseSteps('note: One') });
  assert.ok(cancelTask(other, t0));
  assert.equal(advanceTask(other, t0, { executor: localExec() }).progressed, false);
});

test('concurrency cap covers already-running tasks', () => {
  const t0 = 4_000_000;
  const mk = (id: string, at: number, nextRunAt = t0) => createTask({
    id, title: id, now: at, steps: parseSteps('note: One'),
    schedule: { kind: 'once', nextRunAt },
  });
  const state: BgState = { tasks: [mk('b', t0 + 2), mk('a', t0 + 1), mk('c', t0 + 3), mk('later', t0, t0 + H)] };
  assert.deepEqual(pickRunnable(state, t0, 2).map((t) => t.id), ['a', 'b']);
  assert.equal(isDue(state.tasks[3], t0), false);
  state.tasks[1].status = 'running'; // a running: cap 2 => a + one queued
  assert.deepEqual(pickRunnable(state, t0, 2).map((t) => t.id), ['a', 'b']);
  state.tasks[0].status = 'running'; // a+b running: nothing more picked
  assert.deepEqual(pickRunnable(state, t0, 2).map((t) => t.id), ['a', 'b']);
  state.tasks[2].status = 'running'; // 3 running over cap: still capped at 2
  assert.equal(pickRunnable(state, t0, 2).length, 2);
});

test('recurring reschedules; missed first and later runs named on launch', () => {
  const store = mapStore();
  const t0 = Date.UTC(2026, 11, 26, 8);
  const task = createTask({ title: 'Daily digest', now: t0,
    steps: parseSteps('note: Collect\nnote: Write'),
    schedule: { kind: 'daily', nextRunAt: t0 } });
  advanceTask(task, t0, { executor: localExec() });
  const r = advanceTask(task, t0 + 1000, { executor: localExec() });
  assert.equal(task.status, 'queued');
  assert.equal(task.runCount, 1);
  assert.equal(task.schedule.nextRunAt, t0 + 1000 + 24 * H);
  assert.ok(r.notifications.some((n) => n.type === 'done'));
  saveCheckpoint(store, { tasks: [task] }, t0 + 1000);
  const recovered = recoverOnLaunch(store, t0 + 3 * 24 * H);
  assert.ok(recovered.notifications.some((n) => n.type === 'missed-schedule'));
  // First-ever run missed while closed is named as first.
  const first = createTask({ title: 'First', now: t0, steps: parseSteps('note: x'),
    schedule: { kind: 'daily', nextRunAt: t0 } });
  saveCheckpoint(store, { tasks: [first] }, t0);
  const rec2 = recoverOnLaunch(store, t0 + 2 * H);
  assert.ok(rec2.notifications.some((n) => n.type === 'missed-schedule' && /first run/.test(n.message)));
  assert.match(rec2.state.tasks[0].receipts.at(-1)!.detail, /first scheduled run/);
});

test('handoff packet is export-labelled and round-trips with gates intact', () => {
  const t0 = 5_000_000;
  const task = createTask({ title: 'Hand me over', now: t0,
    steps: parseSteps('note: One\nsend: it'),
    budget: { maxTokens: 1234, maxMinutes: 45 } });
  advanceTask(task, t0, { executor: localExec() });
  const packet = handoffPacket(task);
  assert.match(packet.note, /Export\/display packet only — showing it sends nothing/);
  const back = taskFromHandoff(JSON.parse(JSON.stringify(packet)), t0 + 10);
  assert.ok(back);
  assert.equal(back!.cursor, 1);
  assert.equal(back!.budget.maxTokens, 1234);
  advanceTask(back!, t0 + 20, { executor: localExec() });
  assert.equal(back!.status, 'awaiting-review');
  assert.equal(taskFromHandoff({ kind: 'nope' }, t0), null);
  assert.equal(taskFromHandoff(null, t0), null);
});

test('blocked, awaiting-review and proposal tasks re-notify on launch', () => {
  const store = mapStore();
  const t0 = 6_000_000;
  const blocked = createTask({ title: 'B', now: t0, steps: parseSteps('note: One'),
    budget: { maxTokens: 100, maxMinutes: 60 } });
  advanceTask(blocked, t0, { executor: localExec() }); // est. 500 > 100, blocked pre-step
  assert.equal(blocked.status, 'blocked');
  const waiting = createTask({ title: 'W', now: t0, steps: parseSteps('send: hi') });
  advanceTask(waiting, t0);
  const proposal = createTask({ title: 'Pr', now: t0, steps: parseSteps('Research it') });
  advanceTask(proposal, t0, { executor: localExec() });
  saveCheckpoint(store, { tasks: [blocked, waiting, proposal] }, t0);
  const recovered = recoverOnLaunch(store, t0 + H);
  assert.ok(recovered.notifications.some((n) => n.type === 'blocked'));
  assert.ok(recovered.notifications.some((n) => n.type === 'awaiting-review'));
  assert.ok(recovered.notifications.some((n) => n.type === 'proposal' && /not done/.test(n.message)));
});

test('P1: failed backup is named, never claimed; original untouched', () => {
  const map = new Map<string, string>([[BG_STORAGE_KEY, '{corrupt-original']]);
  // Rejects backup-key writes, accepts queue-key writes (review repro).
  const store: BgStore = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      if (k.startsWith(BG_BACKUP_KEY)) throw new Error('backup write blocked');
      map.set(k, v);
    },
    removeItem: (k) => { map.delete(k); },
  };
  const recovered = recoverOnLaunch(store, 100);
  assert.equal(recovered.backupVerified, false);
  assert.match(recovered.notifications[0].message, /could NOT be backed up/);
  assert.doesNotMatch(recovered.notifications[0].message, /was backed up/);
  assert.equal(map.get(BG_STORAGE_KEY), '{corrupt-original', 'original not overwritten');
  assert.equal(verifiedBackupKey(store), null);
  // Readback mismatch (write silently dropped) is also not a backup.
  const dropping: BgStore = { getItem: (k) => map.get(k) ?? null,
    setItem: () => {}, removeItem: () => {} };
  assert.equal(backupCheckpoint(dropping), false);
});

test('P1: distinct previous backup preserved; new backup in next slot, verified', () => {
  const store = mapStore();
  store.map.set(BG_STORAGE_KEY, '{corrupt-new');
  store.map.set(BG_BACKUP_KEY, '{corrupt-old-distinct');
  assert.equal(backupCheckpoint(store), true);
  assert.equal(store.map.get(BG_BACKUP_KEY), '{corrupt-old-distinct', 'old backup kept');
  assert.equal(store.map.get(`${BG_BACKUP_KEY}-2`), '{corrupt-new');
  assert.equal(verifiedBackupKey(store), `${BG_BACKUP_KEY}-2`);
  const recovered = recoverOnLaunch(store, 100);
  assert.equal(recovered.backupVerified, true);
  assert.match(recovered.notifications[0].message, /backed up \(verified by readback\)/);
});

test('P1: local executor refuses at cap and on unreadable entries, discards nothing', () => {
  const store = mapStore();
  const full = Array.from({ length: MAX_BG_LOCAL_ENTRIES },
    (_, i) => ({ at: i, taskId: 'old', text: `keep ${i}` }));
  store.map.set(BG_NOTES_KEY, JSON.stringify(full));
  const task = createTask({ title: 'Cap', now: 10, steps: parseSteps('note: one more') });
  const r = advanceTask(task, 10, { executor: createLocalExecutor(store) });
  assert.equal(task.status, 'blocked');
  assert.equal(task.cursor, 0);
  assert.match(task.blockedReason, /cap reached.*nothing was discarded/);
  assert.equal(JSON.parse(store.map.get(BG_NOTES_KEY)!).length, MAX_BG_LOCAL_ENTRIES);
  assert.match(JSON.parse(store.map.get(BG_NOTES_KEY)!)[0].text, /keep 0/);
  assert.ok(r.notifications.some((n) => n.type === 'blocked'));
  // Unreadable existing entries are never overwritten with a fresh list.
  store.map.set(BG_NOTES_KEY, '{broken-notes');
  const t2 = createTask({ title: 'Broken', now: 10, steps: parseSteps('note: x') });
  advanceTask(t2, 10, { executor: createLocalExecutor(store) });
  assert.equal(t2.status, 'blocked');
  assert.equal(store.map.get(BG_NOTES_KEY), '{broken-notes');
});

test('P1: replay after lost checkpoint does not duplicate note or notification', () => {
  const store = mapStore();
  const shown: string[] = [];
  const exec = createLocalExecutor(store, (t) => shown.push(t));
  const task = createTask({ id: 'replay-1', title: 'R', now: 10,
    steps: parseSteps('note: only once\nnotify: only once too') });
  advanceTask(task, 10, { executor: exec });
  advanceTask(task, 11, { executor: exec });
  assert.equal(task.status, 'done');
  // Simulate checkpoint write lost after execution: restart from cursor 0.
  const replay = createTask({ id: 'replay-1', title: 'R', now: 10,
    steps: parseSteps('note: only once\nnotify: only once too') });
  advanceTask(replay, 20, { executor: exec });
  advanceTask(replay, 21, { executor: exec });
  assert.equal(replay.status, 'done');
  assert.equal(JSON.parse(store.map.get(BG_NOTES_KEY)!).length, 1, 'note not duplicated');
  assert.deepEqual(shown, ['only once too'], 'notification not re-shown');
  assert.ok(replay.receipts.some((x) => /idempotent receipt/.test(x.detail)));
  assert.equal(JSON.parse(store.map.get(BG_EXECUTED_KEY)!).length, 1);
  // A recurring next run (runCount bumped) is a new receipt, not a replay.
  replay.runCount = 1; replay.cursor = 0; replay.status = 'queued';
  advanceTask(replay, 30, { executor: exec });
  assert.equal(JSON.parse(store.map.get(BG_NOTES_KEY)!).length, 2);
});

test('P1: OS notification text is generic for every type', () => {
  for (const type of ['done', 'blocked', 'awaiting-review', 'proposal',
    'resumed', 'missed-schedule'] as const) {
    const text = osNotificationText(type);
    assert.match(text, /Open AnF/);
    assert.doesNotMatch(text, /secret|step \d|"/i);
  }
});
