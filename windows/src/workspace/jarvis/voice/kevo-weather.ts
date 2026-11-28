/**
 * Kevo weather via Open-Meteo (https://open-meteo.com). Free, no API key.
 * Example: "what's the weather in Nairobi" or "weather".
 */

import type { LookupFetch } from './kevo-online';
import { onlineGet } from './kevo-online';

export interface WeatherReport {
  place: string;
  tempC: number;
  condition: string;
  windKmh?: number;
  humidity?: number;
}

const CONDITIONS: Record<number, string> = {
  0: 'clear',
  1: 'mainly clear',
  2: 'partly cloudy',
  3: 'overcast',
  45: 'foggy',
  48: 'depositing rime fog',
  51: 'light drizzle',
  61: 'slight rain',
  63: 'moderate rain',
  65: 'heavy rain',
  71: 'slight snow',
  73: 'moderate snow',
  75: 'heavy snow',
  80: 'rain showers',
  95: 'thunderstorm',
};

export async function getWeather(place = 'auto', fetchFn?: LookupFetch): Promise<WeatherReport | null> {
  let lat = 0, lon = 0, resolved = place;
  if (place === 'auto' || !place.trim()) {
    // Fallback to a common city if no geolocation; in real app use navigator.geolocation or OS location.
    lat = -1.2921; lon = 36.8219; resolved = 'Nairobi';
  } else {
    const geo = await onlineGet(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(place)}&count=1`, 'geocoding', fetchFn);
    if (!geo.ok) return null;
    const g = (await geo.json()) as { results?: { latitude: number; longitude: number; name: string }[] };
    if (!g.results?.[0]) return null;
    lat = g.results[0].latitude; lon = g.results[0].longitude; resolved = g.results[0].name;
  }
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,wind_speed_10m,relative_humidity_2m&timezone=auto`;
  const res = await onlineGet(url, 'weather service', fetchFn);
  if (!res.ok) return null;
  const data = (await res.json()) as { current?: { temperature_2m?: number; weather_code?: number; wind_speed_10m?: number; relative_humidity_2m?: number } };
  const c = data.current;
  if (!c || typeof c.temperature_2m !== 'number') return null;
  return {
    place: resolved,
    tempC: Math.round(c.temperature_2m),
    condition: CONDITIONS[c.weather_code ?? 0] || 'unknown',
    windKmh: c.wind_speed_10m,
    humidity: c.relative_humidity_2m,
  };
}

export function formatWeather(w: WeatherReport): string {
  const wind = w.windKmh != null ? `, wind ${Math.round(w.windKmh)} km/h` : '';
  const hum = w.humidity != null ? `, humidity ${w.humidity}%` : '';
  return `In ${w.place} it is ${w.tempC} degrees and ${w.condition}${wind}${hum}.`;
}
