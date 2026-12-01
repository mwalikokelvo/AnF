/**
 * Air quality via free Open-Meteo (no key). Complements existing weather.
 * Inspired by voice assistants that report AQI alongside weather.
 */

import { onlineGet, type LookupFetch } from './kevo-online';

export interface AirQualityResult {
  aqi: number | null;
  category: string;
  pm25: number | null;
  pm10: number | null;
  place: string;
}

export function aqiCategory(aqi: number | null): string {
  if (aqi == null) return 'unknown';
  if (aqi <= 20) return 'good';
  if (aqi <= 40) return 'fair';
  if (aqi <= 60) return 'moderate';
  if (aqi <= 80) return 'poor';
  if (aqi <= 100) return 'very poor';
  return 'extremely poor';
}

export async function fetchAirQuality(
  lat: number,
  lon: number,
  place: string,
  fetchFn?: LookupFetch,
  timeoutMs = 3000
): Promise<AirQualityResult> {
  const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=european_aqi,pm10,pm2_5`;
  const res = await onlineGet(url, 'air quality', fetchFn, {}, timeoutMs);
  if (!res.ok) throw new Error(`air quality service answered ${res.status}`);
  const data = (await res.json()) as {
    current?: { european_aqi?: number; pm2_5?: number; pm10?: number };
  };
  const aqi = data.current?.european_aqi ?? null;
  return {
    aqi,
    category: aqiCategory(aqi),
    pm25: data.current?.pm2_5 ?? null,
    pm10: data.current?.pm10 ?? null,
    place,
  };
}

export function formatAirQuality(q: AirQualityResult): string {
  if (q.aqi == null) return `I couldn't get air quality for ${q.place}.`;
  return `Air quality in ${q.place} is ${q.category} (European AQI ${q.aqi}). PM2.5 is ${q.pm25 ?? 'unknown'}, PM10 is ${q.pm10 ?? 'unknown'}.`;
}
