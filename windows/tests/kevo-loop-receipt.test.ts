/**
 * Loop receipt/evaluator (Dec 31, 2026): the deterministic check the live
 * ReAct loop was missing — grounded numbers, named inventions, real cost.
 * Scripted model; device/model behaviour stays UNVERIFIED.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { runKevoToolLoop, evaluateKevoLoopTrajectory } from '../src/workspace/jarvis/voice/kevo-tool-loop';

const weather = async () => ({ actionName: 'get_weather', speechReply: 'Rain likely tomorrow, 61 degrees, 80 percent chance.', handled: true, status: 'success', verified: true });

describe('kevo loop receipt', () => {
  it('grounded answer scores 100 with steps and cost in the receipt', async () => {
    const loop = await runKevoToolLoop({
      firstCalls: [{ name: 'get_weather', arguments: {} }],
      execute: weather,
      ask: async () => ({ text: 'Rain is likely at 61 degrees with an 80 percent chance — take an umbrella.' }),
    });
    assert.equal(loop.verdict, 'answered');
    assert.equal(loop.receipt.grounded, true);
    assert.deepEqual(loop.receipt.ungroundedNumbers, []);
    assert.equal(loop.receipt.score, 100);
    assert.deepEqual(loop.receipt.steps, [{ tool: 'get_weather', ok: true }]);
    assert.ok(loop.receipt.toolDataChars > 0);
    assert.equal(loop.receipt.modelCalls, 1);
  });

  it('invented number is named ungrounded, never silent', async () => {
    const loop = await runKevoToolLoop({
      firstCalls: [{ name: 'get_weather', arguments: {} }],
      execute: weather,
      ask: async () => ({ text: 'It will be 95 degrees tomorrow.' }),
    });
    assert.equal(loop.receipt.grounded, false);
    assert.deepEqual(loop.receipt.ungroundedNumbers, ['95']);
    assert.ok(loop.unresolved.some((u) => u.includes('95')));
    assert.ok(loop.receipt.score < 100);
  });

  it('evaluator alone: exhausted + unresolved deducts, counts are legitimate', () => {
    const r = evaluateKevoLoopTrajectory({
      verdict: 'exhausted', rounds: 3, modelCalls: 3,
      text: 'Checked 3 rounds of data.',
      results: [{ actionName: 'search_notes', speechReply: 'two notes found', status: 'success' }],
      unresolved: ['tool budget of 3 rounds reached'],
      toolDataChars: 1234,
    });
    assert.equal(r.grounded, true);
    assert.equal(r.toolDataChars, 1234);
    assert.equal(r.score, 60);
  });
});
