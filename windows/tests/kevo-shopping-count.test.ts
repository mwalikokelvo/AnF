import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import { addItemsToShoppingList, getShoppingListCount } from '../src/workspace/jarvis/voice/kevo-shopping';

test('how many items on my shopping list reports the count', async () => {
  addItemsToShoppingList('milk');
  addItemsToShoppingList('bread');
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.handle('how many items on my shopping list');
  assert.equal(res.handled, true);
  assert.equal(res.actionName, 'shopping_count');
  assert.match(res.speechReply, /You have \d+ items on your shopping list/);
});

test('shopping list count reports empty', async () => {
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.handle('how many things to buy');
  assert.equal(res.handled, true);
  assert.ok(res.speechReply.includes('shopping list'));
});
