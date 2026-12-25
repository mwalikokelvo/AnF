import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import { answerWeekday, isWeekday } from '../src/workspace/jarvis/voice/kevo-weekday';

describe('is weekday through the voice dispatcher', () => {
  it('"is it a weekday" reports yes or no', async () => {
    const a = new JarvisVoiceAgent({ switchView: () => {} } as any);
    const res = await a.processVoiceInput('is it a weekday');
    assert.equal(res.actionName, 'is_weekday');
    assert.match(res.speechReply, /weekday|weekend/);
  });

  it('isWeekday on Wednesday', () => {
    const d = new Date(2026, 11, 23); // Wednesday
    assert.equal(isWeekday(d), true);
    assert.equal(answerWeekday(d), 'Yes, it is a weekday.');
  });

  it('isWeekday on Saturday', () => {
    const d = new Date(2026, 11, 26); // Saturday
    assert.equal(isWeekday(d), false);
    assert.equal(answerWeekday(d), 'No, it is the weekend.');
  });
});
