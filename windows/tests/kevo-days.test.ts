import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  daysBetween,
  easterSunday,
  thanksgiving,
  parseDaysTarget,
  answerDaysUntil,
  dateInDays,
} from '../src/workspace/jarvis/voice/kevo-days';
import { executeKevoAction, getActionByName } from '../src/workspace/jarvis/voice/kevo-actions';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

// Fixed "now" for deterministic day counts: Tuesday, December 8, 2026.
const NOW = new Date(2026, 11, 8, 10, 30, 0);

describe('Kevo days-until / date math', () => {
  it('counts whole calendar days without mutating its inputs', () => {
    const from = new Date(2026, 11, 8, 23, 59, 0);
    const target = new Date(2026, 11, 25, 0, 30, 0);
    assert.equal(daysBetween(target, from), 17);
    assert.equal(from.getHours(), 23);
    assert.equal(target.getHours(), 0);
    assert.equal(daysBetween(new Date(2026, 11, 8), NOW), 0);
    assert.equal(daysBetween(new Date(2026, 11, 7), NOW), -1);
  });

  it('computes Easter with the real computus', () => {
    // Known Easter Sundays: 2025 Apr 20, 2026 Apr 5, 2027 Mar 28.
    assert.equal(easterSunday(2025).toDateString(), new Date(2025, 3, 20).toDateString());
    assert.equal(easterSunday(2026).toDateString(), new Date(2026, 3, 5).toDateString());
    assert.equal(easterSunday(2027).toDateString(), new Date(2027, 2, 28).toDateString());
  });

  it('computes Thanksgiving as the fourth Thursday of November', () => {
    // 2026 Nov 26, 2027 Nov 25.
    assert.equal(thanksgiving(2026).toDateString(), new Date(2026, 10, 26).toDateString());
    assert.equal(thanksgiving(2027).toDateString(), new Date(2027, 10, 25).toDateString());
  });

  it('answers days-until for fixed holidays, rolling to next year when past', () => {
    assert.match(answerDaysUntil('Christmas', NOW), /There are 17 days until Christmas \(December 25, 2026\)/);
    assert.match(answerDaysUntil('how many days until christmas', NOW), /17 days until Christmas/);
    assert.match(answerDaysUntil('Halloween', NOW), /There are 327 days until Halloween/);
    assert.match(answerDaysUntil("New Year's Day", NOW), /There are 24 days until New Year\u2019s Day/);
    assert.match(answerDaysUntil('Thanksgiving', NOW), /There are 352 days until Thanksgiving/);
    assert.match(answerDaysUntil('Easter', NOW), /There are 110 days until Easter/);
    assert.match(answerDaysUntil('Valentine’s Day', NOW), /There are 68 days until Valentine\u2019s Day/);
    assert.match(answerDaysUntil('tomorrow', NOW), /Tomorrow is Wednesday, December 9, 2026/);
  });

  it('answers today and tomorrow as special cases', () => {
    assert.equal(answerDaysUntil('Christmas', new Date(2026, 11, 25, 9, 0, 0)), 'Today is Christmas (December 25, 2026).');
    assert.equal(answerDaysUntil('Christmas', new Date(2026, 11, 24, 9, 0, 0)), 'Tomorrow is Christmas (December 25, 2026).');
    assert.match(answerDaysUntil('2026-12-08', NOW), /Today is/);
    assert.match(answerDaysUntil('2026-12-01', NOW), /was 7 days ago/);
  });

  it('answers arbitrary dates: ISO and month-name forms', () => {
    assert.match(answerDaysUntil('2027-01-01', NOW), /There are 24 days until January 1, 2027/);
    assert.match(answerDaysUntil('March 15, 2027', NOW), /There are 97 days until March 15, 2027/);
    assert.match(answerDaysUntil('15 March 2027', NOW), /There are 97 days until March 15, 2027/);
    assert.match(answerDaysUntil('Dec 25', NOW), /17 days until December 25, 2026/);
    // A month-name date already past this year rolls to next year.
    assert.match(answerDaysUntil('March 15', NOW), /March 15, 2027/);
  });

  it('refuses unknown named events honestly instead of inventing a date', () => {
    assert.equal(parseDaysTarget('my birthday', NOW), null);
    assert.equal(parseDaysTarget('the wedding', NOW), null);
    assert.match(answerDaysUntil('my birthday', NOW), /I don\u2019t know the date for "my birthday"/);
    assert.match(answerDaysUntil('my birthday', NOW), /Try Christmas/);
  });

  it('rejects impossible dates', () => {
    assert.equal(parseDaysTarget('February 30', NOW), null);
    assert.equal(parseDaysTarget('2027-02-30', NOW), null);
    assert.equal(parseDaysTarget('', NOW), null);
  });

  it('answers what day it is N days ahead', () => {
    assert.equal(dateInDays(0, NOW), 'Today is Tuesday, December 8, 2026.');
    assert.equal(dateInDays(1, NOW), 'Tomorrow is Wednesday, December 9, 2026.');
    assert.equal(dateInDays(10, NOW), 'In 10 days it will be Friday, December 18, 2026.');
    assert.match(dateInDays(-1, NOW), /how many days ahead/);
    assert.match(dateInDays(1.5, NOW), /how many days ahead/);
  });

  it('executes days actions via executeKevoAction', async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: NOW });
    assert.ok(getActionByName('days_until'));
    assert.ok(getActionByName('date_in_days'));

    const untilRes = await executeKevoAction('days_until', { query: 'Christmas' }, {} as any);
    assert.equal(untilRes.handled, true);
    assert.equal(untilRes.speechReply, 'There are 17 days until Christmas (December 25, 2026).');

    const inDaysRes = await executeKevoAction('date_in_days', { days: '10' }, {} as any);
    assert.equal(inDaysRes.handled, true);
    assert.equal(inDaysRes.speechReply, 'In 10 days it will be Friday, December 18, 2026.');
  });

  it('handles voice instructions via JarvisVoiceAgent', async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: NOW });
    const agent = new JarvisVoiceAgent({ switchView: () => {} });

    const untilVoice = await agent.processVoiceInput('how many days until Christmas?');
    assert.equal(untilVoice.handled, true);
    assert.equal(untilVoice.actionName, 'days_until');
    assert.equal(untilVoice.speechReply, 'There are 17 days until Christmas (December 25, 2026).');

    const longVoice = await agent.processVoiceInput('how long until Easter?');
    assert.equal(longVoice.actionName, 'days_until');
    assert.equal(longVoice.speechReply, 'There are 110 days until Easter (March 28, 2027).');

    const inDaysVoice = await agent.processVoiceInput('what day is it in 10 days?');
    assert.equal(inDaysVoice.handled, true);
    assert.equal(inDaysVoice.actionName, 'date_in_days');
    assert.equal(inDaysVoice.speechReply, 'In 10 days it will be Friday, December 18, 2026.');

    // Plain "what day is it" still takes the tell_date path, not date math.
    const todayVoice = await agent.processVoiceInput('what day is it?');
    assert.equal(todayVoice.actionName, 'tell_date');

    // An unknown named event is refused honestly, not guessed.
    const unknownVoice = await agent.processVoiceInput('how many days until my birthday?');
    assert.equal(unknownVoice.actionName, 'days_until');
    assert.match(unknownVoice.speechReply, /don\u2019t know the date for "my birthday"/);
  });

  it('uses local calendar today/tomorrow at Christmas through action and voice', async (t) => {
    // Construct each instant in the local timezone, not from a UTC date string.
    const eve = new Date(2026, 11, 24, 23, 59, 0);
    const christmas = new Date(2026, 11, 25, 0, 1, 0);
    t.mock.timers.enable({ apis: ['Date'], now: eve });
    const agent = new JarvisVoiceAgent({ switchView: () => {} });
    const check = async (expected: string) => {
      const action = await executeKevoAction('days_until', { query: 'Christmas' }, {} as any);
      assert.equal(action.handled, true);
      assert.equal(action.speechReply, expected);
      const voice = await agent.processVoiceInput('how many days until Christmas?');
      assert.equal(voice.handled, true);
      assert.equal(voice.actionName, 'days_until');
      assert.equal(voice.speechReply, expected);
    };
    await check('Tomorrow is Christmas (December 25, 2026).');
    t.mock.timers.setTime(christmas.getTime());
    await check('Today is Christmas (December 25, 2026).');
  });
});
