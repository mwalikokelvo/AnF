import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { clearShoppingList, listShoppingList, addToShoppingList } from '../src/workspace/jarvis/voice/kevo-shopping';
import { executeKevoAction } from '../src/workspace/jarvis/voice/kevo-actions';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

// Rebuilt from the stranded grok/kevo-briefing-recs-shopping-plus branch (multi-item shopping add).
describe('Kevo shopping list: several items in one add', () => {
  beforeEach(() => { clearShoppingList(); });

  it('saves "milk, eggs and bread" by voice as three items', async () => {
    const agent = new JarvisVoiceAgent({ switchView: () => {} });
    const res = await agent.processVoiceInput('add milk, eggs and bread to my shopping list');
    assert.equal(res.actionName, 'add_to_shopping_list');
    assert.match(res.speechReply, /Added milk, eggs and bread to your shopping list\. You now have 3 items/);
    assert.match(listShoppingList(), /3 items: milk, eggs, bread\./);
  });

  it('handles the Oxford comma and "&"', async () => {
    const agent = new JarvisVoiceAgent({ switchView: () => {} });
    await agent.processVoiceInput('add apples, pears, and plums to the grocery list');
    await agent.processVoiceInput('add rice, beans & salt to my shopping list');
    assert.match(listShoppingList(), /6 items: apples, pears, plums, rice, beans, salt\./);
  });

  it('keeps one item when there is no comma ("mac and cheese")', async () => {
    const agent = new JarvisVoiceAgent({ switchView: () => {} });
    await agent.processVoiceInput('add mac and cheese to my shopping list');
    assert.match(listShoppingList(), /1 item: mac and cheese\./);
  });

  it('says which items were already on the list', async () => {
    addToShoppingList('eggs');
    const agent = new JarvisVoiceAgent({ switchView: () => {} });
    const res = await agent.processVoiceInput('add milk, eggs and bread to my shopping list');
    assert.match(res.speechReply, /Added milk and bread to your shopping list\. eggs was already on it\. You now have 3 items/);
    const again = await agent.processVoiceInput('add milk, bread to my shopping list');
    assert.match(again.speechReply, /milk and bread are already on your shopping list/);
  });

  it('splits a comma list passed to the add_to_shopping_list action', async () => {
    const res = await executeKevoAction('add_to_shopping_list', { item: 'coffee, tea, sugar' }, {} as any);
    assert.equal(res.handled, true);
    assert.match(listShoppingList(), /3 items: coffee, tea, sugar\./);
  });
});
