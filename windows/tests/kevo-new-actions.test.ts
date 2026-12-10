import { test } from 'node:test';
import assert from 'node:assert/strict';
import { executeKevoAction, getActionByName } from '../src/workspace/jarvis/voice/kevo-actions.ts';

const onlineCtx = { onlineLookupsEnabled: () => true } as any;

test('tell_joke action is registered', () => {
  const action = getActionByName('tell_joke');
  assert.ok(action);
  assert.equal(action.name, 'tell_joke');
});

test('ask_trivia action is registered', () => {
  const action = getActionByName('ask_trivia');
  assert.ok(action);
  assert.equal(action.name, 'ask_trivia');
});

test('get_weather action is registered', () => {
  const action = getActionByName('get_weather');
  assert.ok(action);
  assert.equal(action.name, 'get_weather');
});

test('get_weather with no place asks which city instead of defaulting to New York', async () => {
  for (const args of [{}, { location: '' }, { location: '  ' }, { latitude: 40.7 }]) {
    const res = await executeKevoAction('get_weather', args, onlineCtx);
    assert.equal(res.actionName, 'get_weather');
    assert.equal(res.handled, true);
    assert.equal(res.speechReply, 'Which city? Say, for example, weather in Nairobi.');
    assert.doesNotMatch(res.speechReply, /New York/);
  }
});

test('get_weather with a named city geocodes it instead of reporting New York weather for it', async () => {
  const realFetch = globalThis.fetch;
  const urls: string[] = [];
  globalThis.fetch = (async (url: string) => {
    urls.push(String(url));
    if (String(url).startsWith('https://geocoding-api.open-meteo.com/')) {
      return { ok: true, status: 200, json: async () => ({ results: [{ latitude: -1.2921, longitude: 36.8219, name: 'Nairobi', country: 'Kenya' }] }) } as any;
    }
    return { ok: true, status: 200, json: async () => ({ current: { temperature_2m: 24, relative_humidity_2m: 60, weather_code: 0, wind_speed_10m: 5 } }) } as any;
  }) as any;
  try {
    const res = await executeKevoAction('get_weather', { location: 'Nairobi' }, onlineCtx);
    assert.equal(res.actionName, 'get_weather');
    assert.equal(res.handled, true);
    assert.match(res.speechReply, /in Nairobi/);
    assert.doesNotMatch(res.speechReply, /New York/);
    // The forecast was fetched for Nairobi's coordinates, never New York's.
    const forecast = urls.find((u) => u.startsWith('https://api.open-meteo.com/'));
    assert.ok(forecast, 'expected a forecast fetch');
    assert.match(forecast as string, /latitude=-1\.2921/);
    assert.match(forecast as string, /longitude=36\.8219/);
    assert.doesNotMatch(urls.join('\n'), /40\.7|-74/);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('get_weather with an unknown place fails honestly instead of answering for somewhere else', async () => {
  const realFetch = globalThis.fetch;
  let fetches = 0;
  globalThis.fetch = (async () => {
    fetches++;
    return { ok: true, status: 200, json: async () => ({ results: [] }) } as any;
  }) as any;
  try {
    const res = await executeKevoAction('get_weather', { location: 'Nowheretown' }, onlineCtx);
    assert.equal(res.actionName, 'get_weather');
    assert.equal(res.handled, false);
    assert.match(res.speechReply, /could not find a place called Nowheretown/);
    assert.equal(fetches, 1, 'only the geocode lookup ran — no forecast was fetched');
  } finally {
    globalThis.fetch = realFetch;
  }
});
