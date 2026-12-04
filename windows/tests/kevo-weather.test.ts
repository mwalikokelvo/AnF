/**
 * Tests for Kevo weather / AQI / holiday helpers.
 * Run with: node --test windows/tests/kevo-weather.test.ts
 * (or via the project's npm test runner)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatWeatherSpeech,
  formatAQISpeech,
  formatHolidaySpeech,
  type WeatherResult,
  type AQIResult,
  type HolidayResult,
} from '../src/workspace/jarvis/voice/kevo-weather';

test('formatWeatherSpeech produces natural spoken summary', () => {
  const w: WeatherResult = {
    temperature: 22,
    condition: 'partly cloudy',
    humidity: 55,
    location: 'Nairobi',
  };
  const speech = formatWeatherSpeech(w);
  assert.match(speech, /22 degrees/);
  assert.match(speech, /partly cloudy/);
  assert.match(speech, /Nairobi/);
});

test('formatAQISpeech includes category', () => {
  const a: AQIResult = { aqi: 42, category: 'Good', location: 'Home' };
  const speech = formatAQISpeech(a);
  assert.match(speech, /42/);
  assert.match(speech, /Good/);
});

test('formatHolidaySpeech includes name and date', () => {
  const h: HolidayResult = { name: 'Independence Day', date: '2026-07-04' };
  const speech = formatHolidaySpeech(h);
  assert.match(speech, /Independence Day/);
  assert.match(speech, /2026-07-04/);
});

test('offline message is clear and non-leaking', async () => {
  // Import the constant to ensure it is exported and stable
  const { ONLINE_LOOKUPS_OFF } = await import('../src/workspace/jarvis/voice/kevo-weather');
  assert.match(ONLINE_LOOKUPS_OFF, /Online lookups are off/);
  assert.doesNotMatch(ONLINE_LOOKUPS_OFF, /api\.open-meteo|date\.nager/i);
});
