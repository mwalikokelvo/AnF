import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  addTodo,
  listTodos,
  getTodoItems,
  completeTodo,
  clearCompletedTodos,
  clearTodoList,
} from '../src/workspace/jarvis/voice/kevo-todo-list';
import { executeKevoAction, getActionByName } from '../src/workspace/jarvis/voice/kevo-actions';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('Kevo to-do list capability', () => {
  beforeEach(() => {
    clearTodoList();
  });

  it('manages to-do operations directly', () => {
    assert.match(listTodos(), /no open to-do items/);
    assert.match(addTodo('write report'), /Added write report/);
    assert.match(addTodo('review PR'), /Added review PR/);
    assert.match(addTodo('write report'), /already on your to-do list/);
    assert.match(listTodos(), /1\. write report; 2\. review PR/);
    assert.equal(getTodoItems().length, 2);

    assert.match(completeTodo('task 2'), /Marked review PR complete/);
    assert.equal(getTodoItems().length, 1);
    assert.match(completeTodo('write report'), /Marked write report complete/);
    assert.match(listTodos(), /no open to-do items/);
    assert.match(completeTodo('nothing here'), /could not find that open task/);

    assert.match(clearCompletedTodos(), /Cleared 2 completed tasks/);
    assert.equal(getTodoItems(true).length, 0);
    assert.match(clearCompletedTodos(), /no completed tasks to clear/);
    assert.match(clearTodoList(), /Cleared 0 tasks/);
  });

  it('completes by number and id as well as text', () => {
    addTodo('first task');
    addTodo('second task');
    assert.match(completeTodo('1'), /Marked first task complete/);
    const remaining = getTodoItems();
    assert.equal(remaining.length, 1);
    assert.match(completeTodo(remaining[0].id), /Marked second task complete/);
  });

  it('executes to-do actions via executeKevoAction', async () => {
    assert.ok(getActionByName('todo_add'));
    assert.ok(getActionByName('todo_list'));
    assert.ok(getActionByName('todo_complete'));
    assert.ok(getActionByName('todo_clear_completed'));
    assert.ok(getActionByName('todo_clear_all'));

    const addRes = await executeKevoAction('todo_add', { task: 'buy tickets' }, {} as any);
    assert.equal(addRes.handled, true);
    assert.match(addRes.speechReply, /Added buy tickets/);

    const listRes = await executeKevoAction('todo_list', {}, {} as any);
    assert.equal(listRes.handled, true);
    assert.match(listRes.speechReply, /buy tickets/);

    const completeRes = await executeKevoAction('todo_complete', { task: 'buy tickets' }, {} as any);
    assert.equal(completeRes.handled, true);
    assert.match(completeRes.speechReply, /Marked buy tickets complete/);

    const missingRes = await executeKevoAction('todo_complete', { task: 'no such task' }, {} as any);
    assert.equal(missingRes.handled, false);
    assert.match(missingRes.speechReply, /could not find/);

    const clearDoneRes = await executeKevoAction('todo_clear_completed', {}, {} as any);
    assert.equal(clearDoneRes.handled, true);
    assert.match(clearDoneRes.speechReply, /Cleared 1 completed task/);

    // A model-chosen whole-list clear confirms first, like the voice path.
    let parked: any;
    const clearRes = await executeKevoAction('todo_clear_all', {}, { requestApproval: (a: any) => { parked = a; } } as any);
    assert.equal(clearRes.actionName, 'approval_requested');
    await parked.answer(true);
  });

  it('handles voice instructions via JarvisVoiceAgent', async () => {
    const agent = new JarvisVoiceAgent({ switchView: () => {} } as any);

    const addVoice = await agent.processVoiceInput('add write report to my to-do list');
    assert.equal(addVoice.handled, true);
    assert.equal(addVoice.actionName, 'todo_add');
    assert.match(addVoice.speechReply, /Added write report/);

    const addTasksVoice = await agent.processVoiceInput('add call mom to my tasks');
    assert.equal(addTasksVoice.actionName, 'todo_add');

    const listVoice = await agent.processVoiceInput("what's on my to-do list");
    assert.equal(listVoice.handled, true);
    assert.equal(listVoice.actionName, 'todo_list');
    assert.match(listVoice.speechReply, /write report/);
    assert.match(listVoice.speechReply, /call mom/);

    const completeVoice = await agent.processVoiceInput('complete task 2');
    assert.equal(completeVoice.handled, true);
    assert.equal(completeVoice.actionName, 'todo_complete');
    assert.match(completeVoice.speechReply, /Marked call mom complete/);

    const markVoice = await agent.processVoiceInput('mark write report done');
    assert.equal(markVoice.actionName, 'todo_complete');
    assert.match(markVoice.speechReply, /Marked write report complete/);

    const clearDoneVoice = await agent.processVoiceInput('clear completed tasks');
    assert.equal(clearDoneVoice.actionName, 'todo_clear_completed');
    assert.match(clearDoneVoice.speechReply, /Cleared 2 completed tasks/);

    await agent.processVoiceInput('add one more thing to my to-do list');
    const clearVoice = await agent.processVoiceInput('clear the to-do list');
    assert.equal(clearVoice.handled, true);
    assert.equal(clearVoice.actionName, 'approval_requested');
    await agent.processVoiceInput('yes');
    assert.match(listTodos(), /no open to-do items/);
  });
});
