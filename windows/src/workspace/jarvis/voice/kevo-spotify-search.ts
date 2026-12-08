/**
 * Kevo: Spotify web search by voice.
 * "search Spotify for Daft Punk", "find Adele on Spotify".
 * URL-only, by design: Spotify Connect is banned (AGENTS.md §5.3) and the app
 * has no Spotify API key, so this builds a real Spotify search page URL and
 * opens it in the owner's browser. It never claims playback Kevo cannot do —
 * the reply says plainly that it opens the Spotify website. No fetch, no new
 * host (`open.spotify.com` is already in the Tauri CSP `connect-src`).
 */
import { bareRequest } from './kevo-fun';

/** Real Spotify web search URL for a query, e.g. https://open.spotify.com/search/daft%20punk */
export function spotifySearchUrl(query: string): string {
  return `https://open.spotify.com/search/${encodeURIComponent(query.trim())}`;
}

/**
 * "search Spotify for X", "find X on Spotify", "search for X on Spotify",
 * "Spotify search for X". Null for anything else — including "open Spotify"
 * (app launch) and "play X on Spotify" (a play request, not a search).
 * "look up X on Spotify" is deliberately not parsed: the generic web-search
 * branch claims "look up …" first, and a web search for it is a fine answer.
 */
export function parseSpotifySearchRequest(lower: string): string | null {
  const said = bareRequest(lower);
  const patterns = [
    /^search spotify for (.+)$/,
    /^search for (.+) on spotify$/,
    /^(?:find|look for) (.+) on spotify$/,
    /^spotify search (?:for )?(.+)$/,
  ];
  for (const pattern of patterns) {
    const m = pattern.exec(said);
    if (m) {
      const query = m[1].trim();
      if (query && query.toLowerCase() !== 'spotify') return query;
      return null;
    }
  }
  return null;
}

/** Spoken answer after opening the search page. Never claims playback. */
export function formatSpotifySearchReply(query: string): string {
  return `I opened a Spotify search for "${query}" in your browser, sir. AnF can't play Spotify itself, so this opens the Spotify website.`;
}

/** Spoken answer when there is no browser opener (e.g. an AI tool call): the URL itself. */
export function formatSpotifySearchReplyWithUrl(query: string, url: string): string {
  return `Here is a Spotify search for "${query}", sir: ${url} — AnF can't play Spotify itself, so open that link in your browser.`;
}
