import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ComputerUseExecutor, actionPayloadKey, classifyRisk, parseGrants, reviewReason,
  serializeGrants, validateAction,
  type CuAction, type CuBackend,
} from '../src/workspace/computer-use.js';
import {
  journey2048, journeyCalendar, journeyDocColour, journeyFileOps, journeyMailDraft, journeyTimeline,
  runAllJourneys,
} from '../src/workspace/computer-use-fixtures.js';

function fakeBackend(): CuBackend & { seen: CuAction[] } {
  const seen: CuAction[] = [];
  return { name: 'fake', seen, async perform(a) { seen.push(a); return `did ${a.kind}`; } };
}
const click = (label = 'Save', app = 'Calendar'): CuAction =>
  ({ kind: 'click', app, label, x: 10, y: 10 });

describe('computer-use executor gates', () => {
  test('no grant, no action', async () => {
    const b = fakeBackend();
    const ex = new ComputerUseExecutor(b);
    const r = await ex.perform(click());
    assert.equal(r.status, 'refused');
    assert.equal(b.seen.length, 0);
    ex.setGrant({ app: 'Calendar', granted: true });
    assert.equal((await ex.perform(click())).status, 'done');
    ex.setGrant({ app: 'Calendar', granted: false });
    assert.equal((await ex.perform(click())).status, 'refused');
  });

  test('send/delete/purchase pause for review; approval is per-action', async () => {
    const b = fakeBackend();
    const ex = new ComputerUseExecutor(b);
    ex.setGrant({ app: 'Mail', granted: true });
    for (const label of ['Send', 'Delete permanently', 'Buy now']) {
      const r = await ex.perform(click(label, 'Mail'));
      assert.equal(r.status, 'paused-review', label);
    }
    assert.equal(b.seen.length, 0);
    const send = click('Send', 'Mail');
    const ok = await ex.perform(send, { approvedFor: actionPayloadKey(send) });
    assert.equal(ok.status, 'done');
    // Approval does not stick to the next risky action.
    assert.equal((await ex.perform(click('Send', 'Mail'))).status, 'paused-review');
  });

  test('risk classification raises but never lowers', () => {
    assert.equal(classifyRisk(click('Sender name field')), 'normal');
    assert.equal(classifyRisk({ ...click('Save'), risk: 'purchase' }), 'purchase');
    assert.equal(classifyRisk({ ...click('Send'), risk: 'normal' }), 'send');
  });

  test('user input always wins until resume', async () => {
    const ex = new ComputerUseExecutor(fakeBackend());
    ex.setGrant({ app: 'Calendar', granted: true });
    ex.userInput();
    const r = await ex.perform(click());
    assert.equal(r.status, 'stopped');
    assert.match(r.detail, /your input/);
    ex.resumeFromUserPause(); // only the explicit resume clears it
    assert.equal((await ex.perform(click())).status, 'done');
  });

  test('Esc twice stops; single Esc does not; text stop works', async () => {
    const ex = new ComputerUseExecutor(fakeBackend());
    ex.setGrant({ app: 'Calendar', granted: true });
    assert.equal(ex.handleEscape(1000), false);
    assert.equal((await ex.perform(click())).status, 'done');
    assert.equal(ex.handleEscape(5000), false); // too late to pair
    assert.equal(ex.handleEscape(5500), true);
    assert.equal((await ex.perform(click())).status, 'stopped');
    ex.reset();
    assert.equal(ex.handleStopText('stop that'), true);
    assert.equal((await ex.perform(click())).status, 'stopped');
    ex.reset();
    assert.equal(ex.handleStopText('keep going'), false);
  });

  test('undo sends Ctrl+Z where allowed, refuses where not', async () => {
    const b = fakeBackend();
    const ex = new ComputerUseExecutor(b);
    assert.equal((await ex.undo()).status, 'refused');
    ex.setGrant({ app: 'Calendar', granted: true });
    await ex.perform(click());
    assert.equal((await ex.undo()).status, 'done');
    assert.deepEqual(b.seen.at(-1)?.keys, ['ctrl', 'z']);
    ex.setGrant({ app: 'Calendar', granted: true, undo: false });
    assert.equal((await ex.undo()).status, 'refused');
  });

  test('validation refuses malformed actions', () => {
    assert.ok(validateAction({ kind: 'click', app: 'A', label: 'x' }));
    assert.ok(validateAction({ kind: 'type', app: 'A', label: 'x', text: '' }));
    assert.ok(validateAction({ kind: 'key', app: 'A', label: 'x', keys: [] }));
    assert.equal(validateAction(click()), null);
  });

  test('speed loop is rate-capped and measured, stoppable', async () => {
    let t = 0;
    const ex = new ComputerUseExecutor(fakeBackend(), {
      now: () => t,
      sleep: async (ms) => { t += ms; },
    });
    ex.setGrant({ app: 'Game', granted: true });
    const s = await ex.runLoop(
      () => ({ kind: 'key', app: 'Game', label: 'Move', keys: ['ArrowLeft'] }),
      { maxActions: 11, maxPerSec: 10 });
    assert.equal(s.actions, 11);
    assert.ok(s.actionsPerSec <= 10.1, `${s.actionsPerSec}/s over cap`);
    assert.equal(s.rateCapPerSec, 10);
    // Hard ceiling: asking for 1000/s still caps at 30/s.
    const ex2 = new ComputerUseExecutor(fakeBackend(), {
      now: () => t, sleep: async (ms) => { t += ms; },
    });
    ex2.setGrant({ app: 'Game', granted: true });
    const s2 = await ex2.runLoop(
      () => ({ kind: 'key', app: 'Game', label: 'Move', keys: ['ArrowLeft'] }),
      { maxActions: 3, maxPerSec: 1000 });
    assert.equal(s2.rateCapPerSec, 30);
    // Stop mid-loop.
    const ex3 = new ComputerUseExecutor(fakeBackend());
    ex3.setGrant({ app: 'Game', granted: true });
    const s3 = await ex3.runLoop((i) => {
      if (i === 2) ex3.stop('test stop');
      return { kind: 'key', app: 'Game', label: 'Move', keys: ['ArrowLeft'] };
    }, { maxActions: 50, maxPerSec: 30 });
    assert.ok(s3.actions <= 3, `${s3.actions}`);
    // A failed action is the stop reason, never counted as done.
    const failing: CuBackend = { name: 'failing',
      async perform() { throw new Error('backend refused'); } };
    const ex4 = new ComputerUseExecutor(failing);
    ex4.setGrant({ app: 'Game', granted: true });
    const s4 = await ex4.runLoop(
      () => ({ kind: 'key', app: 'Game', label: 'Move', keys: ['ArrowLeft'] }),
      { maxActions: 5, maxPerSec: 30 });
    assert.equal(s4.actions, 0);
    assert.match(s4.stopReason, /failed/);
  });

  test('script/run risky by kind, script text risky under a benign label', async () => {
    assert.equal(classifyRisk({ kind: 'script', app: 'A', label: 'Save', text: 'echo hi' }), 'send');
    assert.equal(classifyRisk({ kind: 'run', app: 'A', label: 'Open', target: 'thing' }), 'send');
    assert.ok(reviewReason({ kind: 'script', app: 'A', label: 'Save', text: 'echo hi' }, true));
    assert.equal(classifyRisk({ kind: 'type', app: 'A', label: 'Field', text: 'powershell -enc AAA' }), 'send');
    assert.equal(classifyRisk({ kind: 'key', app: 'A', label: 'Shortcut', keys: ['win', 'r'] }), 'send');
    assert.ok(validateAction({ kind: 'script', app: 'A', label: 'x' }));
  });
});


