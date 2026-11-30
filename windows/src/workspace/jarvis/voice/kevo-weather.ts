/**
 * Kevo Weather: current conditions and short forecast via free Open-Meteo API.
 * No API key required. Falls back gracefully if offline or city unknown.
 * Inspired by public weather capabilities in Siri / Google Assistant / Alexa.
 */

const GEOCODE = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST = 'https://api.open-meteo.com/v1/forecast';

export interface WeatherResult {
  city: string;
  temperature: number;
  unit: string;
  description: string;
  windSpeed?: number;
}

const WMO_CODES: Record<number, string> = {
  0: 'clear sky',
  1: 'mainly clear',
  2: 'partly cloudy',
  3: 'overcast',
  45: 'fog',
  48: 'depositing rime fog',
  51: 'light drizzle',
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

export async function fetchWeather(city: string): Promise<WeatherResult | null> {
  try {
    const geoRes = await fetch(`${GEOCODE}?name=${encodeURIComponent(city)}&count=1&language=en&format=json`);
    if (!geoRes.ok) return null;
    const geo = await geoRes.json();
    const place = geo.results?.[0];
    if (!place) return null;

    const params = new URLSearchParams({
      latitude: String(place.latitude),
      longitude: String(place.longitude),
      current: 'temperature_2m,weather_code,wind_speed_10m',
      temperature_unit: 'celsius',
    });
    const wxRes = await fetch(`${FORECAST}?${params}`);
    if (!wxRes.ok) return null;
    const wx = await wxRes.json();
    const cur = wx.current;
    if (!cur) return null;

    const code = cur.weather_code as number;
    return {
      city: place.name,
      temperature: Math.round(cur.temperature_2m),
      unit: '°C',
      description: WMO_CODES[code] || 'unknown conditions',
      windSpeed: cur.wind_speed_10m,
    };
  } catch {
    return null;
  }
}

export function formatWeather(result: WeatherResult): string {
  const wind = result.windSpeed != null ? `, wind ${Math.round(result.windSpeed)} km/h` : '';
  return `In ${result.city} it is ${result.temperature}${result.unit} and ${result.description}${wind}.`;
}
