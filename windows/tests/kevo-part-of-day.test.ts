import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import { answerPartOfDay, partOfDay } from '../src/workspace/jarvis/voice/kevo-part-of-day';

describe('part of day through the voice dispatcher', () => {
  it('"is it morning" reports the part of day', async () => {
    const a = new JarvisVoiceAgent({ switchView: () => {} } as any);
    const res = await a.processVoiceInput('is it morning');
    assert.equal(res.actionName, 'part_of_day');
    assert.match(res.speechReply, /It is (morning|afternoon|evening)\./);
  });

  it('partOfDay is morning at 9', () => {
    const d = new Date(2026, 11, 24, 9, 0, 0);
    assert.equal(partOfDay(d), 'morning');
    assert.equal(answerPartOfDay(d), 'It is morning.');
  });

  it('partOfDay is afternoon at 15', () => {
    const d = new Date(2026, 11, 24, 15, 0, 0);
    assert.equal(partOfDay(d), 'afternoon');
  });

  it('partOfDay is evening at 21', () => {
    const d = new Date(2026, 11, 24, 21, 0, 0);
    assert.equal(partOfDay(d), 'evening');
  });
});
