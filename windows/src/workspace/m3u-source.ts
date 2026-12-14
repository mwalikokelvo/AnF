// Custom M3U playlist sources (live TV / radio lists such as iptv-org).
// A playlist URL is a source by itself: no repository manifest is required.
// Only publicly available streams the user pastes are listed; nothing is downloaded.
import { parseM3u, type M3uEntry } from './m3u';
import { hasSafeFetch, safeFetchText } from './safe-fetch';

export interface M3uChannel {
  name: string;
  group?: string;
  logoUrl?: string;
  tvgId?: string;
  streamUrl: string;
}

export interface M3uSource {
  url: string;
  name: string;
  channels: M3uChannel[];
}

const MAX_BYTES = 8_000_000;
const MAX_CHANNELS = 20_000;

/** Pasted URLs often pick up spaces ("index .m3u", ".com /path"). A URL never contains a raw space. */
export function normalizeSourceInput(raw: string): string {
  return (raw || '').replace(/\s+/g, '');
}

/** True for https playlist URLs: github.io, raw.githubusercontent.com, or any host ending .m3u/.m3u8. */
export function isM3uSourceUrl(raw: string): boolean {
  const input = normalizeSourceInput(raw);
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.username || url.password) return false;
  return /\.m3u8?$/i.test(url.pathname);
}

export function channelsFromM3u(text: string): M3uChannel[] {
  return parseM3u(text)
    .filter((e: M3uEntry) => e.isStream && e.uri.startsWith('https://'))
    .slice(0, MAX_CHANNELS)
    .map((e) => ({
      name: e.artist ? `${e.artist} - ${e.title}` : e.title,
      group: e.group,
      logoUrl: e.logoUrl?.startsWith('https://') ? e.logoUrl : undefined,
      tvgId: e.tvgId,
      streamUrl: e.uri,
    }));
}

type FetchFn = (url: string) => Promise<Response>;

/** Fetch and verify a playlist source. Errors are plain language, never raw host messages.
 * Desktop goes through Rust safe_fetch (https, public hosts, capped); elsewhere plain fetch with timeout. */
export async function fetchM3uSource(raw: string, fetchFn?: FetchFn): Promise<M3uSource> {
  const url = normalizeSourceInput(raw);
  if (!isM3uSourceUrl(url)) {
    throw new Error('Paste an https playlist link ending in .m3u or .m3u8, for example https://iptv-org.github.io/iptv/index.m3u');
  }
  let text: string;
  try {
    if (!fetchFn && hasSafeFetch()) {
      text = (await safeFetchText(url, 'playlist')).body;
    } else {
      const response = await (fetchFn || ((u: string) => fetch(u, { signal: AbortSignal.timeout(30_000) })))(url);
      if (!response.ok) {
        throw new Error(response.status === 404
          ? 'That playlist link was not found. Check it for typos and try again.'
          : 'That playlist could not be loaded. Try again in a moment.');
      }
      if (Number(response.headers.get('content-length') || 0) > MAX_BYTES) {
        throw new Error('That playlist is too large to add here.');
      }
      text = await response.text();
    }
  } catch (e) {
    if (e instanceof Error && /not found|too large|could not be loaded/.test(e.message)) throw e;
    throw new Error('Could not reach that playlist. Check the link and your connection, then try again.');
  }
  if (text.length > MAX_BYTES) throw new Error('That playlist is too large to add here.');
  const channels = channelsFromM3u(text);
  if (!channels.length) throw new Error('No channels found in that playlist.');
  const host = new URL(url).hostname;
  return { url, name: host, channels };
}

export function isHlsStream(url:string):boolean{try{return new URL(url).pathname.toLowerCase().endsWith('.m3u8');}catch{return false;}}
export function searchChannels(channels: M3uChannel[], query: string, limit = 100, preset: M3uPresetId = 'all'): M3uChannel[] {
  const q = query.trim().toLowerCase();
  const inPreset = channels.filter((c) => channelMatchesPreset(c, preset));
  const hits = q
    ? inPreset.filter((c) => c.name.toLowerCase().includes(q) || (c.group || '').toLowerCase().includes(q))
    : inPreset;
  return hits.slice(0, limit);
}

// Preset filters. The playlist itself carries no language tag: iptv-org puts the
// country in tvg-id ("CitizenTV.ke@SD") and categories in group-title
// ("Movies", "Religious", "Sports"). Language presets therefore match by
// country where that language is primary/official, plus the language named in
// the channel name. Each preset states its basis so the match is never oversold.
export type M3uPresetId = 'mine' | 'english' | 'spanish' | 'kenya' | 'football' | 'movies' | 'catholic' | 'all';

