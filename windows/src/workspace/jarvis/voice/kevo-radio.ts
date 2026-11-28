/** Internet radio search via the free Radio Browser API (https://api.radio-browser.info/). No key required. */

import { onlineGet, type LookupFetch } from './kevo-online';

export interface RadioStation {
  name: string;
  url: string;
  homepage: string;
  tags: string;
  country: string;
}

/** Search stations by name or tag. Returns up to 5 playable stations. */
export async function searchRadioStations(query: string, fetchFn?: LookupFetch): Promise<RadioStation[]> {
  const q = query.trim();
  if (!q) return [];
  const url = `https://de1.api.radio-browser.info/json/stations/search?name=${encodeURIComponent(q)}&limit=5&hidebroken=true&order=votes&reverse=true`;
  const res = await onlineGet(url, 'Radio Browser', fetchFn);
  if (!res.ok) throw new Error(`Radio Browser answered ${res.status}.`);
  const data = (await res.json()) as Array<{ name?: string; url_resolved?: string; homepage?: string; tags?: string; country?: string }>;
  return data
    .filter(s => s.url_resolved && s.name)
    .map(s => ({
      name: s.name!,
      url: s.url_resolved!,
      homepage: s.homepage || '',
      tags: s.tags || '',
      country: s.country || '',
    }));
}

/** Best station for a genre or name, or null. */
export async function bestRadioFor(query: string, fetchFn?: LookupFetch): Promise<RadioStation | null> {
  const stations = await searchRadioStations(query, fetchFn);
  return stations[0] || null;
}
