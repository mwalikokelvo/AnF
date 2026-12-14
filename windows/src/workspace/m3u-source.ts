// Custom M3U playlist sources (live TV / radio lists such as iptv-org).
// A playlist URL is a source by itself: no repository manifest is required.
// Only publicly available streams the user pastes are listed; nothing is downloaded.
import { parseM3u, type M3uEntry } from './m3u';
import { hasSafeFetch, safeFetchText } from './safe-fetch';

export interface M3uChannel {
  name: string;
  group?: string;
  logoUrl?: string;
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
export function searchChannels(channels: M3uChannel[], query: string, limit = 100): M3uChannel[] {
  const q = query.trim().toLowerCase();
  const hits = q
    ? channels.filter((c) => c.name.toLowerCase().includes(q) || (c.group || '').toLowerCase().includes(q))
    : channels;
  return hits.slice(0, limit);
}
