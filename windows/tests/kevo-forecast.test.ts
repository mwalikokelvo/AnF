import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  JarvisVoiceAgent,
  fetchWeekForecast,
  fetchRainChance,
  isWeekForecastRequest,
  weekForecastPlace,
  parseRainRequest,
  rainPlace,
} from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import type { LookupFetch } from '../src/workspace/jarvis/voice/kevo-online';

const GEO = { results: [{ latitude: -1.29, longitude: 36.82, name: 'Nairobi', country: 'Kenya' }] };
const WEEK = {
  daily: {
    time: ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'],
    weather_code: [2, 61, 1, 0, 80, 3, 51],
    temperature_2m_max: [24, 22, 25, 26, 23, 21, 22],
    temperature_2m_min: [14, 13, 15, 14, 13, 12, 13],
    precipitation_probability_max: [10, 60, 0, 5, 80, 30, null],
  },
};
const RAIN = {
  daily: {
    weather_code: [2, 61],
    precipitation_probability_max: [10, 60],
  },
};

/** Geocoder + forecast answers for the URL the code asks for; anything else is a test bug. */
function mockFetch(week: unknown = WEEK, rain: unknown = RAIN, geo: unknown = GEO): LookupFetch {
  return async (url: string) => {
    if (url.startsWith('https://geocoding-api.open-meteo.com/')) return { ok: true, status: 200, json: async () => geo };
    if (url.includes('forecast_days=7')) {
      assert.match(url, /precipitation_probability_max/);
      return { ok: true, status: 200, json: async () => week };
    }
    if (url.includes('forecast_days=2')) return { ok: true, status: 200, json: async () => rain };
    throw new Error(`unexpected fetch: ${url}`);
  };
}

describe('Kevo week forecast: lookup', () => {
  it('reads seven days with high, low and rain chance', async () => {
    const line = await fetchWeekForecast('Nairobi', { fetchFn: mockFetch() });
    assert.equal(
      line,
      'The week ahead in Nairobi: Today: partly cloudy, high 24, low 14, 10% chance of rain. ' +
        'Tomorrow: raining, high 22, low 13, 60% chance of rain. ' +
        'Wednesday: partly cloudy, high 25, low 15, 0% chance of rain. ' +
        'Thursday: clear, high 26, low 14, 5% chance of rain. ' +
        'Friday: raining, high 23, low 13, 80% chance of rain. ' +
        'Saturday: cloudy, high 21, low 12, 30% chance of rain. ' +
        'Sunday: drizzling, high 22, low 13.',
    );
  });

  it('says so when the service sends no forecast, no place, or never answers', async () => {
    await assert.rejects(fetchWeekForecast('Nairobi', { fetchFn: mockFetch({ daily: {} }) }), /sent no forecast/);
    await assert.rejects(fetchWeekForecast('Nowhereville', { fetchFn: mockFetch(WEEK, RAIN, { results: [] }) }), /could not find a place called Nowhereville/);
    const hanging: LookupFetch = () => new Promise<never>(() => {});
    const started = Date.now();
    await assert.rejects(fetchWeekForecast('Nairobi', { fetchFn: hanging, timeoutMs: 50 }), /did not answer/);
    assert.ok(Date.now() - started < 5000, `took ${Date.now() - started}ms`);
  });
});

describe('Kevo rain chance: lookup', () => {
  it('reads today and tomorrow as a percentage, not a guess', async () => {
    assert.equal(await fetchRainChance('Nairobi', { fetchFn: mockFetch() }), 'Today in Nairobi: 10% chance of rain.');
    assert.equal(await fetchRainChance('Nairobi', { day: 1, fetchFn: mockFetch() }), 'Tomorrow in Nairobi: 60% chance of rain.');
  });

  it('says so when the service sends no rain probability', async () => {
    await assert.rejects(
      fetchRainChance('Nairobi', { fetchFn: mockFetch(WEEK, { daily: { precipitation_probability_max: [null, null] } }) }),
      /sent no rain forecast/,
    );
  });
});

