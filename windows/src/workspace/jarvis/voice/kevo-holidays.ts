/**
 * Kevo public holidays via Nager.Date (https://date.nager.at). Free, no key.
 * Example: "holidays in Kenya" or "next holiday".
 */

import type { LookupFetch } from './kevo-online';
import { onlineGet } from './kevo-online';

export interface Holiday {
  date: string;
  name: string;
  localName?: string;
}

export async function getHolidays(country = 'US', year?: number, fetchFn?: LookupFetch): Promise<Holiday[] | null> {
  const y = year || new Date().getFullYear();
  const code = country.toUpperCase().slice(0, 2);
  const res = await onlineGet(`https://date.nager.at/api/v3/PublicHolidays/${y}/${code}`, 'holiday service', fetchFn);
  if (res.status === 404) return [];
  if (!res.ok) return null;
  const data = (await res.json()) as { date: string; name: string; localName?: string }[];
  return Array.isArray(data) ? data.map(h => ({ date: h.date, name: h.name, localName: h.localName })) : null;
}

export function nextHoliday(holidays: Holiday[]): Holiday | null {
  const today = new Date().toISOString().slice(0, 10);
  return holidays.find(h => h.date >= today) || null;
}

export function formatHoliday(h: Holiday): string {
  return `${h.localName || h.name} on ${h.date}.`;
}
