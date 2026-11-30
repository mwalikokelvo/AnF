/**
 * Kevo Weather (Open-Meteo, no API key required for non-commercial use).
 * Supports current conditions and simple daily forecast by city name.
 * Geocodes via Open-Meteo geocoding API.
 * Attribution: Weather data by Open-Meteo.com (CC BY 4.0).
 */
export interface WeatherResult {
  location: string;
  temperature: number;
  unit: string;
  description: string;
  windSpeed?: number;
  humidity?: number;
  forecast?: string;
}

const GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';

async function geocode(city: string): Promise<{ lat: number; lon: number; name: string } | null> {
  const url = `${GEOCODE_URL}?name=${encodeURIComponent(city)}&count=1&language=en&format=json`;
  const res = await fetch(url);
  if (!res.ok) return null;
  const data = await res.json();
  const result = data.results?.[0];
  if (!result) return null;
  return { lat: result.latitude, lon: result.longitude, name: result.name };
}

export async function getWeather(city: string, forecastDays = 0): Promise<WeatherResult | null> {
  const geo = await geocode(city);
  if (!geo) return null;

  const params = new URLSearchParams({
    latitude: String(geo.lat),
    longitude: String(geo.lon),
    current: 'temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code',
    timezone: 'auto',
  });
  if (forecastDays > 0) {
    params.set('daily', 'temperature_2m_max,temperature_2m_min,weather_code,precipitation_sum');
    params.set('forecast_days', String(Math.min(forecastDays, 7)));
  }

  const res = await fetch(`${FORECAST_URL}?${params}`);
  if (!res.ok) return null;
  const data = await res.json();
  const current = data.current;
  if (!current) return null;

  const code = current.weather_code;
  const description = weatherCodeToText(code);

  let forecast = '';
  if (data.daily && forecastDays > 0) {
    const max = data.daily.temperature_2m_max?.[0];
    const min = data.daily.temperature_2m_min?.[0];
    if (max != null && min != null) {
      forecast = `Tomorrow high ${max}°C, low ${min}°C.`;
    }
  }

  return {
    location: geo.name,
    temperature: current.temperature_2m,
    unit: data.current_units?.temperature_2m || '°C',
    description,
    windSpeed: current.wind_speed_10m,
    humidity: current.relative_humidity_2m,
    forecast,
  };
}

function weatherCodeToText(code: number): string {
  const map: Record<number, string> = {
    0: 'clear sky',
    1: 'mainly clear',
    2: 'partly cloudy',
    3: 'overcast',
    45: 'fog',
    48: 'depositing rime fog',
    51: 'light drizzle',
    53: 'moderate drizzle',
    55: 'dense drizzle',
    61: 'slight rain',
    63: 'moderate rain',
    65: 'heavy rain',
    71: 'slight snow',
    73: 'moderate snow',
    75: 'heavy snow',
    80: 'slight rain showers',
    81: 'moderate rain showers',
    82: 'violent rain showers',
    95: 'thunderstorm',
  };
  return map[code] || 'unknown conditions';
}

export function formatWeather(result: WeatherResult): string {
  let text = `In ${result.location}, it's ${result.temperature}${result.unit} and ${result.description}.`;
  if (result.humidity != null) text += ` Humidity ${result.humidity}%.`;
  if (result.windSpeed != null) text += ` Wind ${result.windSpeed} km/h.`;
  if (result.forecast) text += ` ${result.forecast}`;
  text += ' Data from Open-Meteo.';
  return text;
}
