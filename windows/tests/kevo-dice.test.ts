import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isDiceRollRequest, parseDiceRollRequest, rollDice } from '../src/workspace/jarvis/voice/kevo-randomizer';

describe('Kevo dice roll', () => {
  it('detects dice roll requests', () => {
    assert.equal(isDiceRollRequest('roll a dice'), true);
    assert.equal(isDiceRollRequest('roll 2 dice'), true);
    assert.equal(isDiceRollRequest('roll a d20'), true);
    assert.equal(isDiceRollRequest('roll 3d6'), true);
    assert.equal(isDiceRollRequest('what is the weather'), false);
  });

  it('parses dice notation', () => {
    assert.deepEqual(parseDiceRollRequest('roll a dice'), { count: 1, sides: 6 });
    assert.deepEqual(parseDiceRollRequest('roll 2 dice'), { count: 2, sides: 6 });
    assert.deepEqual(parseDiceRollRequest('roll a d20'), { count: 1, sides: 20 });
    assert.deepEqual(parseDiceRollRequest('roll 3d6'), { count: 3, sides: 6 });
  });

  it('rolls the correct number of dice', () => {
    const res = rollDice(2, 6, () => 0.5);
    assert.equal(res.rolls.length, 2);
    assert.equal(res.total, res.rolls[0] + res.rolls[1]);
    assert.equal(res.sides, 6);
    assert.equal(res.count, 2);
    assert.ok(res.speech.includes('total'));
  });
});
