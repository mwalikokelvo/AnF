import { test } from 'node:test';
import assert from 'node:assert/strict';
import { executeKevoAction, getActionByName } from '../src/workspace/jarvis/voice/kevo-actions.ts';

const onlineCtx = { onlineLookupsEnabled: () => true } as any;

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

test('get_weather with no place asks which city instead of defaulting to New York', async () => {
  for (const args of [{}, { location: '' }, { location: '  ' }, { latitude: 40.7 }]) {
    const res = await executeKevoAction('get_weather', args, onlineCtx);
    assert.equal(res.actionName, 'get_weather');
    assert.equal(res.handled, true);
    assert.equal(res.speechReply, 'Which city? Say, for example, weather in Nairobi.');
    assert.doesNotMatch(res.speechReply, /New York/);
  }
});
