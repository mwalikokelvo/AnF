/**
 * Voice "what time is it in London" or "time in Tokyo".
 * Local only, using a small offset map for common cities. No network.
 */

const CITY_OFFSETS: Record<string, number> = {
  london: 0,
  paris: 1,
  berlin: 1,
  tokyo: 9,
  newyork: -5,
  "new york": -5,
  losangeles: -8,
  "los angeles": -8,
  sydney: 11,
  dubai: 4,
  mumbai: 5.5,
  beijing: 8,
};

export function parseTimeInCityRequest(lower: string): string | null {
  const said = lower.replace(/[.!?]+$/, '').trim().replace(/^kevo[\s,]+/, '');
  const m = said.match(/^(?:what time is it in|time in|what's the time in)\s+(.+)$/);
  if (!m) return null;
  return m[1].trim().toLowerCase();
}

export function spokenTimeInCity(city: string, now = new Date()): string {
  const key = city.replace(/\s+/g, ' ').trim();
  const offset = CITY_OFFSETS[key];
  if (offset === undefined) return `I do not know the time in that city.`;
  const utc = now.getTime() + now.getTimezoneOffset() * 60000;
  const local = new Date(utc + offset * 3600000);
  const h = local.getHours();
  const m = local.getMinutes().toString().padStart(2, '0');
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `It is ${h12}:${m} ${ampm} in ${city}.`;
}
