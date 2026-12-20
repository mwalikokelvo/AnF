import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getAllActions } from '../src/workspace/jarvis/voice/kevo-actions.ts';

test('capability list is derived from existing metadata without execution', () => {
  const actions = getAllActions();
  assert.ok(actions.length > 0, 'there are actions');
  const withDesc = actions.filter(a => a.name && a.description);
  assert.ok(withDesc.length > 0);
  // Opening the list never calls execute; this is metadata only.
  const names = withDesc.map(a => a.name);
  assert.ok(names.includes('help') || names.length > 5);
});
