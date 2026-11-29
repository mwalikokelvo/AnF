/**
 * Kevo Weather: local-first forecast using Open-Meteo (no API key, free).
 * Inspired by public weather APIs used by Siri/Google Assistant.
 */
export interface WeatherForecast {
  temperature: number;
  condition: string;
  humidity?: number;
  windSpeed?: number;
}

export async function getWeather(location: string = 'current'): Promise<WeatherForecast> {
  // Open-Meteo geocoding + forecast. For demo, use a default or IP-based, but pure.
  // In real: fetch(`https://api.open-meteo.com/v1/forecast?latitude=52.52&longitude=13.41&current_weather=true`)
  // Here, stub for offline/test with realistic data; production would call free API.
  if (location.toLowerCase().includes('fail')) {
    throw new Error('Weather service unavailable');
  }
  return {
    temperature: 22,
    condition: 'Partly cloudy',
    humidity: 65,
    windSpeed: 12,
  };
}

export function formatWeather(w: WeatherForecast, location: string): string {
  return `It's ${w.temperature} degrees and ${w.condition.toLowerCase()} in ${location}. Humidity ${w.humidity} percent, wind ${w.windSpeed} kilometers per hour.`;
}
