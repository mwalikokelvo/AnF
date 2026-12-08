/**
 * Kevo: internet radio search by voice.
 * "find a jazz radio station", "play a news radio station", "search radio for jazz".
 * Searches Radio Browser (api.radio-browser.info, free, documented, no key) by
 * tag, then by name, across its mirrors, reusing the hub's `parseRadioStations`
 * shaper and the shared `onlineGet` (8 s timeout). Returns up to 3 real stations
 * with name, country and bitrate.
 *
 * Scope is search only, on purpose: live radio is broken in the desktop app on
 * three grounds (Radio Browser hosts missing from `connect-src`, station hosts
 * missing from `media-src`, Rust `safe_fetch_audio` downloads the whole infinite
 * stream first) — the Phase 3 streaming fix is still owed. So the reply names the
 * station and says plainly that it cannot play yet, instead of claiming playback.
 * The `connect-src` entries for the Radio Browser mirrors are added here so the
 * search itself works in the desktop webview. Canonical pick for audit row 9
 * (the `grok/kevo-radio-weather-briefing-2026` family, rebuilt on the repo's
 * `node:test` runner).
 */
import { onlineGet, type LookupFetch } from './kevo-online';
import { parseRadioStations, RADIO_BROWSER_MIRRORS, type RadioStation } from '../../radio';
import { bareRequest } from './kevo-fun';

export interface RadioSearchRequest {
  /** Tag, genre or station name; empty means "any station" (top stations). */
  query: string;
}

/**
 * "find a jazz radio station", "find radio stations playing jazz",
 * "play a news radio station", "play jazz radio", "search radio for jazz",
 * "radio stations for classical", "find a radio station". Null for anything else.
 */
export function parseRadioSearchRequest(lower: string): RadioSearchRequest | null {
  const said = bareRequest(lower);
  if (!said) return null;
  const named = /^(?:find|search|look for)(?: a| an| some)? (?:(.+?) )?radio stations?(?: (?:playing|for|about|called|named) (.+))?$/.exec(said);
  if (named) return { query: (named[2] || named[1] || '').trim() };
  const patterns: RegExp[] = [
    /^(?:play|put on)(?: a| an)? (?:(.+?) )?radio stations?$/,
    /^(?:play|put on)(?: a| an)? (.+?) radio$/,
    /^(?:find|search)(?: a| an)? radio (?:for|about|playing) (.+)$/,
    /^radio (?:stations? )?(?:for|about|playing) (.+)$/,
  ];
  for (const pattern of patterns) {
    const m = pattern.exec(said);
    if (m) {
      const query = (m[1] || '').trim();
      return { query };
    }
  }
  return null;
}

/**
 * Searches Radio Browser for stations, up to `limit` (default 3, capped at 5).
 * A one-word query tries the tag endpoint first, then the name endpoint; a longer
 * query goes straight to name search. Mirrors are tried in order; a mirror that
 * does not answer or errors is skipped. Throws when no mirror answers at all;
 * returns [] when the service answers with no matches, so the caller can say so.
 */
export async function searchRadioStationsVoice(query: string, fetchFn?: LookupFetch, limit = 3): Promise<RadioStation[]> {
  const q = query.trim();
  const capped = Math.max(1, Math.min(limit, 5));
  let lastError: Error | null = null;
  for (const mirror of RADIO_BROWSER_MIRRORS) {
    const endpoints: string[] = [];
    if (q) {
      if (/^\S+$/.test(q)) {
        endpoints.push(`/json/stations/bytag/${encodeURIComponent(q.toLowerCase())}?limit=${capped}&hidebroken=true&order=clickcount&reverse=true`);
      }
      endpoints.push(`/json/stations/search?name=${encodeURIComponent(q)}&limit=${capped}&hidebroken=true&order=clickcount&reverse=true`);
    } else {
      endpoints.push(`/json/stations/topclick?limit=${capped}&hidebroken=true`);
    }
    for (const endpoint of endpoints) {
      try {
        const res = await onlineGet(`${mirror}${endpoint}`, 'Radio Browser', fetchFn);
        if (!res.ok) {
          lastError = new Error(`Radio Browser did not answer (HTTP ${res.status}).`);
          continue;
        }
        const stations = parseRadioStations(await res.json());
        if (stations.length) return stations.slice(0, capped);
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
      }
    }
  }
  if (lastError) throw lastError;
  return [];
}

/** Spoken answer: up to 3 stations with name, country and bitrate — and the honest note that live radio cannot play yet. */
export function formatRadioSearchReply(query: string, stations: RadioStation[]): string {
  if (!stations.length) {
    return query ? `I couldn't find any radio stations for ${query}, sir.` : `I couldn't find any radio stations right now, sir.`;
  }
  const top = stations.slice(0, 3);
  const list = top
    .map((s, i) => `${i + 1}. ${s.name}${s.country ? ` (${s.country})` : ''}${s.bitrate ? `, ${s.bitrate}kbps` : ''}`)
    .join('. ');
  const count = stations.length === 1 ? '1 radio station' : `${stations.length} radio stations`;
  const what = query ? ` for ${query}` : '';
  return `I found ${count}${what}, sir. ${list}. Live radio still needs the Phase 3 streaming fix before it can play in the desktop app, sir, so this is the search only.`;
}
