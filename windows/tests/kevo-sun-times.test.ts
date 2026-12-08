import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  JarvisVoiceAgent,
  fetchSunTimes,
  formatSunTime,
  parseSunTimesRequest,
  sunTimesPlace,
} from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import type { LookupFetch } from '../src/workspace/jarvis/voice/kevo-online';

const GEO = { results: [{ latitude: -1.29, longitude: 36.82, name: 'Nairobi', country: 'Kenya' }] };
const SUN = {
  daily: {
    sunrise: ['2026-12-08T07:12', '2026-12-08T07:13'],
    sunset: ['2026-12-08T16:48', '2026-12-08T16:49'],
  },
};

function mockFetch(sun: unknown = SUN, geo: unknown = GEO): LookupFetch {
  return async (url: string) => {
    if (url.startsWith('https://geocoding-api.open-meteo.com/')) return { ok: true, status: 200, json: async () => geo };
    assert.match(url, /daily=sunrise,sunset/);
    assert.match(url, /forecast_days=2/);
    return { ok: true, status: 200, json: async () => sun };
  };
}

describe('Kevo sun times: lookup', () => {
  it('reads sunrise and sunset in local time', async () => {
    assert.equal(
      await fetchSunTimes('Nairobi', { fetchFn: mockFetch() }),
      'In Nairobi today, the sun rises at 7:12 AM and sets at 4:48 PM.',
    );
    assert.equal(
      await fetchSunTimes('Nairobi', { day: 1, fetchFn: mockFetch() }),
      'In Nairobi tomorrow, the sun rises at 7:13 AM and sets at 4:49 PM.',
    );
    assert.equal(
      await fetchSunTimes('Nairobi', { kind: 'sunrise', fetchFn: mockFetch() }),
      'In Nairobi today, the sun rises at 7:12 AM.',
    );
    assert.equal(
      await fetchSunTimes('Nairobi', { day: 1, kind: 'sunset', fetchFn: mockFetch() }),
      'In Nairobi tomorrow, the sun sets at 4:49 PM.',
    );
  });

  it('says so when the service sends no sun time, no place, or never answers', async () => {
    await assert.rejects(
      fetchSunTimes('Nairobi', { fetchFn: mockFetch({ daily: { sunrise: [null, null], sunset: ['2026-12-08T16:48', '2026-12-08T16:49'] } }) }),
      /sent no sunrise time/,
    );
    await assert.rejects(
      fetchSunTimes('Nairobi', { kind: 'sunset', fetchFn: mockFetch({ daily: { sunrise: ['2026-12-08T07:12', '2026-12-08T07:13'], sunset: [null, null] } }) }),
      /sent no sunset time/,
    );
    await assert.rejects(fetchSunTimes('Nowhereville', { fetchFn: mockFetch(SUN, { results: [] }) }), /could not find a place called Nowhereville/);
    const hanging: LookupFetch = () => new Promise<never>(() => {});
    const started = Date.now();
    await assert.rejects(fetchSunTimes('Nairobi', { fetchFn: hanging, timeoutMs: 50 }), /did not answer/);
    assert.ok(Date.now() - started < 5000, `took ${Date.now() - started}ms`);
  });

  it('formats Open-Meteo local times as 12-hour clock', () => {
    assert.equal(formatSunTime('2026-12-08T07:12'), '7:12 AM');
    assert.equal(formatSunTime('2026-12-08T00:05'), '12:05 AM');
    assert.equal(formatSunTime('2026-12-08T12:00'), '12:00 PM');
    assert.equal(formatSunTime('2026-12-08T23:59'), '11:59 PM');
    assert.equal(formatSunTime('not a time'), null);
    assert.equal(formatSunTime(null), null);
    assert.equal(formatSunTime(undefined), null);
  });
});

describe('Kevo sun times: parsing', () => {
  it('parses the sunrise, sunset and both forms, tomorrow when said', () => {
    assert.deepEqual(parseSunTimesRequest('when does the sun set today'), { kind: 'sunset', day: 0 });
    assert.deepEqual(parseSunTimesRequest('when does the sun rise tomorrow'), { kind: 'sunrise', day: 1 });
    assert.deepEqual(parseSunTimesRequest('what time is sunset'), { kind: 'sunset', day: 0 });
    assert.deepEqual(parseSunTimesRequest('what time is sunrise in nairobi tomorrow'), { kind: 'sunrise', day: 1 });
    assert.deepEqual(parseSunTimesRequest('sunset time'), { kind: 'sunset', day: 0 });
    assert.deepEqual(parseSunTimesRequest('what time does the sun set in nairobi'), { kind: 'sunset', day: 0 });
    assert.deepEqual(parseSunTimesRequest('sunrise and sunset times'), { kind: 'both', day: 0 });
    assert.deepEqual(parseSunTimesRequest('when is sunrise and sunset tomorrow'), { kind: 'both', day: 1 });
  });

  it('does not steal the clock or other requests', () => {
    for (const no of [
      'what time is it',
      "what's the time in tokyo",
      'when does the shop open',
      'play sunset song',
      "what's the weather",
      'when does the sun set on my birthday',
    ]) assert.equal(parseSunTimesRequest(no), null, no);
  });

  it('finds the place in a sun-times request', () => {
    assert.equal(sunTimesPlace('when does the sun set today in Nairobi'), 'Nairobi');
    assert.equal(sunTimesPlace('what time is sunset in Nairobi tomorrow'), 'Nairobi');
    assert.equal(sunTimesPlace('sunrise and sunset times in New York'), 'New York');
    assert.equal(sunTimesPlace('when does the sun set today'), undefined);
  });
});

describe('Kevo sun times: voice', () => {
  it('answers sunrise and sunset through the dispatcher, not with the clock', async () => {
    const realFetch = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = (async (url: string) => {
      calls++;
      if (String(url).startsWith('https://geocoding-api.open-meteo.com/')) return { ok: true, status: 200, json: async () => GEO } as any;
      return { ok: true, status: 200, json: async () => SUN } as any;
    }) as any;
    try {
      const agent = new JarvisVoiceAgent({ switchView: () => {}, weatherEnabled: () => true } as any);
      const set = await agent.processVoiceInput('when does the sun set today in Nairobi?');
      assert.equal(set.actionName, 'sun_times');
      assert.equal(set.speechReply, 'In Nairobi today, the sun sets at 4:48 PM.');
      // "what time is sunrise" must not fall through to the clock ("It is ...").
      const rise = await agent.processVoiceInput('what time is sunrise in Nairobi tomorrow?');
      assert.equal(rise.actionName, 'sun_times');
      assert.equal(rise.speechReply, 'In Nairobi tomorrow, the sun rises at 7:13 AM.');
      assert.ok(calls >= 4, `expected geocode + sun-times calls, got ${calls}`);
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
      const needsPlace = await agent.processVoiceInput('when does the sun set today?');
      assert.equal(needsPlace.actionName, 'sun_times_needs_place');
      assert.match(needsPlace.speechReply, /Which city\?/);
      assert.equal(fetched, false);
      const off = new JarvisVoiceAgent({ switchView: () => {}, weatherEnabled: () => false } as any);
      const offRes = await off.processVoiceInput('what time is sunset in Nairobi?');
      assert.equal(offRes.actionName, 'sun_times_off');
      assert.match(offRes.speechReply, /Weather is off/);
      assert.equal(fetched, false);
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});
