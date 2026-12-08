/**
 * Tests for the wired air-quality and next-holiday voice answers.
 * Run with: node --test windows/tests/kevo-aqi-holiday.test.ts
 * (or via the project's npm test runner)
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  JarvisVoiceAgent,
  isAirQualityRequest,
  airQualityPlace,
  isHolidayRequest,
  fetchAirQuality,
} from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import {
  getNextHoliday,
  aqiCategory,
  formatAQISpeech,
  formatHolidaySpeech,
  type AQIResult,
  type HolidayResult,
} from '../src/workspace/jarvis/voice/kevo-weather';

describe('Kevo air quality', () => {
  it('tells air quality requests from songs and weather', () => {
    for (const yes of ["what's the air quality", 'how is the air in nairobi', 'air quality in haubstadt', 'tell me the air quality', 'check the air quality for new york', 'air quality index in paris', "how's the air like in nairobi"]) assert.ok(isAirQualityRequest(yes), yes);
    for (const no of ['open weather', "what's the weather", 'what is the air speed', 'play air supply', 'air quality and climate change', 'how clean is the air in the office']) assert.ok(!isAirQualityRequest(no), no);
  });

  it('finds the place as said', () => {
    assert.equal(airQualityPlace("What's the air quality in London?"), 'London');
    assert.equal(airQualityPlace("How's the air in New York today"), 'New York');
    assert.equal(airQualityPlace('air quality for Haubstadt, Indiana'), 'Haubstadt, Indiana');
    assert.equal(airQualityPlace('air quality index in Paris'), 'Paris');
    assert.equal(airQualityPlace("What's the air quality"), undefined);
  });

  it('shares the weather AQI thresholds', () => {
    assert.equal(aqiCategory(42), 'Good');
    assert.equal(aqiCategory(75), 'Moderate');
    assert.equal(aqiCategory(120), 'Unhealthy for Sensitive Groups');
    assert.equal(aqiCategory(200), 'Unhealthy');
  });

  it('builds one spoken line from Open-Meteo, reusing the weather geocoder', async () => {
    const urls: string[] = [];
    const fetchFn = async (url: string) => {
      urls.push(url);
      const body = url.includes('geocoding')
        ? { results: [{ latitude: 38.2, longitude: -87.57, name: 'Haubstadt' }] }
        : { current: { us_aqi: 62, european_aqi: 55 } };
      return { ok: true, status: 200, json: async () => body };
    };
    const line = await fetchAirQuality('Haubstadt', { fetchFn });
    assert.equal(line, 'Air quality in Haubstadt is 62, which is Moderate.');
    assert.match(urls[0], /^https:\/\/geocoding-api\.open-meteo\.com\/v1\/search\?name=Haubstadt&/);
    assert.match(urls[1], /^https:\/\/air-quality-api\.open-meteo\.com\/v1\/air-quality\?latitude=38\.2&longitude=-87\.57&.*current=us_aqi,european_aqi/);
  });

  it('falls back to the European AQI when the US AQI is missing', async () => {
    const fetchFn = async (url: string) => ({ ok: true, status: 200, json: async () => url.includes('geocoding')
      ? { results: [{ latitude: -1.29, longitude: 36.82, name: 'Nairobi' }] }
      : { current: { european_aqi: 30 } } });
    assert.equal(await fetchAirQuality('Nairobi', { fetchFn }), 'Air quality in Nairobi is 30, which is Good.');
  });

  it('says plainly when the air quality service cannot be reached', async () => {
    const fetchFn = async () => { throw new TypeError('Failed to fetch'); };
    await assert.rejects(fetchAirQuality('Nairobi', { fetchFn }), /did not answer\. Check the internet connection/);
  });

  it('says so when the place is unknown, instead of another city\'s air quality', async () => {
    let calls = 0;
    const fetchFn = async () => { calls++; return { ok: true, status: 200, json: async () => ({}) }; };
    await assert.rejects(fetchAirQuality('Nowhereville', { fetchFn }), /could not find a place called Nowhereville/);
    assert.equal(calls, 1);
  });

  it('asks which city when there is no place yet, and takes the answer', async () => {
    const places: (string | undefined)[] = [];
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      weatherEnabled: () => true,
      getAirQuality: async (place) => { places.push(place); return place ? `Air quality in ${place} is 42, which is Good.` : null; },
    });
    const first = await agent.processVoiceInput("What's the air quality?");
    assert.equal(first.actionName, 'air_quality_needs_place');
    assert.match(first.speechReply, /Which city/);
    const second = await agent.processVoiceInput('Nairobi.');
    assert.equal(second.actionName, 'air_quality');
    assert.deepEqual(places, [undefined, 'Nairobi']);
  });

  it('answers with the place named, and stays off with the weather switch', async () => {
    let on = false;
    let asked = 0;
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      weatherEnabled: () => on,
      getAirQuality: async (place) => { asked++; return `Air quality in ${place} is 42, which is Good.`; },
    });
    const off = await agent.processVoiceInput("How's the air in Nairobi?");
    assert.equal(off.actionName, 'air_quality_off');
    assert.match(off.speechReply, /Open-Meteo/);
    assert.equal(asked, 0);
    on = true;
    const res = await agent.processVoiceInput("How's the air in Nairobi?");
    assert.equal(res.actionName, 'air_quality');
    assert.match(res.speechReply, /Air quality in Nairobi is 42/);
    assert.equal(asked, 1);
  });

  it('says so when air quality is not wired into the context', async () => {
    const agent = new JarvisVoiceAgent({ switchView: () => {}, weatherEnabled: () => true });
    const res = await agent.processVoiceInput("What's the air quality in Nairobi?");
    assert.equal(res.actionName, 'air_quality_unavailable');
  });

  it('"air quality index in Paris" answers for Paris, not the saved last place', async () => {
    const places: (string | undefined)[] = [];
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      weatherEnabled: () => true,
      // Like main.ts: no place named means null (the saved last place), never a guess.
      getAirQuality: async (place) => { places.push(place); return place ? `Air quality in ${place} is 42, which is Good.` : null; },
    });
    const res = await agent.processVoiceInput('air quality index in Paris');
    assert.equal(res.actionName, 'air_quality');
    assert.match(res.speechReply, /Air quality in Paris is 42/);
    assert.deepEqual(places, ['Paris']);
  });
});

describe('Kevo next holiday', () => {
  it('tells holiday requests from meetings and songs', () => {
    for (const yes of ['when is the next holiday', "what's the next public holiday", 'what is the next holiday', 'next holiday', 'tell me the next public holiday']) assert.ok(isHolidayRequest(yes), yes);
    for (const no of ['when is the next meeting', 'what is the next song', 'holiday music', 'when is christmas', 'what holidays are in december']) assert.ok(!isHolidayRequest(no), no);
  });

  it('formats the real holiday and AQI shapes as spoken lines', () => {
    const h: HolidayResult = { name: 'Christmas Day', date: '2026-12-25', localName: 'Christmas Day' };
    assert.equal(formatHolidaySpeech(h), 'The next public holiday is Christmas Day on 2026-12-25.');
    const a: AQIResult = { aqi: 42, category: 'Good', location: 'Haubstadt' };
    assert.equal(formatAQISpeech(a), 'Air quality in Haubstadt is 42, which is Good.');
  });

  // The holiday helper caches per country and year, so the failing fetch runs before any success fills the cache.
  it('says plainly when the holiday service cannot be reached', async () => {
    const realFetch = globalThis.fetch;
    globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
    try {
      const res = await getNextHoliday();
      assert.match('error' in res ? res.error : '', /Could not fetch holidays/);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  // A fetch that never answers must fail at the timeout, not hang the voice turn.
  // Runs before the success test below fills the cache; a short timeout keeps it fast.
  it('fails fast when the holiday service never answers, instead of hanging', async () => {
    const started = Date.now();
    const res = await getNextHoliday('US', { fetchFn: () => new Promise<never>(() => {}), timeoutMs: 50 });
    assert.ok(Date.now() - started < 5000, `took ${Date.now() - started}ms`);
    assert.match('error' in res ? res.error : '', /did not answer/);
  });

  it('answers the next public holiday from Nager.Date, default country', async () => {
    const realFetch = globalThis.fetch;
    const holidays: HolidayResult[] = [
      { name: 'Past Holiday', date: '2020-01-01' },
      { name: 'Test Holiday', date: '2099-06-15', localName: 'Test Holiday' },
    ];
    globalThis.fetch = async (url: string) => {
      assert.match(url, /^https:\/\/date\.nager\.at\/api\/v3\/PublicHolidays\/\d{4}\/US$/);
      return { ok: true, status: 200, json: async () => holidays };
    };
    try {
      const agent = new JarvisVoiceAgent({
        switchView: () => {},
        onlineLookupsEnabled: () => true,
      });
      const res = await agent.processVoiceInput('When is the next holiday?');
      assert.equal(res.actionName, 'next_holiday');
      assert.equal(res.speechReply, 'The next public holiday is Test Holiday on 2099-06-15.');
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it('stays off until online lookups are on, and sends nothing until then', async () => {
    let fetched = false;
    const realFetch = globalThis.fetch;
    globalThis.fetch = async () => { fetched = true; return { ok: true, status: 200, json: async () => [] }; };
    try {
      const agent = new JarvisVoiceAgent({
        switchView: () => {},
        onlineLookupsEnabled: () => false,
      });
      const res = await agent.processVoiceInput("What's the next public holiday?");
      assert.equal(res.actionName, 'next_holiday');
      assert.match(res.speechReply, /Online lookups are off/);
      assert.equal(fetched, false);
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});
