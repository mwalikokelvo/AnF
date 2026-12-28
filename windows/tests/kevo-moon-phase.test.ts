import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { estimateMoonPhase, answerMoonPhase } from '../src/workspace/jarvis/voice/kevo-moon-phase';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('Kevo local moon phase estimate', () => {
  it('agrees with primary USNO phase instants across multiple lunar cycles', () => {
    // https://aa.usno.navy.mil/calculated/moon/phases?date=2026-11-01&format=p&nump=56
    for (const row of [
      ['2026-11-09T07:02Z', '2026-11-17T11:48Z', '2026-11-24T14:53Z', '2026-12-01T06:08Z'],
      ['2026-12-09T00:52Z', '2026-12-17T05:42Z', '2026-12-24T01:28Z', '2026-12-30T18:59Z'],
      ['2027-01-07T20:24Z', '2027-01-15T20:34Z', '2027-01-22T12:17Z', '2027-01-29T10:55Z'],
      ['2027-02-06T15:56Z', '2027-02-14T07:58Z', '2027-02-20T23:23Z', '2027-02-28T05:16Z'],
    ]) assert.deepEqual(row.map(t => estimateMoonPhase(Date.parse(t))), ['new moon', 'first quarter', 'full moon', 'last quarter']);
    for (const [time, expected] of [
      ['2026-12-13T00:00Z', 'waxing crescent'], ['2026-12-20T00:00Z', 'waxing gibbous'],
      ['2026-12-27T00:00Z', 'waning gibbous'], ['2027-01-03T00:00Z', 'waning crescent'],
    ]) assert.equal(estimateMoonPhase(Date.parse(time)), expected);
    for (const invalid of [NaN, Infinity, -Infinity, Date.UTC(2019, 11, 31), Date.UTC(2041, 0, 1)]) {
      assert.equal(estimateMoonPhase(invalid), null);
    }
    assert.ok(estimateMoonPhase(Date.UTC(2020, 0, 1)));
    assert.ok(estimateMoonPhase(Date.UTC(2040, 11, 31)));
  });

  it('matches only an explicit present-phase question and reads the clock only on match', () => {
    let sampled = 0;
    const clock = () => { sampled++; return Date.parse('2026-12-27T00:00Z'); };
    for (const query of ['Play Moon Phase', 'show photos of the moon', 'what is the moon phase tomorrow',
      'what is the moon phase in Nairobi', 'what time is moonrise', 'do not tell me the moon phase',
      'write what is the moon phase', 'translate what is the moon phase', 'calculate the next full moon']) {
      assert.equal(answerMoonPhase(query, clock), null, query);
    }
    assert.equal(sampled, 0);
    for (const query of ['What is the moon phase?', 'What phase is the moon in?', "What's the current moon phase today?", 'Please tell me the moon phase now']) {
      const result = answerMoonPhase(query, clock)!;
      assert.match(result.speechReply, /approximately.*waning gibbous/);
      assert.equal(result.verified, false);
      assert.equal(result.status, 'success');
    }
    assert.equal(sampled, 4);
    assert.equal(answerMoonPhase('What is the moon phase?', () => NaN)!.status, 'failure');
  });

  it('dispatches through the actual voice entry instead of model fallback', async () => {
    let now = Date.parse('2026-12-24T01:28Z');
    const agent = new JarvisVoiceAgent({ switchView: () => {}, now: () => now });
    try {
      const reply = await agent.processVoiceInput('What is the moon phase?');
      assert.equal(reply.actionName, 'moon_phase');
      assert.match(reply.speechReply, /approximately.*full moon/);
      assert.equal(reply.verified, false);
      now = Date.parse('2027-01-03T00:00Z');
      assert.match((await agent.processVoiceInput('What phase is the moon in?')).speechReply, /waning crescent/);
      now = Date.UTC(2041, 0, 1);
      assert.equal((await agent.processVoiceInput('What is the moon phase?')).status, 'failure');
      assert.equal((await agent.processVoiceInput('What day is it in 10 days?')).actionName, 'date_in_days');
    } finally { agent.dispose(); }
  });
});
