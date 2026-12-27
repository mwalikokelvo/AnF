import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  ComputerUseExecutor, classifyRisk, validateAction,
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
    const ok = await ex.perform(click('Send', 'Mail'), { approved: true });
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
    ex.resume();
    assert.equal((await ex.perform(click())).status, 'done');
  });

  test('Esc twice stops; single Esc does not; voice stop works', async () => {
    const ex = new ComputerUseExecutor(fakeBackend());
    ex.setGrant({ app: 'Calendar', granted: true });
    assert.equal(ex.handleEscape(1000), false);
    assert.equal((await ex.perform(click())).status, 'done');
    assert.equal(ex.handleEscape(5000), false); // too late to pair
    assert.equal(ex.handleEscape(5500), true);
    assert.equal((await ex.perform(click())).status, 'stopped');
    ex.reset();
    assert.equal(ex.handleVoice('stop that'), true);
    assert.equal((await ex.perform(click())).status, 'stopped');
    ex.reset();
    assert.equal(ex.handleVoice('keep going'), false);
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
