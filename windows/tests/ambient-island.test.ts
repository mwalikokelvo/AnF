import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AmbientIslandCore, AMBIENT_MODULES, type Scheduler } from '../src/notch/ambient-island';

/** Deterministic scheduler: timers fire only when the test advances time. */
function fakeClock(start = 1_700_000_000_000) {
  let now = start;
  let seq = 0;
  const pending = new Map<number, { at: number; fn: () => void }>();
  const scheduler: Scheduler = {
    now: () => now,
    setTimeout: (fn, ms) => { const id = ++seq; pending.set(id, { at: now + ms, fn }); return id; },
    clearTimeout: (h) => { pending.delete(h as number); },
  };
  const advance = (ms: number) => {
    const until = now + ms;
    for (;;) {
      const due = [...pending.entries()].filter(([, t]) => t.at <= until).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      pending.delete(due[0]); now = due[1].at; due[1].fn();
    }
    now = until;
  };
  return { scheduler, advance, pendingCount: () => pending.size };
}

test('notification burst: one at a time, FIFO, none lost', () => {
  const { scheduler, advance } = fakeClock();
  const seen: string[] = [];
  const core = new AmbientIslandCore(scheduler, (s) => { if (s.current && seen.at(-1) !== s.current.title) seen.push(s.current.title); }, { defaultDwellMs: 1000 });
  for (let i = 1; i <= 6; i++) assert.equal(core.notify({ title: `n${i}` }), true);
  assert.equal(core.state().current?.title, 'n1');
  assert.equal(core.state().queued, 5);
  advance(6000);
  assert.deepEqual(seen, ['n1', 'n2', 'n3', 'n4', 'n5', 'n6']);
  assert.equal(core.state().current, null);
  assert.equal(core.receipt().notificationsShown, 6);
  core.destroy();
});

test('module off does not run: no timer, no renders, input refused and counted', () => {
  const { scheduler, advance, pendingCount } = fakeClock();
  const core = new AmbientIslandCore(scheduler, () => {}, { idleMs: 10_000 });
  for (const m of AMBIENT_MODULES) core.setModule(m, false);
  const before = core.receipt();
  assert.equal(before.totalActiveTimers, 0);
  assert.equal(pendingCount(), 0, 'zero timers exist anywhere with all modules off');
  assert.equal(core.notify({ title: 'should not show' }), false);
  core.setLive({ kind: 'music', label: 'track' });
  core.setLive({ kind: 'download', label: 'file', progress: 0.5 });
  advance(10 * 60_000); // ten idle minutes: nothing may wake up
  const after = core.receipt();
  assert.equal(after.totalActiveTimers, 0);
  assert.equal(after.totalRenders, before.totalRenders, 'off modules produced no renders');
  assert.equal(after.notificationsRefusedWhileOff, 1);
  assert.equal(core.state().away, false);
  assert.equal(core.state().live.length, 0);
  assert.equal(after.withinBudget, true);
  core.destroy();
});

test('turning one module off mid-flight kills only its timer', () => {
  const { scheduler, pendingCount } = fakeClock();
  const core = new AmbientIslandCore(scheduler, () => {}, { idleMs: 60_000 });
  core.notify({ title: 'hello' });
  const timersBefore = core.receipt().activeTimers;
  assert.equal(timersBefore.notifications, 1);
  core.setModule('notifications', false);
  const r = core.receipt();
  assert.equal(r.activeTimers.notifications, 0);
  assert.equal(core.state().current, null);
  assert.equal(pendingCount(), r.totalActiveTimers, 'receipt matches the real scheduler');
  core.destroy();
  assert.equal(pendingCount(), 0, 'destroy leaves no timer behind');
});

test('away mode: enters on idle, first input restores exact prior state', () => {
  const { scheduler, advance } = fakeClock();
  const core = new AmbientIslandCore(scheduler, () => {}, { idleMs: 5000 });
  core.setLive({ kind: 'music', label: '♪ Song — Artist' });
  core.setLive({ kind: 'calendar', label: 'Next: Standup 9:30' });
  core.setExpanded(true);
  const prior = core.state();
  advance(5000);
  assert.equal(core.state().away, true);
  assert.equal(core.receipt().awayEntries, 1);
  assert.deepEqual(core.awaySnapshot(), { expanded: true, live: prior.live });
  core.noteInput(); // first input restores
  const restored = core.state();
  assert.equal(restored.away, false);
  assert.equal(restored.expanded, prior.expanded);
  assert.deepEqual(restored.live, prior.live);
  core.destroy();
});

test('input before idle deadline postpones away mode (single timer, no polling)', () => {
  const { scheduler, advance } = fakeClock();
  const core = new AmbientIslandCore(scheduler, () => {}, { idleMs: 5000 });
  advance(4000);
  core.noteInput();
  advance(4000);
  assert.equal(core.state().away, false);
  advance(1000);
  assert.equal(core.state().away, true);
  assert.ok(core.receipt().totalActiveTimers <= AMBIENT_MODULES.length);
  core.destroy();
});

test('budget receipt: at most one timer per enabled module, renders only on change', () => {
  const { scheduler, advance } = fakeClock();
  const core = new AmbientIslandCore(scheduler, () => {}, { idleMs: 60_000 });
  const r0 = core.receipt();
  assert.ok(r0.totalActiveTimers <= 2, `rest timers=${r0.totalActiveTimers} (clock + idle only)`);
  assert.equal(r0.withinBudget, true);
  advance(59_000); // clock ticks once per minute, nothing else renders
  const r1 = core.receipt();
  assert.equal(r1.renders.clock, r0.renders.clock + 1);
  assert.equal(r1.renders.notifications, r0.renders.notifications);
  console.log(`budget receipt: ${JSON.stringify(r1)}`);
  core.destroy();
});
