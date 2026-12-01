/**
 * Kevo Weather: free Open-Meteo forecasts.
 * Inspired by weather capabilities in Siri, Alexa, Google Assistant and OVOS.
 * Uses only the public, documented Open-Meteo API (no key required).
 * Never copies proprietary code.
 */

export interface WeatherForecast {
  location: string;
  currentTempC: number;
  condition: string;
  humidity?: number;
  windKmh?: number;
  highC?: number;
  lowC?: number;
}

const BASE = 'https://api.open-meteo.com/v1/forecast';

function conditionFromCode(code: number): string {
  if (code === 0) return 'clear sky';
  if (code <= 3) return 'partly cloudy';
  if (code <= 48) return 'foggy';
  if (code <= 67) return 'rainy';
  if (code <= 77) return 'snowy';
  if (code <= 82) return 'rain showers';
  if (code <= 86) return 'snow showers';
  return 'thunderstorms';
}

/** Get current weather and today's high/low for a place. Fails soft. */
export async function getWeather(location: string): Promise<WeatherForecast | null> {
  if (!location.trim()) return null;
  try {
    // Geocode first (free, no key)
    const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(location)}&count=1`;
    const geoRes = await fetch(geoUrl);
    if (!geoRes.ok) return null;
    const geo = await geoRes.json();
    const place = geo.results?.[0];
    if (!place) return null;

    const params = new URLSearchParams({
      latitude: String(place.latitude),
      longitude: String(place.longitude),
      current: 'temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m',
      daily: 'temperature_2m_max,temperature_2m_min',
      timezone: 'auto',
      forecast_days: '1',
    });
    const res = await fetch(`${BASE}?${params}`);
    if (!res.ok) return null;
    const data = await res.json();
    const cur = data.current;
    const daily = data.daily;
    return {
      location: place.name || location,
      currentTempC: Math.round(cur.temperature_2m),
      condition: conditionFromCode(cur.weather_code),
      humidity: cur.relative_humidity_2m,
      windKmh: Math.round(cur.wind_speed_10m),
      highC: daily?.temperature_2m_max?.[0] != null ? Math.round(daily.temperature_2m_max[0]) : undefined,
      lowC: daily?.temperature_2m_min?.[0] != null ? Math.round(daily.temperature_2m_min[0]) : undefined,
    };
  } catch {
    return null;
  }
}

/** Format for speech. */
export function formatWeather(w: WeatherForecast): string {
  let s = `In ${w.location} it is ${w.currentTempC} degrees and ${w.condition}.`;
  if (w.highC != null && w.lowC != null) {
    s += ` High ${w.highC}, low ${w.lowC}.`;
  }
  if (w.humidity != null) s += ` Humidity ${w.humidity} percent.`;
  return s;
}
