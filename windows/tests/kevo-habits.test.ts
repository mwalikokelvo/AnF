import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  addHabit,
  checkHabit,
  listHabits,
  formatHabits,
  removeHabit,
  clearHabits,
} from '../src/workspace/jarvis/voice/kevo-habits';
import { executeKevoAction, getActionByName } from '../src/workspace/jarvis/voice/kevo-actions';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('Kevo habit tracker', () => {
  beforeEach(() => {
    clearHabits();
  });

  it('adds, lists and removes habits directly', () => {
    assert.match(formatHabits(listHabits()), /no habits yet/);
    assert.match(addHabit('reading'), /Added habit reading/);
    assert.match(addHabit('Reading'), /already have a habit/);
    assert.match(addHabit('morning run'), /Added habit morning run/);
    assert.match(formatHabits(listHabits()), /reading \(streak 0\)/);
    assert.match(removeHabit('morning run'), /Removed habit morning run/);
    assert.match(removeHabit('yoga'), /is not one of your habits/);
    assert.match(clearHabits(), /Cleared 1 habit/);
    assert.match(formatHabits(listHabits()), /no habits yet/);
  });

  it('counts a streak only once per day, across consecutive days', () => {
    addHabit('reading');
    const day1 = new Date(2026, 11, 8, 9, 0, 0);
    assert.match(checkHabit('reading', day1), /Streak is now 1/);
    // A second check-off the same day does not grow the streak.
    assert.match(checkHabit('reading', new Date(2026, 11, 8, 21, 0, 0)), /already checked off today/);
    assert.equal(listHabits()[0].streak, 1);
    // The next day continues the streak.
    assert.match(checkHabit('reading', new Date(2026, 11, 9, 9, 0, 0)), /Streak is now 2/);
    // After a missed day the streak restarts at 1 instead of inflating.
    const lapsed = checkHabit('reading', new Date(2026, 11, 11, 9, 0, 0));
    assert.match(lapsed, /Streak is now 1/);
    assert.match(lapsed, /lapsed/);
    assert.match(checkHabit('reading', new Date(2026, 11, 11, 10, 0, 0)), /already checked off today/);
  });

  it('refuses to check off a habit that does not exist', () => {
    assert.match(checkHabit('yoga'), /have no habit called yoga/);
  });

  it('executes habit actions via executeKevoAction', async () => {
    assert.ok(getActionByName('add_habit'));
    assert.ok(getActionByName('check_habit'));
    assert.ok(getActionByName('list_habits'));
    assert.ok(getActionByName('remove_habit'));

    const addRes = await executeKevoAction('add_habit', { name: 'prayer' }, {} as any);
    assert.equal(addRes.handled, true);
    assert.match(addRes.speechReply, /Added habit prayer/);

    const checkRes = await executeKevoAction('check_habit', { name: 'prayer' }, {} as any);
    assert.equal(checkRes.handled, true);
    assert.match(checkRes.speechReply, /Streak is now 1/);

    const listRes = await executeKevoAction('list_habits', {}, {} as any);
    assert.equal(listRes.handled, true);
    assert.match(listRes.speechReply, /prayer \(streak 1\)/);

    const missingRes = await executeKevoAction('check_habit', { name: 'nope' }, {} as any);
    assert.equal(missingRes.handled, false);
    assert.equal(missingRes.reason, 'NOT_FOUND');

    const removeRes = await executeKevoAction('remove_habit', { name: 'prayer' }, {} as any);
    assert.equal(removeRes.handled, true);
    assert.match(removeRes.speechReply, /Removed habit prayer/);
  });

  it('handles voice instructions via JarvisVoiceAgent', async () => {
    const agent = new JarvisVoiceAgent({ switchView: () => {} });

    const addVoice = await agent.processVoiceInput('add reading to my habits');
    assert.equal(addVoice.handled, true);
    assert.equal(addVoice.actionName, 'add_habit');
    assert.match(addVoice.speechReply, /Added habit reading/);

    const checkVoice = await agent.processVoiceInput('check off reading');
    assert.equal(checkVoice.handled, true);
    assert.equal(checkVoice.actionName, 'check_habit');
    assert.match(checkVoice.speechReply, /Streak is now 1/);

    const againVoice = await agent.processVoiceInput('check off reading');
    assert.match(againVoice.speechReply, /already checked off today/);

    const listVoice = await agent.processVoiceInput('list my habits');
    assert.equal(listVoice.handled, true);
    assert.equal(listVoice.actionName, 'list_habits');
    assert.match(listVoice.speechReply, /reading \(streak 1\)/);

    const removeVoice = await agent.processVoiceInput('remove reading from my habits');
    assert.equal(removeVoice.handled, true);
    assert.equal(removeVoice.actionName, 'remove_habit');
    assert.match(removeVoice.speechReply, /Removed habit reading/);

    const clearVoice = await agent.processVoiceInput('clear my habits');
    assert.equal(clearVoice.actionName, 'approval_requested');
    await agent.processVoiceInput('yes');
    assert.match(formatHabits(listHabits()), /no habits yet/);
  });
});
