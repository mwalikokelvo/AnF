/**
 * Basic tests for new Kevo weather, news and days-until helpers.
 * Pure functions where possible; network calls are mocked or skipped in CI.
 */
import { describe, it, expect } from 'vitest';
import { formatWeather, type WeatherResult } from '../src/workspace/jarvis/voice/kevo-weather';
import { formatHeadlines } from '../src/workspace/jarvis/voice/kevo-news';
import { daysUntil, answerDaysUntil } from '../src/workspace/jarvis/voice/kevo-days';

describe('Kevo new capabilities', () => {
  it('formats weather speech', () => {
    const wx: WeatherResult = { city: 'London', temperature: 12, unit: '°C', description: 'partly cloudy' };
    expect(formatWeather(wx)).toContain('London');
    expect(formatWeather(wx)).toContain('12');
  });

  it('formats headlines', () => {
    const h = [{ title: 'Test headline' }];
    expect(formatHeadlines(h)).toContain('Test headline');
  });

  it('computes days until Christmas', () => {
    const now = new Date(2026, 10, 29); // 29 Nov 2026
    const reply = answerDaysUntil('Christmas', now);
    expect(reply).toMatch(/days until Christmas/);
  });

  it('daysUntil helper', () => {
    const from = new Date(2026, 0, 1);
    const to = new Date(2026, 0, 11);
    expect(daysUntil(to, from)).toBe(10);
  });
});
