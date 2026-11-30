import { describe, it, expect, vi } from 'vitest';
import { isNewsRequest, topNews } from '../src/workspace/jarvis/voice/kevo-news';
import { isSportsRequest } from '../src/workspace/jarvis/voice/kevo-sports';
import { dailyBriefing } from '../src/workspace/jarvis/voice/kevo-briefing';

describe('Kevo news and sports', () => {
  it('detects news requests', () => {
    expect(isNewsRequest("what's in the news")).toBe(true);
    expect(isNewsRequest("top stories")).toBe(true);
    expect(isNewsRequest("play music")).toBe(false);
  });

  it('detects sports requests', () => {
    expect(isSportsRequest("what's the score")).toBe(true);
    expect(isSportsRequest("soccer scores")).toBe(true);
  });

  it('builds a briefing from parts', async () => {
    const b = await dailyBriefing('Sunny, 22 degrees', ['Call Mum'], async () => ({ ok: true, status: 200, json: async () => [1,2,3] } as any));
    expect(b).toContain('Weather');
    expect(b).toContain('Reminders');
  });
});
