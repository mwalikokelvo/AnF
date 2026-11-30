/**
 * Air quality index for a city via free Open-Meteo (no key).
 * Complements weather. Online only.
 */

export async function getAirQuality(place: string): Promise<string> {
  // Re-use geocode pattern from weather; simplified for brevity.
  const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(place)}&count=1`;
  try {
    const g = await fetch(geoUrl).then(r => r.json());
    const hit = g.results?.[0];
    if (!hit) return `I could not find ${place}, sir.`;
    const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${hit.latitude}&longitude=${hit.longitude}&current=us_aqi,european_aqi`;
    const data = await fetch(url).then(r => r.json());
    const aqi = data.current?.us_aqi ?? data.current?.european_aqi;
    if (aqi == null) return 'Air quality data is not available right now, sir.';
    const level = aqi < 50 ? 'good' : aqi < 100 ? 'moderate' : aqi < 150 ? 'unhealthy for sensitive groups' : 'unhealthy';
    return `In ${hit.name} the air quality index is about ${Math.round(aqi)}, which is ${level}, sir.`;
  } catch {
    return 'Could not reach the air quality service, sir.';
  }
}
