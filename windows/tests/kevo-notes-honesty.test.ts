import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { executeKevoAction } from '../src/workspace/jarvis/voice/kevo-actions';
import { addTodo, clearTodoList, getTodoItems } from '../src/workspace/jarvis/voice/kevo-todo-list';

/**
 * Functioning honesty for notes/tasks/reminders/remember (Dec 27):
 * a dry-run (self-test/preview) must change nothing and say so, and a
 * receipt must never claim verification that did not happen.
 */
describe('notes/tasks/reminders/remember honesty', () => {
  beforeEach(() => { clearTodoList(); });

  it('dry-run todo_add adds nothing and does not claim it did', async () => {
    const res = await executeKevoAction('todo_add', { task: 'dry task' }, { dryRun: true } as never);
    assert.equal(res.verified, false);
    assert.match(res.speechReply, /nothing was (changed|written)/i);
    assert.equal(getTodoItems(true).length, 0);
  });

  it('dry-run todo_complete and clears change nothing', async () => {
    addTodo('real task');
    const done = await executeKevoAction('todo_complete', { task: 'real task' }, { dryRun: true } as never);
    assert.equal(done.verified, false);
    assert.equal(getTodoItems(false).length, 1);
    const cleared = await executeKevoAction('todo_clear_all', {}, { dryRun: true } as never);
    assert.equal(cleared.verified, false);
    assert.match(cleared.speechReply, /nothing was (changed|written)/i);
    assert.equal(getTodoItems(true).length, 1);
    const clearedDone = await executeKevoAction('todo_clear_completed', {}, { dryRun: true } as never);
    assert.equal(clearedDone.verified, false);
    assert.equal(getTodoItems(true).length, 1);
  });

  it('todo_add with an empty task is a failure, not a success', async () => {
    const res = await executeKevoAction('todo_add', { task: '   ' }, {} as never);
    assert.equal(res.handled, false);
    assert.equal(res.status, 'failure');
    assert.equal(res.verified, false);
    assert.equal(getTodoItems(true).length, 0);
  });

  it('dry-run remember_fact stores nothing', async () => {
    let stored = 0;
    const ctx = {
      dryRun: true,
      rememberFact: async () => { stored++; },
      listFacts: async () => [],
    };
    const res = await executeKevoAction('remember_fact', { fact: 'likes tea' }, ctx as never);
    assert.equal(stored, 0);
    assert.equal(res.verified, false);
    assert.match(res.speechReply, /nothing was (changed|written)/i);
  });

  it('remember_fact does not claim confirmation when readback finds nothing', async () => {
    const ctx = {
      rememberFact: async () => ({ id: 'x' }),
      listFacts: async () => [],
    };
    const res = await executeKevoAction('remember_fact', { fact: 'likes tea' }, ctx as never);
    assert.equal(res.verified, false);
    assert.doesNotMatch(res.verificationDetails ?? '', /confirmed/i);
  });

  it('remember_fact verifies only on an exact readback match', async () => {
    const ctx = {
      rememberFact: async () => ({ id: 'x' }),
      listFacts: async () => [{ id: 'y', fact: 'likes tea a lot', category: 'general' }],
    };
    const res = await executeKevoAction('remember_fact', { fact: 'likes tea' }, ctx as never);
    assert.equal(res.verified, false);
    const ctx2 = {
      rememberFact: async () => ({ id: 'x' }),
      listFacts: async () => [{ id: 'x', fact: 'likes tea', category: 'general' }],
    };
    const res2 = await executeKevoAction('remember_fact', { fact: 'likes tea' }, ctx2 as never);
    assert.equal(res2.verified, true);
  });

  it('dry-run forget_fact deletes nothing', async () => {
    let deleted = 0;
    const ctx = {
      dryRun: true,
      listFacts: async () => [{ id: 'f1', fact: 'likes tea', category: 'general' }],
      deleteFact: async () => { deleted++; return true; },
    };
    const res = await executeKevoAction('forget_fact', { query: 'tea' }, ctx as never);
    assert.equal(deleted, 0);
    assert.equal(res.verified, false);
    assert.match(res.speechReply, /nothing was (changed|written)/i);
  });

  it('dry-run create_reminder and cancel_reminder change nothing', async () => {
    let created = 0; let cancelled = 0;
    const ctx = {
      dryRun: true,
      createReminder: async () => { created++; return { id: 'r1' }; },
      cancelReminder: async () => { cancelled++; return true; },
    };
    const made = await executeKevoAction('create_reminder', { message: 'stretch', delay_seconds: 60 }, ctx as never);
    assert.equal(created, 0);
    assert.equal(made.verified, false);
    assert.match(made.speechReply, /nothing was (changed|written)/i);
    const gone = await executeKevoAction('cancel_reminder', { query: 'stretch' }, ctx as never);
    assert.equal(cancelled, 0);
    assert.equal(gone.verified, false);
    assert.match(gone.speechReply, /nothing was (changed|written)/i);
  });
});

import { assertCaptureReadback, captureText, quickCaptureLimit } from '../src/workspace/dashboard-data';

describe('daily-log capture readback', () => {
  it('passes only on the exact stored draft', () => {
    const draft = captureText('', 'buy milk');
    assert.doesNotThrow(() => assertCaptureReadback(draft, draft));
    assert.throws(() => assertCaptureReadback(draft, 'something else'), /did not match on readback/);
    assert.throws(() => assertCaptureReadback(draft, undefined), /did not match on readback/);
  });
  it('quick capture limit is the daily-log limit', () => {
    assert.equal(quickCaptureLimit, 8000);
    assert.throws(() => captureText('', 'x'.repeat(quickCaptureLimit + 1)), /8,000/);
  });
});
