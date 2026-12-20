import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatRelativeNextReminder } from '../src/workspace/jarvis/voice/kevo-queue.ts';

test('relative next reminder: 45 minutes ahead', () => {
  const now = Date.now();
  const reminders = [{ message: 'call Mum', trigger_at: now + 45 * 60 * 1000, fired: false }];
  assert.equal(formatRelativeNextReminder(reminders, now), 'In 45 minutes.');
});

test('relative next reminder: empty list', () => {
  assert.equal(formatRelativeNextReminder([], Date.now()), 'You have no reminders.');
});

test('relative next reminder: overdue', () => {
  const now = Date.now();
  const reminders = [{ message: 'overdue', trigger_at: now - 1000, fired: false }];
  assert.equal(formatRelativeNextReminder(reminders, now), 'Your next reminder is overdue.');
});
