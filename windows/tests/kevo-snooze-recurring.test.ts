import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  clearReminders,
  createReminder,
  listReminders,
  checkDueReminders,
  snoozeNextReminder,
} from '../src/workspace/jarvis/voice/jarvis-schedule.js';

// Snoozing a daily reminder that just went off must not leave two daily reminders behind.
// When it fired, tomorrow's copy was already made; the snoozed one is a one-off.
describe('snooze a daily reminder that just went off (local store)', () => {
  beforeEach(async () => {
    await clearReminders();
  });

  it('keeps exactly one daily reminder, at its usual time', async () => {
    const start = Date.now();
    const usual = start - 1000;
    await createReminder('stretch', usual, 'daily');
    assert.equal((await checkDueReminders(start)).length, 1);

    const res = await snoozeNextReminder(10, start);
    assert.equal(res.ok, true);

    // The snoozed reminder goes off again ten minutes later.
    const later = start + 10 * 60_000;
    const again = await checkDueReminders(later);
    assert.equal(again.length, 1);
    assert.equal(again[0].message, 'stretch');

    const upcoming = (await listReminders()).filter((r) => r.message === 'stretch');
    assert.equal(upcoming.length, 1, 'one stretch reminder tomorrow, not two');
    assert.equal(upcoming[0].trigger_at, usual + 86_400_000);
    assert.equal(upcoming[0].recurring, 'daily');
  });

  it('snoozing a daily reminder before it fires changes nothing (Kelvin, Dec 13 2026)', async () => {
    const start = Date.now();
    await createReminder('walk', start + 60 * 60_000, 'daily');

    const res = await snoozeNextReminder(10, start);
    assert.equal(res.ok, false);

    const snoozed = (await listReminders()).filter((r) => r.message === 'walk');
    assert.equal(snoozed.length, 1);
    assert.equal(snoozed[0].trigger_at, start + 60 * 60_000);
    assert.equal(snoozed[0].recurring, 'daily');

    // When it fires at its usual time, tomorrow's daily copy is made as usual.
    assert.equal((await checkDueReminders(start + 60 * 60_000)).length, 1);
    const upcoming = (await listReminders()).filter((r) => r.message === 'walk');
    assert.equal(upcoming.length, 1);
    assert.equal(upcoming[0].trigger_at, start + 60 * 60_000 + 86_400_000);
    assert.equal(upcoming[0].recurring, 'daily');
  });

  it('a one-off reminder snoozed after it went off stays a one-off', async () => {
    const start = Date.now();
    await createReminder('bread', start - 1000);
    await checkDueReminders(start);
    await snoozeNextReminder(5, start);
    await checkDueReminders(start + 5 * 60_000);
    assert.equal((await listReminders()).length, 0);
  });
});
