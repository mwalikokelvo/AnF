import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countPendingReminders, formatReminderCount } from '../src/workspace/jarvis/voice/kevo-queue.ts';

test('reminder count: three pending', () => {
  const reminders = [
    { message: 'a', fired: false },
    { message: 'b', fired: false },
    { message: 'c', fired: true },
    { message: 'd', fired: false },
  ];
  assert.equal(countPendingReminders(reminders), 3);
  assert.equal(formatReminderCount(3), 'You have 3 reminders.');
});

test('reminder count: zero', () => {
  assert.equal(countPendingReminders([]), 0);
  assert.equal(formatReminderCount(0), 'You have no reminders.');
});
