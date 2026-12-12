import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('Kevo timer remaining by voice', () => {
  let now = 1_000_000;
  let agent: JarvisVoiceAgent;
  const announced: string[] = [];

  beforeEach(() => {
    now = 1_000_000;
    announced.length = 0;
    agent = new JarvisVoiceAgent({
      switchView: () => {},
      announce: (msg) => {
        announced.push(msg);
      },
      now: () => now,
    });
  });

  it('says there is no timer when none is running', async () => {
    const res = await agent.processVoiceInput('how much time is left on the timer');
    assert.equal(res.actionName, 'timer_remaining');
    assert.match(res.speechReply ?? '', /no timer running/i);
  });

  it('reports remaining time after a timer is set', async () => {
    const set = await agent.processVoiceInput('set a timer for five minutes');
    assert.equal(set.actionName, 'timer_set');
    now += 60_000;
    const left = await agent.processVoiceInput('how much time left on the timer');
    assert.equal(left.actionName, 'timer_remaining');
    assert.match(left.speechReply ?? '', /4 minutes/i);
    agent.dispose();
  });

  it('does not treat setting a timer as a remaining-time question', async () => {
    const res = await agent.processVoiceInput('set a timer for two minutes');
    assert.equal(res.actionName, 'timer_set');
    agent.dispose();
  });
});
