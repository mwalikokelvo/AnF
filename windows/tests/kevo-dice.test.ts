import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseDiceRequest, rollDice } from '../src/workspace/jarvis/voice/kevo-fun';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

// One dice implementation (kevo-fun.ts); the duplicate in kevo-randomizer.ts was removed.
describe('Kevo dice roll', () => {
  it('parses dice requests, including the phrases the removed duplicate understood', () => {
    assert.deepEqual(parseDiceRequest('roll a dice'), { count: 1, sides: 6 });
    assert.deepEqual(parseDiceRequest('roll 2 dice'), { count: 2, sides: 6 });
    assert.deepEqual(parseDiceRequest('roll a d20'), { count: 1, sides: 20 });
    assert.deepEqual(parseDiceRequest('roll 3d6'), { count: 3, sides: 6 });
    assert.deepEqual(parseDiceRequest('roll two dice'), { count: 2, sides: 6 });
    assert.equal(parseDiceRequest('what is the weather'), null);
  });

  it('rolls the correct number of dice', () => {
    const res = rollDice(2, 6, () => 0.5);
    assert.equal(res.rolls.length, 2);
    assert.match(res.reply, /total/);
  });

  it('answers dice through the production dispatcher without the AI', async () => {
    for (const said of ['roll a dice', 'roll a d20', 'roll 3d6', 'roll two dice']) {
      const res = await new JarvisVoiceAgent({ switchView: () => {} }).processVoiceInput(said);
      assert.equal(res.handled, true, said);
      assert.equal(res.actionName, 'roll_dice', said);
      assert.match(res.speechReply, /^You rolled /, said);
    }
  });
});