describe('classifier vectors (shared with Rust)', () => {
  const { vectors } = JSON.parse(readFileSync(
    new URL('./computer-use-vectors.json', import.meta.url), 'utf8')) as {
    vectors: { kind: CuAction['kind']; label: string; keys?: string[];
      text?: string; risk: string; review: boolean }[] };
  test(`${vectors.length} shared vectors classify + review as specified`, () => {
    for (const v of vectors) {
      const a: CuAction = { kind: v.kind, app: 'Mail', label: v.label,
        x: 10, y: 10, toX: 20, toY: 20, keys: v.keys, text: v.text,
        dy: -120, target: 'Mail' };
      assert.equal(classifyRisk(a), v.risk, JSON.stringify(v));
      assert.equal(reviewReason(a) !== null, v.review, JSON.stringify(v));
      // Auto-approve toggle only ever waives unknown-label pauses,
      // never a classified risk.
      if (v.risk !== 'normal') assert.ok(reviewReason(a, true), JSON.stringify(v));
    }
  });

  test('unknown click pauses by default, runs with toggle or approval', async () => {
    const b = fakeBackend();
    const ex = new ComputerUseExecutor(b);
    ex.setGrant({ app: 'Calendar', granted: true });
    assert.equal((await ex.perform(click('Mystery button'))).status, 'paused-review');
    assert.equal(b.seen.length, 0);
    const mystery = click('Mystery button');
    assert.equal((await ex.perform(mystery, { approvedFor: actionPayloadKey(mystery) })).status, 'done');
    ex.autoApproveUnknown = true;
    assert.equal((await ex.perform(click('Mystery button'))).status, 'done');
    // Toggle never waives a risky label.
    assert.equal((await ex.perform(click('Send'))).status, 'paused-review');
  });
});