describe('Kevo week forecast and rain: parsing', () => {
  it('parses the week forms', () => {
    for (const yes of [
      "what's the weather this week",
      'weather this week in nairobi',
      "what's the weather like this week",
      'weather forecast for the week in nairobi',
      '7-day forecast',
      '7 day forecast for nairobi',
      'weekly forecast',
      'what is the week forecast',
    ]) assert.ok(isWeekForecastRequest(yes), yes);
  });

  it('does not steal today, tomorrow or other requests', () => {
    for (const no of [
      "what's the weather",
      "what's the weather tomorrow in nairobi",
      'weather in nairobi',
      'how many days until christmas',
      'play music',
      "what's the weather like in paris in july",
    ]) assert.ok(!isWeekForecastRequest(no), no);
  });

  it('finds the place in a week request', () => {
    assert.equal(weekForecastPlace("what's the weather this week in Nairobi"), 'Nairobi');
    assert.equal(weekForecastPlace('weather forecast for the week in New York'), 'New York');
    assert.equal(weekForecastPlace('7-day forecast for Nairobi'), 'Nairobi');
    assert.equal(weekForecastPlace('weekly forecast in Haubstadt'), 'Haubstadt');
    assert.equal(weekForecastPlace("what's the weather this week"), undefined);
  });

  it('parses the rain forms, tomorrow when said', () => {
    assert.deepEqual(parseRainRequest('will it rain tomorrow'), { day: 1 });
    assert.deepEqual(parseRainRequest('will it rain'), { day: 0 });
    assert.deepEqual(parseRainRequest('is it going to rain today'), { day: 0 });
    assert.deepEqual(parseRainRequest('chance of rain tomorrow in nairobi'), { day: 1 });
    assert.deepEqual(parseRainRequest("what's the chance of rain"), { day: 0 });
  });

  it('does not steal other rain mentions', () => {
    for (const no of [
      'will it rain on my wedding day',
      'will it rain on tuesday',
      'play rain sounds',
      'is it raining now',
      "what's the weather",
    ]) assert.equal(parseRainRequest(no), null, no);
  });

  it('finds the place in a rain request', () => {
    assert.equal(rainPlace('will it rain tomorrow in Nairobi'), 'Nairobi');
    assert.equal(rainPlace('will it rain in Nairobi tomorrow'), 'Nairobi');
    assert.equal(rainPlace('chance of rain in New York'), 'New York');
    assert.equal(rainPlace('will it rain tomorrow'), undefined);
  });
});

describe('Kevo week forecast and rain: voice', () => {
  it('answers the week and the rain chance through the dispatcher', async () => {
    const realFetch = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = (async (url: string) => {
      calls++;
      if (String(url).startsWith('https://geocoding-api.open-meteo.com/')) return { ok: true, status: 200, json: async () => GEO } as any;
      return { ok: true, status: 200, json: async () => (String(url).includes('forecast_days=7') ? WEEK : RAIN) } as any;
    }) as any;
    try {
      const agent = new JarvisVoiceAgent({ switchView: () => {}, weatherEnabled: () => true } as any);
      const week = await agent.processVoiceInput("what's the weather this week in Nairobi?");
      assert.equal(week.actionName, 'week_forecast');
      assert.match(week.speechReply, /The week ahead in Nairobi: Today: partly cloudy, high 24, low 14, 10% chance of rain\./);
      assert.match(week.speechReply, /Sunday: drizzling, high 22, low 13\./);
      const rain = await agent.processVoiceInput('will it rain tomorrow in Nairobi?');
      assert.equal(rain.actionName, 'rain_chance');
      assert.equal(rain.speechReply, 'Tomorrow in Nairobi: 60% chance of rain.');
      assert.ok(calls >= 4, `expected geocode + forecast calls, got ${calls}`);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it('asks which city when no place is named, and stays off until weather is on', async () => {
    let fetched = false;
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async () => {
      fetched = true;
      return { ok: true, status: 200, json: async () => ({}) } as any;
    }) as any;
    try {
      const agent = new JarvisVoiceAgent({ switchView: () => {}, weatherEnabled: () => true } as any);
      const needsPlace = await agent.processVoiceInput("what's the weather this week?");
      assert.equal(needsPlace.actionName, 'week_forecast_needs_place');
      assert.match(needsPlace.speechReply, /Which city\?/);
      const rainNeedsPlace = await agent.processVoiceInput('will it rain tomorrow?');
      assert.equal(rainNeedsPlace.actionName, 'rain_needs_place');
      assert.equal(fetched, false);
      const off = new JarvisVoiceAgent({ switchView: () => {}, weatherEnabled: () => false } as any);
      const offRes = await off.processVoiceInput('7-day forecast for Nairobi');
      assert.equal(offRes.actionName, 'week_forecast_off');
      assert.match(offRes.speechReply, /Weather is off/);
      assert.equal(fetched, false);
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});
