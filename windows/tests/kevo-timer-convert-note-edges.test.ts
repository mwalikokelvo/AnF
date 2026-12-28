import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import { isTimerLeftRequest, formatTimersLeft } from '../src/workspace/jarvis/voice/kevo-timer-left';
import { parseConversionRequest } from '../src/workspace/jarvis/voice/kevo-unit-convert';

describe('timer remaining: phrasing and wording', () => {
  it('recognises the common ways of asking', () => {
    for (const q of [
      'how much time is left on the timer',
      'how much time left on my timer?',
      'how long is left on the timer',
      'how long until the timer goes off',
      'time left on the timer',
      'how much longer on the timer',
      "kevo, what's the time left on my timer",
      'timer status',
      'is a timer running?',
      'do i have any timers running?',
      'are any timers running?',
      'is there a timer running now?',
      'are timers currently running?',
      'kevo, is my timer running?',
      'do i have a timer running?',
    ]) assert.equal(isTimerLeftRequest(q), true, q);
  });

  it('leaves the Pomodoro, the sleep timer, setting a timer and bare questions alone', () => {
    for (const q of ['how much time is left', 'how much time is left on the pomodoro', 'how long is left on the sleep timer', 'set a timer for five minutes', 'how does a timer work',
      'cancel the timer', 'do not set a timer', 'what if i say is a timer running?', '"is a timer running?"',
      'is a sleep timer running?', 'is a focus timer running?', 'is a pomodoro timer running?',
      'is a timer running in the oven?', "don't tell me if a timer is running"]) {
      assert.equal(isTimerLeftRequest(q), false, q);
    }
  });

  it('words minutes and seconds, soonest timer first, and reminders by what they are for', () => {
    const now = 0;
    assert.equal(formatTimersLeft([], now), 'There is no timer running.');
    assert.equal(formatTimersLeft([{ endsAt: 90_000, label: '2 minutes' }], now), '1 minute and 30 seconds left on your 2 minutes timer.');
    assert.equal(
      formatTimersLeft([{ endsAt: 3_600_000 + 120_000, label: '2 hours' }, { endsAt: 45_000, label: '1 minute', }, { endsAt: 600_000, label: '10 minutes', about: 'call Sam' }], now),
      '3 timers: 45 seconds left on your 1 minute timer; 10 minutes until your reminder to call Sam; 1 hour and 2 minutes left on your 2 hours timer.',
    );
  });

  it('answers running-status questions from local timer records without changing them or asking AI', async () => {
    let modelCalls = 0;
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      now: () => 0,
      askAI: async () => { modelCalls++; throw new Error('unexpected model dispatch'); },
    });
    // Synthetic timer records only: no scheduled callbacks or announcements.
    const timers = (agent as unknown as { timers: Map<number, { endsAt: number; label: string }> }).timers;
    const first = { endsAt: 300_000, label: '5 minutes' };
    const second = { endsAt: 600_000, label: '10 minutes' };
    const expired = { endsAt: 0, label: 'old' };
    const check = async (question: string, speechReply: string) => {
      const before = [...timers];
      const result = await agent.processVoiceInput(question);
      assert.equal(result.actionName, 'timer_remaining');
      assert.equal(result.speechReply, speechReply);
      assert.deepEqual([...timers], before);
      assert.equal(modelCalls, 0);
    };
    try {
      await check('Is a timer running?', 'There is no timer running.');
      timers.set(1, expired);
      await check('Do I have any timers running?', 'There is no timer running.');
      timers.set(2, first);
      await check('Kevo, is my timer running?', '5 minutes left on your 5 minutes timer.');
      timers.set(3, second);
      await check('Are any timers running?', '2 timers: 5 minutes left on your 5 minutes timer; 10 minutes left on your 10 minutes timer.');
    } finally {
      timers.clear();
      agent.dispose();
    }
  });

  it('a finished or cancelled timer is no longer reported', async () => {
    let now = 0;
    const agent = new JarvisVoiceAgent({ switchView: () => {}, announce: () => {}, now: () => now });
    await agent.processVoiceInput('set a timer for ten minutes');
    await agent.processVoiceInput('cancel the timer');
    const res = await agent.processVoiceInput('how much time is left on the timer');
    assert.equal(res.actionName, 'timer_remaining');
    assert.equal(res.speechReply, 'There is no timer running.');
    now = 0;
    agent.dispose();
  });
});

describe('unit conversion by voice: phrasing', () => {
  it('reads forward and "how many" questions', () => {
    assert.equal(parseConversionRequest('convert 100 fahrenheit to celsius')?.value, 37.78);
    assert.equal(parseConversionRequest('what is 10 pounds in kilograms?')?.value, 4.536);
    assert.equal(parseConversionRequest('how many feet are in 3 metres')?.value, 9.843);
    assert.equal(parseConversionRequest('how many centimeters are there in 2 inches')?.value, 5.08);
    assert.equal(parseConversionRequest('convert minus 40 degrees celsius to fahrenheit')?.value, -40);
    assert.equal(parseConversionRequest('5km in miles')?.value, 3.107);
  });

  it('leaves currencies, unknown units and other sentences for the rest of Kevo', () => {
    for (const q of ['convert 100 dollars to euros', 'how many people live in 5 cities', 'remind me in 5 minutes', 'what is 12 times 7', 'convert this to pdf']) {
      assert.equal(parseConversionRequest(q), null, q);
    }
  });

  it('arithmetic still answers as arithmetic', async () => {
    const agent = new JarvisVoiceAgent({ switchView: () => {} });
    const res = await agent.processVoiceInput('what is 12 times 7');
    assert.equal(res.actionName, 'arithmetic');
  });
});

describe('find my note: phrasing', () => {
  const run = async (said: string) => {
    const queries: string[] = [];
    const agent = new JarvisVoiceAgent({ switchView: () => {}, searchVault: async (q) => { queries.push(q); return 'ok'; } });
    const res = await agent.processVoiceInput(said);
    return { res, queries };
  };

  it('takes "find the note on", "is there a note about" and a trailing question mark', async () => {
    assert.deepEqual((await run('find the note on Budget 2027')).queries, ['Budget 2027']);
    assert.deepEqual((await run('is there a note about the trip?')).queries, ['the trip']);
    assert.deepEqual((await run('Kevo, find my notes about Rome.')).queries, ['Rome']);
  });

  it('does not take "find my phone" or "find a note" with no topic', async () => {
    assert.deepEqual((await run('find my phone')).queries, []);
    assert.deepEqual((await run('find a note')).queries, []);
  });
});
