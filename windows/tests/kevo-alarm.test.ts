import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseAlarmRequest,
  setAlarm,
  getAlarms,
  listAlarms,
  cancelAlarm,
} from '../src/workspace/jarvis/voice/kevo-alarm';
import { createReminder, clearReminders } from '../src/workspace/jarvis/voice/jarvis-schedule';
import { executeKevoAction, getActionByName } from '../src/workspace/jarvis/voice/kevo-actions';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

// 06:00 local: a 7 AM alarm fires today, a 6 AM alarm rolls to tomorrow.
const FROM = new Date(2026, 11, 8, 6, 0, 0);

describe('Kevo alarms (thin wrapper over reminders)', () => {
  beforeEach(async () => {
    await clearReminders();
  });

  it('parses set, list and cancel phrasing', () => {
    assert.deepEqual(parseAlarmRequest('wake me at 7 am'), {
      action: 'set', time: '7 am', label: 'Wake up', daily: false,
    });
    assert.deepEqual(parseAlarmRequest('set an alarm for 7:30 am'), {
      action: 'set', time: '7:30 am', label: undefined, daily: false,
    });
    assert.deepEqual(parseAlarmRequest('set an alarm for 7 am every day'), {
      action: 'set', time: '7 am', label: undefined, daily: true,
    });
    assert.deepEqual(parseAlarmRequest('set an alarm for 7 am to call mom'), {
      action: 'set', time: '7 am', label: 'call mom', daily: false,
    });
    assert.deepEqual(parseAlarmRequest('set an alarm to wake me at 7 am'), {
      action: 'set', time: '7 am', label: 'wake me', daily: false,
    });
    assert.deepEqual(parseAlarmRequest('what alarms do i have'), { action: 'list' });
    assert.deepEqual(parseAlarmRequest('list my alarms'), { action: 'list' });
    assert.deepEqual(parseAlarmRequest('cancel my 7 am alarm'), { action: 'cancel', query: '7 am' });
    assert.deepEqual(parseAlarmRequest('cancel all alarms'), { action: 'cancel', query: 'all' });
    assert.deepEqual(parseAlarmRequest('cancel the alarm'), { action: 'cancel', query: 'all' });
  });

  it('does not steal reminder phrasing', () => {
    assert.equal(parseAlarmRequest('set a reminder for 7 am'), null);
    assert.equal(parseAlarmRequest('remind me at 7 am'), null);
    assert.equal(parseAlarmRequest('set an alarm for banana'), null);
  });

  it('sets, lists and cancels alarms on the reminder store', async () => {
    assert.match(await listAlarms(), /no alarms set/);

    const first = await setAlarm('7:00 AM', undefined, false, FROM);
    assert.equal(first.ok, true);
    assert.match(first.speech, /Alarm set for 7:00 AM/);
    assert.ok(first.reminder);
    assert.equal(first.reminder.trigger_at, new Date(2026, 11, 8, 7, 0, 0).getTime());
    assert.match(first.reminder.message, /^Alarm: 7:00 AM/);

    // A time already past today rolls to tomorrow.
    const past = await setAlarm('6:00 AM', undefined, false, FROM);
    assert.equal(past.reminder?.trigger_at, new Date(2026, 11, 9, 6, 0, 0).getTime());

    const daily = await setAlarm('7:00 PM', 'Call mom', true, FROM);
    assert.match(daily.speech, /every day/);
    assert.equal(daily.reminder?.recurring, 'daily');

    // A plain reminder is not an alarm.
    await createReminder('buy milk', new Date(2026, 11, 8, 8, 0, 0).getTime());
    const alarms = await getAlarms();
    assert.equal(alarms.length, 3);
    assert.match(await listAlarms(), /7:00 AM.*6:00 AM.*7:00 PM — Call mom \(every day\)/);

    const cancelled = await cancelAlarm('7:00 AM');
    assert.equal(cancelled.ok, true);
    assert.equal(cancelled.count, 1);
    assert.equal((await getAlarms()).length, 2);

    const missing = await cancelAlarm('3:00 AM');
    assert.equal(missing.ok, false);

    const cleared = await cancelAlarm('all');
    assert.equal(cleared.count, 2);
    assert.match(await listAlarms(), /no alarms set/);

    const bad = await setAlarm('banana');
    assert.equal(bad.ok, false);
    assert.match(bad.speech, /could not understand the time/);
  });

  it('executes alarm actions via executeKevoAction', async () => {
    assert.ok(getActionByName('set_alarm'));
    assert.ok(getActionByName('list_alarms'));
    assert.ok(getActionByName('cancel_alarm'));

    const setRes = await executeKevoAction('set_alarm', { time: '7:00 AM' }, {} as any);
    assert.equal(setRes.handled, true);
    assert.match(setRes.speechReply, /Alarm set for 7:00 AM/);

    const listRes = await executeKevoAction('list_alarms', {}, {} as any);
    assert.equal(listRes.handled, true);
    assert.match(listRes.speechReply, /7:00 AM/);

    const cancelRes = await executeKevoAction('cancel_alarm', { query: '7:00 AM' }, {} as any);
    assert.equal(cancelRes.handled, true);
    assert.match(cancelRes.speechReply, /cancelled/i);
  });

  it('handles voice instructions via JarvisVoiceAgent', async () => {
    const agent = new JarvisVoiceAgent({ switchView: () => {} } as any);

    const setVoice = await agent.processVoiceInput('wake me at 7 am');
    assert.equal(setVoice.handled, true);
    assert.equal(setVoice.actionName, 'set_alarm');
    assert.match(setVoice.speechReply, /Alarm set for 7:00 AM/);

    const listVoice = await agent.processVoiceInput('what alarms do i have');
    assert.equal(listVoice.actionName, 'list_alarms');
    assert.match(listVoice.speechReply, /7:00 AM/);

    const cancelVoice = await agent.processVoiceInput('cancel my 7 am alarm');
    assert.equal(cancelVoice.actionName, 'cancel_alarm');
    assert.match(cancelVoice.speechReply, /cancelled/i);

    // A plain reminder still goes to the reminder path, not alarms.
    const reminderVoice = await agent.processVoiceInput('remind me to call mom');
    assert.equal(reminderVoice.actionName, 'create_reminder');
    await clearReminders();
  });
});
