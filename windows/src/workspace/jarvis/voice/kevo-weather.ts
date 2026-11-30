/**
 * Weather for Kevo using the free Open-Meteo API (no key required).
 * Current conditions and a short forecast. Online only; fails cleanly if offline.
 * Inspired by public voice-assistant docs (Siri, Gemini, Alexa) for "what's the weather".
 */

const OPEN_METEO = 'https://api.open-meteo.com/v1/forecast';

export interface WeatherResult {
  location: string;
  current: string;
  forecast?: string;
  error?: string;
}

async function geocode(place: string): Promise<{ lat: number; lon: number; name: string } | null> {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(place)}&count=1&language=en&format=json`;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    const hit = data.results?.[0];
    if (!hit) return null;
    return { lat: hit.latitude, lon: hit.longitude, name: hit.name };
  } catch {
    return null;
  }
}

export async function getWeather(place = 'auto'): Promise<WeatherResult> {
  let lat = 0, lon = 0, name = 'here';
  if (place && place !== 'auto' && place !== 'here') {
    const geo = await geocode(place);
    if (!geo) return { location: place, current: '', error: `I could not find ${place}, sir.` };
    lat = geo.lat; lon = geo.lon; name = geo.name;
  } else {
    // Approximate user location via IP is avoided for privacy; fall back to a sensible default or ask.
    // For now require a place or use a default known city if none given.
    return { location: 'your location', current: '', error: 'Please say a city, for example "weather in London", sir.' };
  }

  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    current: 'temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min',
    timezone: 'auto',
    forecast_days: '3',
  });

  try {
    const res = await fetch(`${OPEN_METEO}?${params}`);
    if (!res.ok) return { location: name, current: '', error: 'Weather service is unavailable right now.' };
    const data = await res.json();
    const cur = data.current;
    const daily = data.daily;
    const temp = Math.round(cur.temperature_2m);
    const code = weatherCodeToText(cur.weather_code);
    const current = `${temp} degrees, ${code}, humidity ${cur.relative_humidity_2m} percent, wind ${Math.round(cur.wind_speed_10m)} kilometres per hour.`;
    let forecast = '';
    if (daily && daily.time?.length) {
      const highs = daily.temperature_2m_max.slice(0, 3).map(Math.round);
      const lows = daily.temperature_2m_min.slice(0, 3).map(Math.round);
      forecast = `Next three days: highs of ${highs.join(', ')} and lows of ${lows.join(', ')}.`;
    }
    return { location: name, current, forecast };
  } catch {
    return { location: name, current: '', error: 'Could not reach the weather service. Check your connection, sir.' };
  }
}

function weatherCodeToText(code: number): string {
  const map: Record<number, string> = {
    0: 'clear', 1: 'mainly clear', 2: 'partly cloudy', 3: 'overcast',
    45: 'fog', 48: 'depositing rime fog',
    51: 'light drizzle', 53: 'drizzle', 55: 'dense drizzle',
    61: 'slight rain', 63: 'rain', 65: 'heavy rain',
    71: 'slight snow', 73: 'snow', 75: 'heavy snow',
    80: 'rain showers', 81: 'heavy rain showers', 95: 'thunderstorm',
  };
  return map[code] || 'unknown conditions';
}

export function formatWeatherReply(result: WeatherResult): string {
  if (result.error) return result.error;
  let reply = `In ${result.location}, it is ${result.current}`;
  if (result.forecast) reply += ` ${result.forecast}`;
  return reply + ', sir.';
}
