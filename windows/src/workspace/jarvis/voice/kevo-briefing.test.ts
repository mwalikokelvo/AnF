import { buildDailyBriefing } from './kevo-briefing';

describe('kevo-briefing', () => {
  it('builds a full briefing', () => {
    const s = buildDailyBriefing({
      greeting: 'Good morning',
      weather: 'Sunny, 22 degrees.',
      shoppingCount: 3,
      reminderCount: 1,
      historyFact: 'The first computer mouse was demonstrated.',
    });
    expect(s).toContain('Good morning, sir.');
    expect(s).toContain('Sunny, 22 degrees.');
    expect(s).toContain('3 items');
    expect(s).toContain('1 reminder');
    expect(s).toContain('Today in history');
  });

  it('handles empty inputs gracefully', () => {
    const s = buildDailyBriefing({});
    expect(s).toContain('Good morning, sir.');
    expect(s).toContain('shopping list is clear');
  });
});
