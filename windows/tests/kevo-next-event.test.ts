import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isNextEventRequest } from '../src/workspace/jarvis/voice/kevo-next-event.ts';

test('isNextEventRequest matches phrases', () => {
  assert.equal(isNextEventRequest('what is next on my calendar'), true);
  assert.equal(isNextEventRequest('next appointment'), true);
  assert.equal(isNextEventRequest('hello'), false);
});
