/**
 * Kevo Air Quality — free Open-Meteo Air Quality API (no key).
 * Trigger: "air quality", "aqi", "how is the air", "pm2.5 in <city>".
 * Uses geocoding then air-quality endpoint. Offline fallback if network fails.
 */
export interface AirQualityResult {
  city: string;
  europeanAqi?: number;
  usAqi?: number;
  pm25?: number;
  description: string;
}

const GEO_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const AQ_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality';

export async function getAirQuality(city: string): Promise<AirQualityResult | null> {
  if (!city || city.trim().length < 2) return null;
  try {
    const geoRes = await fetch(`${GEO_URL}?name=${encodeURIComponent(city)}&count=1&language=en&format=json`);
    if (!geoRes.ok) return null;
    const geo = await geoRes.json();
    const loc = geo.results?.[0];
    if (!loc) return null;
    const { latitude, longitude, name } = loc;
    const aqRes = await fetch(
      `${AQ_URL}?latitude=${latitude}&longitude=${longitude}&current=european_aqi,us_aqi,pm2_5&timezone=auto`
    );
    if (!aqRes.ok) return null;
    const aq = await aqRes.json();
    const current = aq.current || {};
    const eAqi = current.european_aqi;
    const uAqi = current.us_aqi;
    const pm = current.pm2_5;
    let desc = `Air quality in ${name}`;
    if (typeof eAqi === 'number') desc += `, European AQI ${Math.round(eAqi)}`;
    if (typeof uAqi === 'number') desc += `, US AQI ${Math.round(uAqi)}`;
    if (typeof pm === 'number') desc += `, PM2.5 ${pm.toFixed(1)} µg/m³`;
    desc += '.';
    return {
      city: name,
      europeanAqi: eAqi,
      usAqi: uAqi,
      pm25: pm,
      description: desc,
    };
  } catch {
    return null;
  }
}

export function formatAirQuality(result: AirQualityResult | null, city: string): string {
  if (!result) return `I could not get air quality for ${city} right now.`;
  return result.description;
}
