import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getActionByName } from '../src/workspace/jarvis/voice/kevo-actions.ts';

test('tell_joke action is registered', () => {
  const action = getActionByName('tell_joke');
  assert.ok(action);
  assert.equal(action.name, 'tell_joke');
});

test('ask_trivia action is registered', () => {
  const action = getActionByName('ask_trivia');
  assert.ok(action);
  assert.equal(action.name, 'ask_trivia');
});

test('get_weather action is registered', () => {
  const action = getActionByName('get_weather');
  assert.ok(action);
  assert.equal(action.name, 'get_weather');
});
