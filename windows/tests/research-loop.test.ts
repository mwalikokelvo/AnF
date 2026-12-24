import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  bestIteration, enableLoop, evolveNext, initialLoop, recordIteration,
  remainingUnits, stopLoop, traceReceipt,
} from '../src/workspace/research-loop.js';

const on = (iters = 5, budget = 50) => enableLoop(initialLoop(), iters, budget).state;
const rec = (s: ReturnType<typeof on>, score: number, cost = 10, hyp = 'Synthetic hypothesis') =>
  recordIteration(s, { hypothesis: hyp, experiment: 'Synthetic plan, run by hand', score, costUnits: cost });

describe('research loop', () => {
  test('off by default: recording refuses until caps are set', () => {
    const s = initialLoop();
    assert.equal(s.enabled, false);
    const r = rec(s, 50);
    assert.equal(r.ok, false);
    assert.match(r.reason, /off \(default\)/);
  });

  test('caps are required and bounded — no uncapped loop', () => {
    assert.equal(enableLoop(initialLoop(), 0, 50).ok, false);
    assert.equal(enableLoop(initialLoop(), 21, 50).ok, false);
    assert.equal(enableLoop(initialLoop(), 5, 0).ok, false);
    assert.equal(enableLoop(initialLoop(), 5.5, 50).ok, false);
    assert.equal(on().enabled, true);
  });

  test('hypothesis → experiment → score records and spends budget', () => {
    const r = rec(on(), 40);
    assert.equal(r.ok, true);
    assert.equal(r.state.iterations.length, 1);
    assert.equal(remainingUnits(r.state), 40);
    assert.equal(bestIteration(r.state)?.score, 40);
  });

  test('empty hypothesis/experiment and out-of-range score refuse', () => {
    assert.equal(recordIteration(on(), { hypothesis: ' ', experiment: 'x', score: 1, costUnits: 1 }).ok, false);
    assert.equal(recordIteration(on(), { hypothesis: 'x', experiment: '', score: 1, costUnits: 1 }).ok, false);
    assert.equal(rec(on(), 101).ok, false);
    assert.equal(rec(on(), -1).ok, false);
    assert.equal(rec(on(), 50, 0).ok, false);
    assert.equal(rec(on(), 50, 10.9).ok, false, 'fractional cost refused, never rounded down');
  });

  test('iteration cap stops the loop and keeps the trace', () => {
    let s = on(2, 100);
    s = rec(s, 10).state;
    const last = rec(s, 20);
    assert.equal(last.ok, true);
    assert.equal(last.state.enabled, false);
    assert.equal(last.state.stopped, 'iteration-cap');
    const extra = rec(last.state, 30);
    assert.equal(extra.ok, false);
    assert.equal(extra.state.iterations.length, 2, 'nothing recorded past the cap');
  });

  test('budget cap: a cost that would overspend stops, records nothing', () => {
    let s = on(5, 25);
    s = rec(s, 10, 20).state;
    const r = rec(s, 90, 10);
    assert.equal(r.ok, false);
    assert.equal(r.state.stopped, 'budget-cap');
    assert.equal(r.state.spentUnits, 20, 'nothing overspent');
    assert.equal(r.state.iterations.length, 1);
    assert.match(r.reason, /budget cap/);
    assert.match(r.reason, /reported cost was not recorded.*spending is unknown/);
    assert.doesNotMatch(r.reason, /nothing overspent/);
  });

  test('blank/invalid measurement refuses and intentional zero records', () => {
    const s = on();
    assert.equal(rec(s, NaN).state, s);
    assert.equal(rec(s, 0, NaN).state, s);
    const zero = rec(s, 0);
    assert.equal(zero.ok, true);
    assert.equal(zero.state.iterations[0].score, 0);
  });

  test('new caps cannot exhaust or undercut recorded history', () => {
    const original = rec(on(1, 10), 0).state;
    for (const [count, cost] of [[1, 11], [2, 10], [1, 1]]) {
      const rejected = enableLoop(original, count, cost);
      assert.equal(rejected.ok, false);
      assert.equal(rejected.state, original);
      assert.equal(rejected.state.enabled, false);
    }
    const raised = enableLoop(original, 2, 20);
    assert.equal(raised.ok, true);
    assert.equal(raised.state.enabled, true);
    assert.deepEqual(raised.state.iterations, original.iterations);
    assert.equal(raised.state.spentUnits, original.spentUnits);
  });

  test('recognized synthetic credential shapes are refused before state or trace', () => {
    const safe = rec(on(), 42).state;
    const forms = [
      'synthetic ' + 'sk-' + 'Z'.repeat(30),
      'api_' + 'key=FAKE_SAMPLE',
      'Bearer ' + 'Q'.repeat(20),
      'https://' + 'example:FAKE_SAMPLE@invalid.test',
      '-----BEGIN ' + 'PRIVATE KEY-----',
    ];
    for (const value of forms) {
      for (const field of ['hypothesis', 'experiment'] as const) {
        const input = { hypothesis: 'ordinary observation', experiment: 'repeat safely', score: 0, costUnits: 1, [field]: value };
        const rejected = recordIteration(safe, input);
        assert.equal(rejected.ok, false);
        assert.equal(rejected.state, safe);
        assert.ok(!rejected.reason.includes(value));
        assert.ok(!traceReceipt(rejected.state, '2026-12-24').includes(value));
        assert.ok(!evolveNext(rejected.state).draft.includes(value));
      }
    }
    assert.equal(rec(safe, 0, 1, 'Compare https://example.invalid with the local sample').ok, true);
  });

  test('evolve-next: keep on rise, refine on flat, pivot on fall, done at cap', () => {
    let s = on(5, 100);
    assert.equal(evolveNext(s).kind, 'start');
    s = rec(s, 40).state;
    assert.equal(evolveNext(s).kind, 'refine');
    s = rec(s, 60).state;
    const keep = evolveNext(s);
    assert.equal(keep.kind, 'keep');
    assert.match(keep.draft, /Synthetic hypothesis/);
    s = rec(s, 60).state;
    assert.equal(evolveNext(s).kind, 'refine');
    s = rec(s, 30).state;
    const pivot = evolveNext(s);
    assert.equal(pivot.kind, 'pivot');
    assert.match(pivot.why, /iteration 2/);
    const done = evolveNext(stopLoop(s));
    assert.equal(done.kind, 'done');
    assert.equal(done.draft, '');
  });

  test('trace receipt shows caps, spend, table, and the no-exec honesty line', () => {
    let s = on(3, 50);
    s = rec(s, 40, 10, 'A | pipe \\ backslash hypothesis').state;
    s = rec(s, 55, 10).state;
    const receipt = traceReceipt(s, '2026-12-23');
    assert.match(receipt, /Caps: 3 iterations · 50 budget units/);
    assert.match(receipt, /Reported cost recorded: 20 units · remaining record allowance 30/);
    assert.match(receipt, /Best: iteration 2, score 55/);
    assert.ok(receipt.includes('A '+String.fromCharCode(92)+'| pipe '+String.fromCharCode(92,92)+' backslash hypothesis'), 'pipes and backslashes escaped');
    assert.match(receipt, /No experiment was executed by AnF and no cloud service was called/);
    assert.match(receipt, /Evolve next \(keep\)/);
  });
});
