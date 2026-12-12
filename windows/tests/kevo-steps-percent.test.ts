import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import { explainMath, explainPercent, clearSession } from '../src/workspace/jarvis/voice/kevo-steps';
import { executeKevoAction } from '../src/workspace/jarvis/voice/kevo-actions';

// Regression for the Linux Kevo CI gate failure on d2821ab1 (run 48997186014): the model sent
// "Calculate a 15 percent tip on a 60 dollar restaurant bill step by step." to the step_by_step tool,
// which refused with "plain arithmetic only" and never said 9. (Grok, Bug Fix)

const TIP = 'Calculate a 15 percent tip on a 60 dollar restaurant bill step by step.';

function agent() {
  return new JarvisVoiceAgent({ switchView: () => {}, announce: () => {} } as any);
}

describe('step-by-step percentage of an amount', () => {
  it('works out the tip query from the gate, ending with the tip and the total', () => {
    const steps = explainPercent(TIP);
    assert.equal(steps.length, 3);
    assert.equal(steps[1].result, '9');
    assert.equal(steps.at(-1)?.result, '69');
  });

  it('works out "N percent of M" without a tip total', () => {
    const steps = explainPercent('explain step by step what is 20% of 80');
    assert.equal(steps.length, 2);
    assert.equal(steps.at(-1)?.result, '16');
    assert.deepEqual(explainPercent('how to tie a tie'), []);
    assert.deepEqual(explainPercent('2 + 3 * 4'), []);
  });

  it('leaves plain-arithmetic explainMath unchanged', () => {
    assert.deepEqual(explainMath('calculate a 15 percent tip on a 60 dollar bill'), []);
    assert.equal(explainMath('2 + 3 * 4').at(-1)?.result, '14');
  });

  it('the AI tool step_by_step shows the working and says 9 instead of refusing', async () => {
    clearSession();
    const res = await executeKevoAction('step_by_step', { query: TIP }, {} as any);
    assert.equal(res.actionName, 'step_by_step');
    assert.equal(res.status, 'success', res.speechReply);
    assert.doesNotMatch(res.speechReply ?? '', /plain arithmetic only/);
    assert.match(res.speechReply ?? '', /\b9\b/);
    assert.match(res.speechReply ?? '', /Step 1 of 3/);
    clearSession();
  });

  it('the AI tool still refuses what it cannot work out', async () => {
    clearSession();
    const res = await executeKevoAction('step_by_step', { query: 'how to tie a tie' }, {} as any);
    assert.match(res.speechReply ?? '', /plain arithmetic only/);
    clearSession();
  });

  it('by voice, the tip question asked step by step gets the working with 9', async () => {
    clearSession();
    const r = await agent().processVoiceInput(TIP);
    assert.equal(r.actionName, 'step_by_step', r.speechReply);
    assert.match(r.speechReply ?? '', /\b9\b/);
    clearSession();
  });
});
