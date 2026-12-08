/**
 * Kevo: lyrics by voice.
 * "what are the lyrics", "show me the lyrics", "what are the lyrics to X by Y".
 * The lookup itself is the Music Hub's LRCLIB fetch (`lyrics-provider.ts`, already
 * CSP-allowed and behind the online-lookups switch); this module only parses the
 * request and shapes the spoken answer. Lyrics are never invented: when LRCLIB
 * has nothing for the track, Kevo says so honestly. Only the opening lines are
 * read aloud; the full text stays in the Music Hub.
 */
import { parseSyncedLyrics } from '../../lyrics-provider';
import { bareRequest } from './kevo-fun';

export type LyricsRequest = { kind: 'current' } | { kind: 'song'; title: string; artist?: string };

/** How many lyric lines Kevo reads aloud. A voice answer is the opening, not the whole song. */
export const MAX_SPOKEN_LYRIC_LINES = 8;

/** "what are the lyrics", "show me the lyrics", "lyrics to Bohemian Rhapsody by Queen", "sing along". */
export function parseLyricsRequest(lower: string): LyricsRequest | null {
  const said = bareRequest(lower);
  if (/^(?:sing along(?: with (?:this|the|that) (?:song|track))?|sing along to (?:this|the|that) (?:song|track))$/.test(said)) {
    return { kind: 'current' };
  }
  const named =
    /^(?:what are the lyrics (?:to|for)|show(?: me)? the lyrics (?:to|for)|lyrics (?:to|for)|get the lyrics (?:to|for)|read(?: me)? the lyrics (?:to|for)|what are the words (?:to|for))\s+(.+?)(?:\s+by\s+(.+?))?$/.exec(
      said,
    );
  if (named) {
    const title = named[1].trim();
    if (/^(?:this|that|the) (?:song|track)$/.test(title)) return { kind: 'current' };
    if (!title) return null;
    const artist = named[2]?.trim();
    return artist ? { kind: 'song', title, artist } : { kind: 'song', title };
  }
  if (
    /^(?:(?:what are|what're|show(?: me)?|give me|read(?: me)?|get(?: me)?) (?:the )?lyrics(?: for (?:this|the|that) (?:song|track))?|lyrics(?: for (?:this|the|that) (?:song|track))?|the lyrics(?: for (?:this|the|that) (?:song|track))?|what are the words to (?:this|the|that) (?:song|track))$/.test(
      said,
    )
  ) {
    return { kind: 'current' };
  }
  return null;
}

/** "Bohemian Rhapsody by Queen", or the bare title when no artist is known. */
export function trackLabel(track: { title: string; artist?: string }): string {
  const title = track.title.trim();
  return track.artist?.trim() ? `${title} by ${track.artist.trim()}` : title;
}

/** First non-empty lyric lines, timestamps and bracket-only stage directions stripped. */
export function firstLyricLines(lyricsText: string, maxLines = MAX_SPOKEN_LYRIC_LINES): string[] {
  if (!lyricsText || !lyricsText.trim()) return [];
  const parsed = parseSyncedLyrics(lyricsText);
  return parsed.lines
    .map((line) => line.text.trim())
    .filter((text) => text && !/^\[.*\]$/.test(text))
    .slice(0, Math.max(0, maxLines));
}

/**
 * Spoken lyrics answer. `lyrics` null/empty means LRCLIB had nothing for the
 * track — Kevo says so instead of inventing lines.
 */
export function formatLyricsReply(track: { title: string; artist?: string }, lyrics: string | null | undefined): string {
  const label = trackLabel(track);
  const lines = lyrics ? firstLyricLines(lyrics) : [];
  if (!lines.length) return `I couldn't find lyrics for ${label}, sir.`;
  return `Here are the first lines of ${label}, sir. ${lines.join(' ')} The full lyrics are in the Music Hub.`;
}
