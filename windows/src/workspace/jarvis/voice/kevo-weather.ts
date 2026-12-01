/**
 * Kevo weather lookups using the free Open-Meteo API (no key required).
 * Uses geocoding for place names and falls back to a default location.
 * Respects online lookups switch where applicable.
 */

import { onlineGet, ONLINE_LOOKUPS_OFF, type LookupFetch } from './kevo-online';

export interface WeatherResult {
  location: string;
  temperature: number;
  unit: string;
  condition: string;
  windSpeed: number;
}

const DEFAULT_LOCATION = { name: 'London', latitude: 51.5074, longitude: -0.1278 };

/** Parses "weather in Paris" or "what's the weather" */
export function parseWeatherRequest(said: string): { place?: string } | null {
  const lower = said.toLowerCase().replace(/[.!?]+$/, '').trim();
  if (!/(weather|forecast|temperature)/.test(lower)) return null;
  const m = /(?:weather|forecast|temperature)(?:\s+in|\s+for|\s+at)?\s+(.+)/.exec(lower);
  return { place: m ? m[1].trim() : undefined };
}

export function isWeatherRequest(said: string): boolean {
  return parseWeatherRequest(said) !== null;
}

async function geocode(place: string, fetchFn?: LookupFetch): Promise<{ name: string; latitude: number; longitude: number } | null> {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(place)}&count=1`;
  try {
    const res = await onlineGet(url, 'Open-Meteo geocoding', fetchFn);
    const data = await res.json() as any;
    const first = data?.results?.[0];
    if (first) return { name: first.name, latitude: first.latitude, longitude: first.longitude };
  } catch {
    /* fall through */
  }
  return null;
}

export async function fetchWeather(place?: string, fetchFn?: LookupFetch): Promise<WeatherResult | string> {
  let loc = DEFAULT_LOCATION;
  if (place) {
    const geo = await geocode(place, fetchFn);
    if (geo) loc = geo;
    else return `I could not find ${place} for the weather.`;
  }
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,weather_code,wind_speed_10m&timezone=auto`;
  try {
    const res = await onlineGet(url, 'Open-Meteo weather', fetchFn);
    const data = await res.json() as any;
    const current = data.current;
    if (!current) return 'Weather data was not available.';
    const code = current.weather_code;
    const condition = weatherCodeToText(code);
    return {
      location: loc.name,
      temperature: Math.round(current.temperature_2m),
      unit: data.current_units?.temperature_2m || '°C',
      condition,
      windSpeed: Math.round(current.wind_speed_10m),
    };
  } catch (err) {
    return String(err);
  }
}

function weatherCodeToText(code: number): string {
  const map: Record<number, string> = {
    0: 'clear sky', 1: 'mainly clear', 2: 'partly cloudy', 3: 'overcast',
    45: 'fog', 48: 'depositing rime fog',
    51: 'light drizzle', 53: 'moderate drizzle', 55: 'dense drizzle',
    61: 'slight rain', 63: 'moderate rain', 65: 'heavy rain',
    71: 'slight snow', 73: 'moderate snow', 75: 'heavy snow',
    80: 'slight rain showers', 81: 'moderate rain showers', 82: 'violent rain showers',
    95: 'thunderstorm',
  };
  return map[code] || 'unknown conditions';
}

export function formatWeather(result: WeatherResult): string {
  return `The weather in ${result.location} is ${result.temperature}${result.unit} and ${result.condition}, with wind at ${result.windSpeed} km/h.`;
}