export interface M3uPreset { id: M3uPresetId; label: string; basis: string }

export const M3U_PRESETS: M3uPreset[] = [
  { id: 'mine', label: 'My channels', basis: 'English, Spanish, Kenya, Football, Movies & Series and Catholic combined.' },
  { id: 'english', label: 'English', basis: 'By country where English is primary/official (playlist has no language tag), or “English” in the name.' },
  { id: 'spanish', label: 'Spanish', basis: 'By Spanish-speaking country (playlist has no language tag), or Español/Spanish/Latino in the name.' },
  { id: 'kenya', label: 'Kenya', basis: 'Kenyan channels by country code in the playlist id, or Kenya in the name.' },
  { id: 'football', label: 'Football', basis: 'Football/soccer/fútbol, league and major football-broadcaster names (beIN, SuperSport, Sky Sports, DAZN and similar) in Sports. Pure other-sport channels are excluded.' },
  { id: 'movies', label: 'Movies & Series', basis: 'Playlist categories Movies and Series (films, TV shows and series).' },
  { id: 'catholic', label: 'Catholic', basis: 'Religious-category channels with Catholic names (Catholic, EWTN, Vatican, Maria, shrine, cathedral and similar).' },
  { id: 'all', label: 'All', basis: 'Every channel in the playlist.' },
];

const ENGLISH_COUNTRIES = new Set('us gb ie ca au nz ke ng gh za ug tz zm zw bw na jm tt bb bs bz gy mt sg ph fj pg sb vu ws to mu sc lr sl gm'.split(' '));
const SPANISH_COUNTRIES = new Set('es mx ar co pe ve cl ec gt cu bo do hn py sv ni cr pa uy pr gq'.split(' '));

export function channelCountry(channel: M3uChannel): string {
  const m = /\.([a-z]{2})(?:@|$)/i.exec(channel.tvgId || '');
  return m ? m[1].toLowerCase() : '';
}

function plain(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function channelMatchesPreset(channel: M3uChannel, preset: M3uPresetId): boolean {
  if (preset === 'all') return true;
  if (preset === 'mine') return M3U_PRESETS.slice(1, 7).some((p) => channelMatchesPreset(channel, p.id));
  const country = channelCountry(channel);
  const name = plain(channel.name);
  const groups = plain(channel.group || '').split(';').map((g) => g.trim());
  switch (preset) {
    case 'english': return ENGLISH_COUNTRIES.has(country) || /\benglish\b/.test(name);
    case 'spanish': return SPANISH_COUNTRIES.has(country) || /\b(espanol|spanish|latino|latina)\b/.test(name);
    case 'kenya': return country === 'ke' || /\bkenya\b/.test(name);
    case 'football':
      return /football|soccer|futbol|futsal|premier league|la liga|laliga|champions league|bundesliga|serie a|ligue 1|fifa|uefa|world cup|copa (del rey|america|libertadores)|\bgol\b|bein|supersport|sky sports|tnt sports|dazn|premier sports|arena sport|nova sport|digi sport|canal\+ sport|movistar.*(futbol|deportes)/.test(name) && !/golf|tennis|cricket|rugby|mma|boxing|billiard|cornhole|ninja|combat|darts|motorsport|racing|\bf1\b|\bnfl\b|strongman/.test(name);
    case 'movies':
      return groups.includes('movies') || groups.includes('series') || /\b(movie|movies|cinema|film|series)\b/.test(name);
    case 'catholic':
      return country === 'va' || /catholic|ewtn|vatican|vaticano|capuchin|clergy|medjugorje|maria|shrine|basilica|cathedral|our lady|fatima|lourdes|guadalupe|divine mercy|sacred heart|holy (spirit|family|trinity|see)|st\.? (mary|joseph|peter|paul|francis|anthony|patrick)|saint (mary|joseph|peter|paul|francis)/.test(name)
        && (groups.includes('religious') || /catholic|ewtn|vatican/.test(name));
  }
}

export function presetCounts(channels: M3uChannel[]): Record<M3uPresetId, number> {
  const counts = {} as Record<M3uPresetId, number>;
  for (const preset of M3U_PRESETS) counts[preset.id] = 0;
  for (const channel of channels) {
    for (const preset of M3U_PRESETS) if (channelMatchesPreset(channel, preset.id)) counts[preset.id]++;
  }
  return counts;
}
