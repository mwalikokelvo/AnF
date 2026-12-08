import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseAdvancedCalcRequest,
  solveAdvancedCalc,
  advancedCalc,
  bmiCategory,
  calculateTip,
} from '../src/workspace/jarvis/voice/kevo-advanced-calc';
import { executeKevoAction, getActionByName } from '../src/workspace/jarvis/voice/kevo-actions';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('Kevo advanced calculator', () => {
  it('computes BMI with its category', () => {
    assert.equal(bmiCategory(17), 'underweight');
    assert.equal(bmiCategory(22.9), 'a healthy weight');
    assert.equal(bmiCategory(27), 'overweight');
    assert.equal(bmiCategory(32), 'obese');
    assert.equal(advancedCalc('bmi for 70 kg and 175 cm'), 'BMI is 22.9, which is a healthy weight.');
    assert.equal(advancedCalc('calculate my bmi for 90 kg and 180 cm'), 'BMI is 27.8, which is overweight.');
    assert.equal(advancedCalc('what is bmi for 50 kg and 160 cm'), 'BMI is 19.5, which is a healthy weight.');
  });

  it('computes simple interest plus the total', () => {
    assert.equal(
      advancedCalc('simple interest on 1000 at 5 percent for 3 years'),
      'Simple interest is 150, for a total of 1,150.',
    );
    assert.equal(
      advancedCalc('calculate simple interest on 2500 at 4 percent for 2 years'),
      'Simple interest is 200, for a total of 2,700.',
    );
  });

  it('computes square roots, and refuses negatives honestly', () => {
    assert.equal(advancedCalc('square root of 16'), 'Square root of 16 is 4.');
    assert.equal(advancedCalc('what is the square root of 2'), 'Square root of 2 is 1.4142.');
    assert.equal(advancedCalc('sqrt of 81'), 'Square root of 81 is 9.');
    assert.equal(
      advancedCalc('square root of -4'),
      'I cannot take the square root of a negative number.',
    );
  });

  it('computes tips both ways round', () => {
    assert.deepEqual(calculateTip(42, 15), { tip: 6.3, total: 48.3 });
    assert.deepEqual(calculateTip(50, 20), { tip: 10, total: 60 });
    assert.equal(calculateTip(0, 15), null);
    assert.equal(calculateTip(50, 150), null);
    assert.equal(
      advancedCalc('calculate a 15 percent tip on 42'),
      'A 15 percent tip on 42 is 6.3. The total is 48.3.',
    );
    assert.equal(
      advancedCalc('tip on 50 dollars at 20 percent'),
      'A 20 percent tip on 50 is 10. The total is 60.',
    );
    assert.equal(
      advancedCalc('what is the tip on 80 at 10 percent'),
      'A 10 percent tip on 80 is 8. The total is 88.',
    );
  });

  it('does not claim plain arithmetic or percent-of (solveArithmetic owns those)', () => {
    assert.equal(parseAdvancedCalcRequest('what is 15 percent of 200'), null);
    assert.equal(parseAdvancedCalcRequest('what is 12 times 7'), null);
    assert.equal(parseAdvancedCalcRequest('100 divided by 8'), null);
    assert.equal(advancedCalc('play music'), null);
    assert.equal(advancedCalc('tip the waiter'), null);
    assert.equal(advancedCalc('bmi for seventy kg and 175 cm'), null);
  });

  it('answers through the dispatcher, next to basic arithmetic', async () => {
    const agent = new JarvisVoiceAgent({ switchView: () => {} });
    const bmi = await agent.processVoiceInput('bmi for 70 kg and 175 cm');
    assert.equal(bmi.handled, true);
    assert.equal(bmi.actionName, 'advanced_calc');
    assert.match(bmi.speechReply, /BMI is 22\.9/);
    const tip = await agent.processVoiceInput('tip on 50 dollars at 20 percent');
    assert.equal(tip.actionName, 'advanced_calc');
    assert.match(tip.speechReply, /total is 60/);
    const sqrt = await agent.processVoiceInput('square root of 16');
    assert.equal(sqrt.actionName, 'advanced_calc');
    // Basic arithmetic still answers as before, not as an advanced calculation.
    const basic = await agent.processVoiceInput('what is 12 times 7');
    assert.equal(basic.actionName, 'arithmetic');
    assert.match(basic.speechReply, /84/);
  });

  it('answers through KEVO_ACTIONS', async () => {
    assert.ok(getActionByName('advanced_calc'));
    const res = await executeKevoAction('advanced_calc', { request: 'simple interest on 1000 at 5 percent for 3 years' }, {} as any);
    assert.equal(res.handled, true);
    assert.equal(res.actionName, 'advanced_calc');
    assert.match(res.speechReply, /Simple interest is 150/);
    const miss = await executeKevoAction('advanced_calc', { request: 'play music' }, {} as any);
    assert.equal(miss.handled, false);
    assert.equal(miss.actionName, 'advanced_calc');
  });
});
