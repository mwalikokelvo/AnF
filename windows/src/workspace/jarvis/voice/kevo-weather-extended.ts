/** Extended weather using Open-Meteo daily forecast: multi-day and rain probability. */

import { onlineGet, type LookupFetch } from './kevo-online';

export interface DailyWeather {
  date: string;
  tempMax: number;
  tempMin: number;
  precipitationProbability: number;
  weatherCode: number;
}

/** Fetch 7-day daily forecast for lat/lon. */
export async function dailyForecast(lat: number, lon: number, fetchFn?: LookupFetch): Promise<DailyWeather[]> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weathercode&timezone=auto&forecast_days=7`;
  const res = await onlineGet(url, 'Open-Meteo', fetchFn);
  if (!res.ok) throw new Error(`Open-Meteo answered ${res.status}.`);
  const data = (await res.json()) as {
    daily?: {
      time?: string[];
      temperature_2m_max?: number[];
      temperature_2m_min?: number[];
      precipitation_probability_max?: number[];
      weathercode?: number[];
    };
  };
  const d = data.daily;
  if (!d?.time) return [];
  return d.time.map((date, i) => ({
    date,
    tempMax: d.temperature_2m_max?.[i] ?? 0,
    tempMin: d.temperature_2m_min?.[i] ?? 0,
    precipitationProbability: d.precipitation_probability_max?.[i] ?? 0,
    weatherCode: d.weathercode?.[i] ?? 0,
  }));
}

/** Spoken summary for tomorrow or a day offset. */
export function spokenDaily(day: DailyWeather, place = 'there'): string {
  const rain = day.precipitationProbability > 40 ? ` with a ${day.precipitationProbability} percent chance of rain` : '';
  return `In ${place} on ${day.date}, expect ${day.tempMax} to ${day.tempMin} degrees${rain}.`;
}
