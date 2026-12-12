import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('Kevo snooze reminder by voice', () => {
  it('snoozes the next reminder by 10 minutes', async () => {
    let snoozedMinutes = 0;
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      snoozeNextReminder: async (minutes: number) => {
        snoozedMinutes = minutes;
        return { ok: true, message: 'call Mum' };
      },
    });
    const res = await agent.processVoiceInput('snooze ten minutes');
    assert.ok(res.handled);
    assert.strictEqual(res.actionName, 'snooze_reminder');
    assert.strictEqual(snoozedMinutes, 10);
    assert.match(res.speechReply, /snoozed|10 minutes/i);
  });

  it('snoozes for 5 minutes with "snooze 5 minutes"', async () => {
    let snoozedMinutes = 0;
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      snoozeNextReminder: async (minutes: number) => {
        snoozedMinutes = minutes;
        return { ok: true };
      },
    });
    const res = await agent.processVoiceInput('snooze 5 minutes');
    assert.ok(res.handled);
    assert.strictEqual(snoozedMinutes, 5);
  });

  it('says no reminder when none to snooze', async () => {
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      snoozeNextReminder: async () => ({ ok: false }),
    });
    const res = await agent.processVoiceInput('snooze ten minutes');
    assert.ok(res.handled);
    assert.match(res.speechReply, /no reminder|nothing to snooze/i);
  });
});
