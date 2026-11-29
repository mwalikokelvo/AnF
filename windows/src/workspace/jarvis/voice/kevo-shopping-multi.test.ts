import { parseMultiShoppingItems, formatMultiAddSpeech } from './kevo-shopping-multi';

describe('kevo-shopping-multi', () => {
  it('parses comma and and', () => {
    expect(parseMultiShoppingItems('add milk, eggs and bread')).toEqual(['milk', 'eggs', 'bread']);
    expect(parseMultiShoppingItems('add milk eggs bread')).toEqual(['milk', 'eggs', 'bread']);
  });

  it('dedupes and formats', () => {
    const items = parseMultiShoppingItems('add milk, milk and eggs');
    expect(items).toEqual(['milk', 'eggs']);
    expect(formatMultiAddSpeech(items)).toContain('milk and eggs');
  });
});
