/**
 * Kevo weather via Open-Meteo (no key, free for non-commercial).
 * Location: uses system geolocation if available, else a configurable default or last known.
 * Inspired by Mycroft/OVOS weather skill and Siri/Alexa weather queries.
 */

export interface WeatherNow {
  temperature: number;
  windspeed: number;
  weathercode: number;
  is_day: number;
  time: string;
}

export interface WeatherResult {
  ok: boolean;
  speech: string;
  data?: WeatherNow;
}

const WEATHER_CODES: Record<number, string> = {
  0: 'clear skies',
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

function describeCode(code: number): string {
  return WEATHER_CODES[code] ?? 'mixed conditions';
}

export async function fetchWeather(lat: number, lon: number, fetchFn: typeof fetch = fetch): Promise<WeatherResult> {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return { ok: false, speech: 'I need a valid location for the weather, sir.' };
  }
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true`;
    const res = await fetchFn(url);
    if (!res.ok) return { ok: false, speech: `The weather service answered ${res.status}, sir.` };
    const data = await res.json() as { current_weather?: WeatherNow };
    const now = data.current_weather;
    if (!now) return { ok: false, speech: 'No current weather data, sir.' };
    const desc = describeCode(now.weathercode);
    const day = now.is_day ? 'daytime' : 'nighttime';
    const speech = `Currently ${now.temperature} degrees with ${desc} and wind at ${now.windspeed} kilometres per hour. It is ${day}, sir.`;
    return { ok: true, speech, data: now };
  } catch (err) {
    return { ok: false, speech: 'I could not reach the weather service, sir.' };
  }
}

/** Parse "weather", "what's the weather", "weather in London" etc. */
export function isWeatherRequest(lower: string): boolean {
  return /\b(weather|forecast|temperature outside|how hot|how cold|is it raining)\b/.test(lower);
}