describe('pause semantics + serialisation + grants', () => {
  test('act/Undo/resume never clear a user-input pause', async () => {
    const b = fakeBackend();
    const ex = new ComputerUseExecutor(b);
    ex.setGrant({ app: 'Calendar', granted: true });
    assert.equal((await ex.perform(click())).status, 'done');
    ex.userInput();
    ex.resume(); // manual resume must not override the user's input
    assert.equal((await ex.perform(click())).status, 'stopped');
    assert.equal((await ex.undo()).status, 'stopped');
    assert.equal(b.seen.length, 1);
    ex.resumeFromUserPause();
    assert.equal((await ex.perform(click())).status, 'done');
  });

  test('performs serialise, never overlap', async () => {
    let active = 0; let maxActive = 0;
    const slow: CuBackend = { name: 'slow', async perform() {
      active++; maxActive = Math.max(maxActive, active);
      await new Promise((r) => setTimeout(r, 15));
      active--; return 'ok';
    } };
    const ex = new ComputerUseExecutor(slow);
    ex.setGrant({ app: 'Calendar', granted: true });
    const rs = await Promise.all([ex.perform(click()), ex.perform(click()), ex.perform(click())]);
    assert.ok(rs.every((r) => r.status === 'done'));
    assert.equal(maxActive, 1);
  });

  test('grants persist round-trip, rename moves the grant', () => {
    const ex = new ComputerUseExecutor(fakeBackend());
    ex.setGrant({ app: 'Calendar', granted: true });
    ex.setGrant({ app: 'Mail', granted: false, undo: false });
    const restored = parseGrants(serializeGrants(ex.grantList()));
    assert.deepEqual(restored, [
      { app: 'Calendar', granted: true, undo: true },
      { app: 'Mail', granted: false, undo: false }]);
    assert.deepEqual(parseGrants('not json'), []);
    assert.deepEqual(parseGrants('[{"app":1}]'), []);
    ex.renameGrant('Calendar', 'Agenda');
    assert.equal(ex.isGranted('Calendar'), false);
    assert.equal(ex.isGranted('Agenda'), true);
  });

  test('scroll delta and coordinates validated', () => {
    const base = { app: 'A', label: 'Scroll' };
    assert.ok(validateAction({ ...base, kind: 'scroll', dy: 999999 }));
    assert.ok(validateAction({ ...base, kind: 'scroll', dy: 1.5 }));
    assert.ok(validateAction({ ...base, kind: 'scroll' }));
    assert.equal(validateAction({ ...base, kind: 'scroll', dy: -600 }), null);
    // Negative virtual-desktop coordinates are legitimate.
    assert.equal(validateAction({ kind: 'click', app: 'A', label: 'Save', x: -800, y: 10 }), null);
    assert.ok(validateAction({ kind: 'click', app: 'A', label: 'Save', x: -99999, y: 10 }));
  });
});

