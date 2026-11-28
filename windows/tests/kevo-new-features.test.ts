import { describe, it, expect } from 'node:test';
import { composeBriefing } from '../src/workspace/jarvis/voice/kevo-daily-briefing';

describe('Kevo new features', () => {
  it('composes a briefing with all parts', () => {
    const text = composeBriefing({
      time: '9:00',
      weather: 'Sunny, 22 degrees.',
      reminders: ['call Mum', 'buy milk'],
      readingNudge: 'You have 20 pages left in the current book.',
    });
    expect(text).toContain('9:00');
    expect(text).toContain('Sunny');
    expect(text).toContain('2 reminder');
    expect(text).toContain('20 pages');
  });

  it('handles empty reminders', () => {
    const text = composeBriefing({ time: 'now', reminders: [] });
    expect(text).not.toContain('reminder');
  });
});
