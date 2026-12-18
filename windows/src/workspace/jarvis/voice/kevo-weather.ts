/**
 * Kevo Weather, Air Quality and Public Holidays (Phase: Voice Assistant Expansion).
 *
 * Uses free public APIs with no keys required:
 * - Open-Meteo for weather and air quality (https://open-meteo.com)
 * - Nager.Date for public holidays (https://date.nager.at)
 *
 * All calls are gated by online lookups setting. Falls back to local cache or offline message.
 * Inspired by Siri, Alexa, Google Assistant weather/briefing capabilities and Spotify-style contextual discovery,
 * implemented from public docs without proprietary code.
 */

import { onlineGet, type LookupFetch } from './kevo-online';

export interface WeatherResult {
  temperature: number;
  condition: string;
  humidity?: number;
  windSpeed?: number;
  location: string;
}

export interface AQIResult {
  aqi: number;
  category: string;
  location: string;
}

export interface HolidayResult {
  name: string;
  date: string;
  localName?: string;
}

const ONLINE_LOOKUPS_OFF = 'Online lookups are off. Turn them on in Kevo settings to use weather, air quality or holiday features.';

/**
 * One place, as Open-Meteo's geocoder found it. The place-resolution path fetchWeather and fetchAirQuality share:
 * the same endpoint, the same "could not find a place" answer, the same 8 second limit.
 * Moved here from jarvis-voice-agent.ts so the get_weather tool can geocode a named
 * city instead of reporting another city's weather under that name.
 */
export async function geocodePlace(place: string, fetchFn?: LookupFetch, timeoutMs?: number): Promise<{ latitude: number; longitude: number; name: string }> {
  const get = (url: string) => onlineGet(url, 'the weather service', fetchFn, undefined, timeoutMs);
  const asked = place.trim();
  if (!asked) throw new Error('say which city.');
  const geo = await get(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(asked)}&count=1&language=en&format=json`);
  if (!geo.ok) throw new Error(`the weather service answered ${geo.status}.`);
  const found = ((await geo.json()) as { results?: { latitude: number; longitude: number; name: string; country?: string }[] }).results?.[0];
  if (!found) throw new Error(`I could not find a place called ${asked}.`);
  return found;
}

/** Simple cache for last successful lookup (in-memory for this session). */
const cache = new Map<string, { data: unknown; at: number }>();
const CACHE_MS = 15 * 60 * 1000; // 15 min

function getCached<T>(key: string): T | null {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.data as T;
  return null;
}

function setCached(key: string, data: unknown) {
  cache.set(key, { data, at: Date.now() });
}

export async function getWeather(lat: number, lon: number, locationName = 'your location'): Promise<WeatherResult | { error: string }> {
  const key = `weather:${lat},${lon}`;
  const cached = getCached<WeatherResult>(key);
  if (cached) return cached;

  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&timezone=auto`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) }); // voice path: never hang an answer
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const current = json.current;
    const codes: Record<number, string> = {
      0: 'clear sky', 1: 'mainly clear', 2: 'partly cloudy', 3: 'overcast',
      45: 'fog', 48: 'depositing rime fog', 51: 'light drizzle', 61: 'slight rain',
      71: 'slight snow', 80: 'rain showers', 95: 'thunderstorm',
    };
    const result: WeatherResult = {
      temperature: current.temperature_2m,
      condition: codes[current.weather_code] || 'unknown conditions',
      humidity: current.relative_humidity_2m,
      windSpeed: current.wind_speed_10m,
      location: locationName,
    };
    setCached(key, result);
    return result;
  } catch (err) {
    return { error: `Could not fetch weather: ${String(err)}` };
  }
}

export async function getAirQuality(lat: number, lon: number, locationName = 'your location'): Promise<AQIResult | { error: string }> {
  const key = `aqi:${lat},${lon}`;
  const cached = getCached<AQIResult>(key);
  if (cached) return cached;

  try {
    const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi,european_aqi&timezone=auto`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const aqi = json.current?.us_aqi ?? json.current?.european_aqi ?? 0;
    const result: AQIResult = { aqi, category: aqiCategory(aqi), location: locationName };
    setCached(key, result);
    return result;
  } catch (err) {
    return { error: `Could not fetch air quality: ${String(err)}` };
  }
}

export async function getNextHoliday(countryCode = 'US', options: { fetchFn?: LookupFetch; timeoutMs?: number } = {}): Promise<HolidayResult | { error: string }> {
  const year = new Date().getFullYear();
  const key = `holiday:${countryCode}:${year}`;
  const cached = getCached<HolidayResult[]>(key);
  let holidays: HolidayResult[] = cached || [];

  if (!holidays.length) {
    try {
      const url = `https://date.nager.at/api/v3/PublicHolidays/${year}/${countryCode}`;
      const res = await onlineGet(url, 'the holiday service', options.fetchFn, undefined, options.timeoutMs);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      holidays = (await res.json()) as HolidayResult[];
      setCached(key, holidays);
    } catch (err) {
      return { error: `Could not fetch holidays: ${String(err)}` };
    }
  }

  const now = new Date();
  const upcoming = holidays
    .map(h => ({ ...h, dateObj: new Date(h.date) }))
    .filter(h => h.dateObj >= now)
    .sort((a, b) => a.dateObj.getTime() - b.dateObj.getTime())[0];

  if (!upcoming) return { error: 'No upcoming holidays found this year.' };
  return { name: upcoming.name || upcoming.localName || 'Holiday', date: upcoming.date, localName: upcoming.localName };
}

/** US AQI number in words; the one place the thresholds live. */
export function aqiCategory(aqi: number): string {
  if (aqi > 150) return 'Unhealthy';
  if (aqi > 100) return 'Unhealthy for Sensitive Groups';
  if (aqi > 50) return 'Moderate';
  return 'Good';
}

export function formatWeatherSpeech(w: WeatherResult): string {
  return `In ${w.location} it is currently ${w.temperature} degrees with ${w.condition}. Humidity is ${w.humidity || 'unknown'} percent.`;
}

export function formatAQISpeech(a: AQIResult): string {
  return `Air quality in ${a.location} is ${a.aqi}, which is ${a.category}.`;
}

export function formatHolidaySpeech(h: HolidayResult): string {
  return `The next public holiday is ${h.name} on ${h.date}.`;
}

export { ONLINE_LOOKUPS_OFF };
