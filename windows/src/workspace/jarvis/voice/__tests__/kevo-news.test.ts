import { parseNewsRequest, formatHeadlines } from '../kevo-news';

describe('Kevo News', () => {
  it('detects news requests', () => {
    expect(parseNewsRequest('what is the news')).toBe(true);
    expect(parseNewsRequest('headlines')).toBe(true);
    expect(parseNewsRequest('tell me the latest news')).toBe(true);
    expect(parseNewsRequest('play music')).toBe(false);
  });

  it('formats headlines', () => {
    const items = [{ title: 'Test headline one' }, { title: 'Another story' }];
    const spoken = formatHeadlines(items);
    expect(spoken).toContain('1. Test headline one');
    expect(spoken).toContain('2. Another story');
  });
});
