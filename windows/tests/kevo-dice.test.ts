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

  it('rolls 11-20 dice by voice (limit restored to 20, confirmed by the user)', async () => {
    for (const [said, count] of [['roll 15d6', 15], ['roll 20 dice', 20], ['roll 11 dice', 11]] as const) {
      assert.equal(parseDiceRequest(said)?.count, count, said);
      const res = await new JarvisVoiceAgent({ switchView: () => {} }).processVoiceInput(said);
      assert.equal(res.handled, true, said);
      assert.equal(res.actionName, 'roll_dice', said);
      assert.match(res.speechReply, /^You rolled .+, a total of \d+\.$/, said);
      assert.equal(res.verificationDetails?.startsWith('Rolled ') && res.verificationDetails.split(', ').length, count, said);
    }
  });

  it('rejects more than 20 dice, and a d1, so they fall through instead of being clamped', async () => {
    for (const said of ['roll 21 dice', 'roll 21d6', 'roll 50 dice', 'roll a d1']) {
      assert.equal(parseDiceRequest(said), null, said);
      const res = await new JarvisVoiceAgent({ switchView: () => {} }).processVoiceInput(said);
      assert.notEqual(res.actionName, 'roll_dice', said);
    }
  });

  it('understands spelled-out counts eleven through twenty by voice', async () => {
    for (const [said, count] of [['roll twenty dice', 20], ['roll fifteen dice', 15], ['throw twelve dice', 12], ['roll eleven d6', 11]] as const) {
      assert.deepEqual(parseDiceRequest(said), { count, sides: 6 }, said);
      const res = await new JarvisVoiceAgent({ switchView: () => {} }).processVoiceInput(said);
      assert.equal(res.handled, true, said);
      assert.equal(res.actionName, 'roll_dice', said);
      assert.equal(res.verificationDetails?.split(', ').length, count, said);
    }
  });

  it('does not parse spelled-out counts above twenty', async () => {
    for (const said of ['roll twenty-one dice', 'roll twenty one dice', 'roll fifty dice']) {
      assert.equal(parseDiceRequest(said), null, said);
      const res = await new JarvisVoiceAgent({ switchView: () => {} }).processVoiceInput(said);
      assert.notEqual(res.actionName, 'roll_dice', said);
    }
  });
});
