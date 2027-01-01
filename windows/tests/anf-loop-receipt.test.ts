/**
 * Loop receipt/evaluator (Dec 31, 2026): the deterministic check the live
 * ReAct loop was missing — grounded numbers, named inventions, real cost.
 * Scripted model; device/model behaviour stays UNVERIFIED.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { runAnFToolLoop, evaluateAnFLoopTrajectory } from '../src/workspace/jarvis/voice/anf-tool-loop';

const weather = async () => ({ actionName: 'get_weather', speechReply: 'Rain likely tomorrow, 61 degrees, 80 percent chance.', handled: true, status: 'success', verified: true });

describe('anf loop receipt', () => {
  it('grounded answer scores 100 with steps and cost in the receipt', async () => {
    const loop = await runAnFToolLoop({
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
    const loop = await runAnFToolLoop({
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
    const r = evaluateAnFLoopTrajectory({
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

  it('sign is grounded: tool -5 does not ground an answer claiming 5', () => {
    const base = { verdict: 'answered' as const, rounds: 1, modelCalls: 1, unresolved: [], toolDataChars: 10,
      results: [{ actionName: 'get_weather', speechReply: 'It is -5 degrees.', status: 'success' }] };
    assert.equal(evaluateAnFLoopTrajectory({ ...base, text: 'It is -5 degrees.' }).grounded, true);
    const flipped = evaluateAnFLoopTrajectory({ ...base, text: 'It is 5 degrees.' });
    assert.equal(flipped.grounded, false);
    assert.deepEqual(flipped.ungroundedNumbers, ['5']);
  });

  it('trajectory counts exempt only as count statements, not bare numbers', () => {
    const base = { verdict: 'answered' as const, rounds: 1, modelCalls: 1, unresolved: [], toolDataChars: 10,
      results: [{ actionName: 'get_weather', speechReply: 'Rain tomorrow.', status: 'success' }] };
    assert.equal(evaluateAnFLoopTrajectory({ ...base, text: 'Checked 1 round of data; rain tomorrow.' }).grounded, true);
    const bare = evaluateAnFLoopTrajectory({ ...base, text: 'Expect 2 inches of rain.' });
    assert.equal(bare.grounded, false);
    assert.deepEqual(bare.ungroundedNumbers, ['2']);
  });

  it('tool-data chars count every model invocation, re-sent blocks included', async () => {
    let asks = 0;
    const loop = await runAnFToolLoop({
      firstCalls: [{ name: 'get_weather', arguments: {} }],
      execute: weather,
      ask: async () => (++asks === 1
        ? { tool_calls: [{ name: 'get_weather', arguments: { again: true } }] }
        : { text: 'Rain is likely at 61 degrees.' }),
    });
    assert.equal(loop.receipt.modelCalls, 2);
    assert.ok(loop.receipt.toolDataChars > 200, `chars=${loop.receipt.toolDataChars}`);
  });
});
