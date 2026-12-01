/**
 * Kevo Air Quality lookup using free Open-Meteo Air Quality API.
 * No key required for non-commercial use.
 * Inspired by voice assistants that report AQI and pollutants.
 */

export interface AirQualityResult {
  location: string;
  europeanAqi?: number;
  usAqi?: number;
  pm25?: number;
  time: string;
}

export async function getAirQuality(lat: number, lon: number, locationName = 'your location'): Promise<AirQualityResult | null> {
  try {
    const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=european_aqi,us_aqi,pm2_5&timezone=auto`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    const current = data.current || {};
    return {
      location: locationName,
      europeanAqi: current.european_aqi,
      usAqi: current.us_aqi,
      pm25: current.pm2_5,
      time: current.time || '',
    };
  } catch {
    return null;
  }
}

export function formatAirQuality(result: AirQualityResult | null): string {
  if (!result) return 'I could not get the air quality right now, sir.';
  const parts: string[] = [];
  if (result.europeanAqi != null) parts.push(`European AQI ${result.europeanAqi}`);
  if (result.usAqi != null) parts.push(`US AQI ${result.usAqi}`);
  if (result.pm25 != null) parts.push(`PM2.5 ${result.pm25} µg/m³`);
  return parts.length ? `Air quality in ${result.location}: ${parts.join(', ')}.` : 'Air quality data unavailable.';
}
