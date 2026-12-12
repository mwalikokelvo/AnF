import { test } from 'node:test';
import assert from 'node:assert/strict';
import { explainMath, startStepByStep, currentStep, nextStep, previousStep, clearSession, getSession } from '../src/workspace/jarvis/voice/kevo-steps';

test('explainMath produces steps', () => {
  const steps = explainMath('2 + 2 * 3');
  assert.ok(steps.length >= 2);
  assert.ok(steps[0].explanation.includes('2 + 2 * 3') || steps[0].explanation.includes('Starting'));
});

test('step session advances and goes back', () => {
  clearSession();
  const steps = explainMath('10 / 2');
  startStepByStep('10 / 2', steps);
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