describe('acceptance journeys (synthetic fixtures, click-path receipts)', () => {
  test('calendar move: >=3 steps, event tomorrow', async () => {
    const j = await journeyCalendar();
    assert.ok(j.receipts.length >= 3);
    assert.ok(j.receipts.every((r) => r.status === 'done'));
    assert.match(j.outcome, /tomorrow/);
  });

  test('mail draft: subject corrected, draft only, send paused', async () => {
    const j = await journeyMailDraft();
    assert.ok(j.receipts.length >= 3);
    assert.match(j.outcome, /Corrected subject/);
    assert.match(j.outcome, /sent=false/);
    assert.equal(j.receipts.at(-1)?.status, 'paused-review');
    assert.ok(j.receipts.slice(0, -1).every((r) => r.status === 'done'));
  });

  test('doc colour: text turns red', async () => {
    const j = await journeyDocColour();
    assert.ok(j.receipts.length >= 3);
    assert.match(j.outcome, /red/);
  });

  test('timeline: whale clip first', async () => {
    const j = await journeyTimeline();
    assert.ok(j.receipts.length >= 3);
    assert.match(j.outcome, /^order whale/);
  });

  test('2048 loop: measured actions/sec + latency, no claimed multiplier', async () => {
    const j = await journey2048(30, 30);
    assert.ok(j.speed);
    assert.equal(j.speed.actions, 30);
    assert.ok(j.speed.actionsPerSec > 0 && j.speed.actionsPerSec <= 31,
      `${j.speed.actionsPerSec}/s`);
    assert.ok(j.speed.avgLatencyMs >= 0 && j.speed.p95LatencyMs >= 0);
    assert.match(j.outcome, /30 moves/);
    console.log('2048 speed receipt:', JSON.stringify(j.speed), j.outcome);
  });

  test('file ops pause then run approved; drag validates', async () => {
    const j = await journeyFileOps();
    assert.ok(j.receipts.length >= 3);
    assert.match(j.outcome, /attached notes\.pdf/);
    assert.equal(j.receipts.filter((r) => r.status === 'paused-review').length, 3);
    assert.equal(classifyRisk(click('Attach file')), 'file');
    assert.equal(classifyRisk(click('Save')), 'normal');
    assert.ok(validateAction({ kind: 'drag', app: 'A', label: 'x', x: 1, y: 1 }));
    assert.equal(validateAction({ kind: 'drag', app: 'A', label: 'x', x: 1, y: 1, toX: 2, toY: 2 }), null);
  });

  test('all journeys together', async () => {
    const all = await runAllJourneys();
    assert.equal(all.length, 6);
    for (const j of all) {
      assert.ok(j.receipts.length >= 3, j.id);
      console.log(j.id, '|', j.outcome, '|', j.receipts.length, 'receipts');
    }
  });
});

describe('approval payload binding + grant generation (fake adapter)', () => {
  test('approval for one payload never authorises another', async () => {
    const b = fakeBackend();
    const ex = new ComputerUseExecutor(b);
    ex.setGrant({ app: 'Mail', granted: true });
    const approved = click('Send', 'Mail');
    const key = actionPayloadKey(approved);
    // Same label, different coordinates / app / kind / text / keys.
    for (const other of [
      { ...approved, x: 999 },
      { ...approved, app: 'Calendar' },
      { ...approved, kind: 'double-click' as const },
      { kind: 'type' as const, app: 'Mail', label: 'Send', text: 'hi\n' },
      { kind: 'key' as const, app: 'Mail', label: 'Send', keys: ['Enter'] },
    ]) {
      ex.setGrant({ app: other.app, granted: true });
      const r = await ex.perform(other, { approvedFor: key });
      assert.equal(r.status, 'paused-review', JSON.stringify(other));
    }
    assert.equal(b.seen.length, 0);
    ex.setGrant({ app: 'Mail', granted: true });
    assert.equal((await ex.perform(approved, { approvedFor: actionPayloadKey(approved) })).status, 'done');
    assert.equal(b.seen.length, 1);
  });

  test('revoke + re-grant while queued voids the captured grant', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const seen: CuAction[] = [];
    const slow: CuBackend = { name: 'fake-slow', async perform(a) {
      seen.push(a); await gate; return 'ok';
    } };
    const ex = new ComputerUseExecutor(slow);
    ex.setGrant({ app: 'Mail', granted: true });
    const first = ex.perform(click('Save', 'Mail'));
    const queued = ex.perform(click('Save', 'Mail')); // captured generation N
    ex.setGrant({ app: 'Mail', granted: false }); // revoke
    ex.setGrant({ app: 'Mail', granted: true }); // re-grant = new generation
    release();
    assert.equal((await first).status, 'done');
    const r = await queued;
    assert.equal(r.status, 'refused');
    assert.match(r.detail, /grant changed/);
    assert.equal(seen.length, 1); // queued action never dispatched
    // Fresh call under the new grant runs.
    assert.equal((await ex.perform(click('Save', 'Mail'))).status, 'done');
  });

  test('fake adapter receives generation + exact approval key at dispatch', async () => {
    const calls: { approvedFor?: string; grantGeneration?: number }[] = [];
    const adapter: CuBackend = { name: 'fake-native', async perform(a, opts) {
      // Simulate the native fence: deny uncertain at dispatch.
      if (opts?.approvedFor !== undefined && opts.approvedFor !== actionPayloadKey(a)) {
        throw new Error('approval payload mismatch; nothing happened');
      }
      calls.push({ ...opts });
      return 'dispatched';
    } };
    const ex = new ComputerUseExecutor(adapter);
    ex.setGrant({ app: 'Mail', granted: true });
    const a = click('Send', 'Mail');
    assert.equal((await ex.perform(a, { approvedFor: actionPayloadKey(a) })).status, 'done');
    assert.equal(calls[0].approvedFor, actionPayloadKey(a));
    assert.equal(typeof calls[0].grantGeneration, 'number');
  });
});
