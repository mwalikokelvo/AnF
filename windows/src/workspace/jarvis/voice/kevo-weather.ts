/**
 * Kevo Weather (Open-Meteo, free, no key).
 * https://open-meteo.com/en/docs
 * Non-commercial use; attribute Open-Meteo.
 */
export interface WeatherResult {
  location: string;
  temperature: number;
  unit: 'C' | 'F';
  description: string;
  precipitationProbability?: number;
  speech: string;
}

export async function getWeather(location: string, unit: 'C' | 'F' = 'C'): Promise<WeatherResult> {
  if (!location || !location.trim()) {
    throw new Error('Location is required');
  }
  const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(location.trim())}&count=1&language=en&format=json`;
  const geoRes = await fetch(geoUrl);
  if (!geoRes.ok) throw new Error('Geocoding failed');
  const geo = await geoRes.json();
  if (!geo.results?.length) throw new Error(`Could not find location: ${location}`);
  const place = geo.results[0];
  const tempUnit = unit === 'F' ? 'fahrenheit' : 'celsius';
  const forecastUrl = `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,weather_code,precipitation_probability&temperature_unit=${tempUnit}&timezone=auto`;
  const foreRes = await fetch(forecastUrl);
  if (!foreRes.ok) throw new Error('Forecast failed');
  const data = await foreRes.json();
  const current = data.current || {};
  const temp = Math.round(current.temperature_2m ?? 0);
  const code = current.weather_code ?? 0;
  const precip = current.precipitation_probability;
  const description = weatherCodeToText(code);
  const speech = `${place.name}: ${temp} degrees ${unit}, ${description}${precip != null ? `, ${precip}% chance of precipitation` : ''}. Data from Open-Meteo.`;
  return {
    location: place.name,
    temperature: temp,
    unit,
    description,
    precipitationProbability: precip,
    speech,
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
    61: 'slight rain',
    63: 'moderate rain',
    65: 'heavy rain',
    71: 'slight snow',
    80: 'rain showers',
    95: 'thunderstorm',
  };
  return map[code] || 'unknown conditions';
}
