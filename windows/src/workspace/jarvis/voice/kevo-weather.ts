/**
 * Kevo Weather: current conditions and short forecast via Open-Meteo (no key, free for non-commercial).
 * Uses geocoding API then forecast. Attribution: Open-Meteo.com, CC BY 4.0.
 */

import { onlineGet, type LookupFetch } from './kevo-online';
import { bareRequest } from './kevo-fun';

const GEO_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';

export interface WeatherResult {
  place: string;
  tempC: number;
  windKmh: number;
  code: number;
  description: string;
  forecast?: string;
}

const WMO_CODES: Record<number, string> = {
  0: 'clear sky', 1: 'mainly clear', 2: 'partly cloudy', 3: 'overcast',
  45: 'fog', 48: 'depositing rime fog',
  51: 'light drizzle', 53: 'moderate drizzle', 55: 'dense drizzle',
  61: 'slight rain', 63: 'moderate rain', 65: 'heavy rain',
  71: 'slight snow', 73: 'moderate snow', 75: 'heavy snow',
  80: 'slight rain showers', 81: 'moderate rain showers', 82: 'violent rain showers',
  95: 'thunderstorm',
};

export function parseWeatherRequest(lower: string): string | null {
  const said = bareRequest(lower);
  const m = /^(?:what(?:'s| is) the |whats the )?(?:weather|forecast)(?: like)?(?: in | for )?([a-z ]+?)(?: now| today| tomorrow)?$/.exec(said)
    ?? /^(?:weather|forecast)(?: in | for )([a-z ]+)$/.exec(said);
  return m ? m[1].trim() : null;
}

export async function getWeather(place: string, fetchFn: LookupFetch = onlineGet): Promise<WeatherResult | null> {
  const geo = await fetchFn(`${GEO_URL}?name=${encodeURIComponent(place)}&count=1&language=en&format=json`);
  if (!geo || !geo.results || !geo.results[0]) return null;
  const { latitude, longitude, name, country } = geo.results[0];
  const fullPlace = `${name}${country ? ', ' + country : ''}`;

  const forecast = await fetchFn(
    `${FORECAST_URL}?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,wind_speed_10m,weather_code&daily=temperature_2m_max,temperature_2m_min,weather_code&timezone=auto&forecast_days=2`
  );
  if (!forecast || !forecast.current) return null;

  const code = forecast.current.weather_code as number;
  const desc = WMO_CODES[code] || 'unknown conditions';
  const todayMax = forecast.daily?.temperature_2m_max?.[0];
  const todayMin = forecast.daily?.temperature_2m_min?.[0];
  const tomorrow = forecast.daily?.weather_code?.[1] ? WMO_CODES[forecast.daily.weather_code[1]] || '' : '';

  return {
    place: fullPlace,
    tempC: forecast.current.temperature_2m,
    windKmh: forecast.current.wind_speed_10m,
    code,
    description: desc,
    forecast: todayMax && todayMin ? `Today ${todayMin} to ${todayMax}°C. Tomorrow: ${tomorrow}.` : undefined,
  };
}

export function formatWeather(w: WeatherResult): string {
  return `In ${w.place} it is ${w.tempC} degrees Celsius, ${w.description}, wind ${w.windKmh} kilometres per hour. ${w.forecast || ''}`.trim();
}
