import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { answerCalendarPosition } from '../src/workspace/jarvis/voice/kevo-days';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('Kevo local calendar position', () => {
  it('uses local quarter boundaries and remaining civil dates without mutating the clock', () => {
    for (const [month, expected] of [[0, 1], [2, 1], [3, 2], [5, 2], [6, 3], [8, 3], [9, 4], [11, 4]]) {
      assert.match(answerCalendarPosition('What quarter are we in?', new Date(2026, month, 1))!.speechReply, new RegExp('Q' + expected));
    }
    for (const [year, month, day, expected] of [
      [2026, 11, 25, 6], [2026, 11, 31, 0], [2027, 0, 1, 30], [2027, 3, 29, 1],
      [2028, 1, 28, 1], [2028, 1, 29, 0], [2027, 1, 28, 0],
      [1900, 1, 28, 0], [2000, 1, 28, 1], [2026, 2, 8, 23], [2026, 10, 1, 29],
    ]) {
      const now = new Date(year, month, day, 23, 59);
      const before = now.getTime();
      const result = answerCalendarPosition('How many days are left in this month?', now)!;
      assert.equal(result.speechReply, expected === 1 ? 'There is 1 day left in this month.' : `There are ${expected} days left in this month.`);
      assert.equal(result.verified, true);
      assert.equal(now.getTime(), before);
    }
    assert.equal(answerCalendarPosition('what quarter are we in?', new Date(NaN))!.verified, false);
    let sampled = 0;
    const readDate = () => { sampled += 1; return new Date(2026, 11, 25); };
    assert.equal(answerCalendarPosition('how many days until Christmas', readDate), null);
    assert.equal(sampled, 0);
    assert.match(answerCalendarPosition('how many days left in this month', readDate)!.speechReply, /6 days/);
    assert.equal(sampled, 1);
    for (const query of ['What week are we in?', 'what quarter did our sales peak', 'what quarter are we in fiscal year', 'how many days left on the timer', 'how many days until Christmas', 'how many days left in next month', 'explain how many days left in this month']) {
      assert.equal(answerCalendarPosition(query, new Date(2026, 11, 25)), null, query);
    }
  });
  it('dispatches the explicit questions before generic days-until and leaves other routes intact', async () => {
    let clock = new Date(2026, 11, 25, 23, 59).getTime();
    const agent = new JarvisVoiceAgent({ switchView: () => {}, now: () => clock });
    const q = await agent.processVoiceInput('What quarter are we in?');
    assert.equal(q.actionName, 'calendar_position');
    assert.match(q.speechReply, /fourth calendar quarter \(Q4\)/);
    for (const utterance of ['How many days left in this month?', 'How many days until the end of this month?', 'Please tell me the current quarter']) {
      const result = await agent.processVoiceInput(utterance);
      assert.equal(result.actionName, 'calendar_position');
      assert.equal(result.verified, true);
      assert.match(result.speechReply, utterance.includes('quarter') ? /Q4/ : /6 days/);
    }
    clock = new Date(2027, 0, 1, 0, 1).getTime();
    assert.match((await agent.processVoiceInput('What quarter are we in?')).speechReply, /Q1/);
    assert.equal((await agent.processVoiceInput('How many days until Christmas?')).actionName, 'days_until');
    assert.equal((await agent.processVoiceInput('What day is it in 10 days?')).actionName, 'date_in_days');
    assert.equal((await agent.processVoiceInput('How much time left on the timer?')).actionName, 'timer_remaining');
    agent.dispose();
  });
});
