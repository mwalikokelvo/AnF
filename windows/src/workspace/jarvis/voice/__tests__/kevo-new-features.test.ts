import { describe, it, expect, vi } from 'vitest';
import { fetchTopHeadlines, formatHeadlines } from '../kevo-news';
import { getBatteryStatus, getMemoryInfo } from '../kevo-system';
import { recommendSimilar } from '../kevo-recommend';

describe('Kevo new features', () => {
  it('formats headlines nicely', () => {
    const items = [{ title: 'Test headline', link: '' }, { title: 'Another', link: '' }];
    expect(formatHeadlines(items)).toContain('Top world headlines');
    expect(formatHeadlines(items)).toContain('Test headline');
  });

  it('handles empty headlines', () => {
    expect(formatHeadlines([])).toContain('could not fetch');
  });

  it('battery returns a string', async () => {
    const status = await getBatteryStatus();
    expect(typeof status).toBe('string');
    expect(status.length).toBeGreaterThan(5);
  });

  it('memory info returns a string', () => {
    const mem = getMemoryInfo();
    expect(typeof mem).toBe('string');
  });

  it('recommend asks for seed when empty', async () => {
    const rec = await recommendSimilar('');
    expect(rec).toContain('What would you like');
  });
});
