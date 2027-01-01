import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseNamedTimerRequest, setNamedTimer } from '../src/workspace/jarvis/voice/kevo-named-timer.ts';

test('parseNamedTimerRequest extracts minutes and name', () => {
  const r = parseNamedTimerRequest('set a timer for 10 minutes called tea');
  assert.deepEqual(r, { minutes: 10, name: 'tea' });
  assert.equal(parseNamedTimerRequest('hello'), null);
  assert.equal(parseNamedTimerRequest('set a timer for 0 minutes called tea'), null);
});

test('setNamedTimer confirms', () => {
  const reply = setNamedTimer(10, 'tea');
  assert.equal(reply, 'Timer tea set for 10 minutes.');
});
