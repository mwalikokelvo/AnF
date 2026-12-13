import { test } from 'node:test';
import assert from 'node:assert/strict';
import { explainMath, startStepByStep, currentStep, nextStep, previousStep, clearSession, getSession } from '../src/workspace/jarvis/voice/kevo-steps';

test('explainMath produces steps', () => {
  const steps = explainMath('2 + 2 * 3');
  assert.ok(steps.length >= 2);
  assert.equal(steps[0].explanation, 'Multiply 2 by 3');
  assert.equal(steps.at(-1)?.result, '8');
});

test('step session advances and goes back', () => {
  clearSession();
  const steps = explainMath('10 / 2 + 3');
  startStepByStep('10 / 2 + 3', steps);
  const first = currentStep();
  assert.ok(first && first.includes('Step 1'));
  const second = nextStep();
  assert.ok(second && second.includes('Step 2'));
  const back = previousStep();
  assert.ok(back && back.includes('Step 1'));
  assert.ok(getSession());
  clearSession();
  assert.equal(getSession(), undefined);
});
