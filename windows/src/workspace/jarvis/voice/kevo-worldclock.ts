/**
 * Kevo World Clock / Timezone Conversion
 * Pure offline calculation using Intl for major cities. Inspired by Siri/Alexa time queries.
 * No network. Failure: unknown city returns suggestion.
 */
export const CITY_ZONES: Record<string, string> = {
  london: 'Europe/London',
  paris: 'Europe/Paris',
  tokyo: 'Asia/Tokyo',
  newyork: 'America/New_York',
  nairobi: 'Africa/Nairobi',
  sydney: 'Australia/Sydney',
  lagos: 'Africa/Lagos',
};

export function getTimeInCity(city: string, now = new Date()): string {
  const key = city.toLowerCase().replace(/\s+/g, '');
  const zone = CITY_ZONES[key];
  if (!zone) return `I do not have the timezone for ${city}, sir. Try London, Tokyo, New York, Nairobi or Sydney.`;
  try {
    const time = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: 'numeric', minute: '2-digit', hour12: true }).format(now);
    return `It is ${time} in ${city.charAt(0).toUpperCase() + city.slice(1)}, sir.`;
  } catch {
    return 'Could not calculate the time, sir.';
  }
}
