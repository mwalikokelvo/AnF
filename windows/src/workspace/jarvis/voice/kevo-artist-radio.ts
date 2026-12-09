/**
 * Kevo: local artist radio by voice.
 * "play radio like this", "start a radio", "artist radio".
 * Builds a ~20-track queue from the Music Hub library seeded on the track
 * now playing: same artist first, then same genre, then same album; the rest
 * of the queue is a deterministic shuffle of the library, and the reply says
 * how many tracks closely match instead of pretending the whole queue did.
 * The seed track itself is never queued. This is a local queue, not internet
 * radio: it plays library tracks through the hub's real queue, so it is not
 * the Phase 3 streaming work.
 * Canonical pick for audit row 8 (the `grok/kevo-weather-news-radio` family,
 * rebuilt on the repo's `node:test` runner). Fixes against the branch version:
 * it defined its own TrackMeta with an `id` the dispatcher never has, so the
 * seed is matched on the repo's shared TrackMeta (title/artist/genre/album);
 * its `Math.random()` shuffle is replaced with the DJ module's seeded shuffle,
 * so the same library gives the same queue; and its title-word overlap score
 * is dropped — short words like "the" matched nearly everything.
 */

import { bareRequest } from './kevo-fun';
import { seededShuffle } from './kevo-dj';
import type { TrackMeta } from './kevo-recommend';

/** How many tracks a radio queue holds. A radio queue is a long listen, not a suggestion list. */
export const ARTIST_RADIO_LIMIT = 20;

export interface ArtistRadioResult {
  /** Tracks to queue, in play order. */
  queue: TrackMeta[];
  /** Tracks in the queue that scored on artist/genre/album; the rest is filler. */
  similarCount: number;
  /** True when at least one track scored; false is the honest all-shuffle fallback. */
  fromMetadata: boolean;
}

/**
 * Builds a radio queue seeded on `seed`. Same artist scores highest, then
 * same genre (substring, so "Afrobeat" matches "Afrobeats"), then same album
 * — an absent album is not a match. Similar tracks come first in score order
 * (ties keep the deterministic shuffle order); the remaining slots are filled
 * from the rest of the library in seeded-shuffle order, so a small library
 * still yields a full queue and the reply can say how much of it matched.
 */
export function buildArtistRadioQueue(
  seed: TrackMeta | null,
  library: TrackMeta[],
  limit = ARTIST_RADIO_LIMIT,
): ArtistRadioResult {
  const empty: ArtistRadioResult = { queue: [], similarCount: 0, fromMetadata: false };
  if (!seed || !seed.title || !library.length) return empty;
  const seedTitle = seed.title.toLowerCase();
  const seedArtist = (seed.artist || '').toLowerCase();
  const seedGenre = (seed.genre || '').toLowerCase();
  const seedAlbum = (seed.album || '').toLowerCase();
  const rest = library.filter((t) => t.title.toLowerCase() !== seedTitle);
  if (!rest.length) return empty;
  const shuffled = seededShuffle(rest, `${seedTitle}|${seedArtist}|${rest.map((t) => t.title).join('|')}`);
  const scored = shuffled.map((t) => {
    let score = 0;
    if (seedArtist && (t.artist || '').toLowerCase() === seedArtist) score += 3;
    if (seedGenre && (t.genre || '').toLowerCase().includes(seedGenre)) score += 2;
    // An absent album is not a match: two tracks with no album metadata must not score here.
    if (seedAlbum && (t.album || '').toLowerCase() === seedAlbum) score += 1;
    return { t, score };
  });
  const similar = scored
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.t);
  const filler = scored.filter((x) => x.score === 0).map((x) => x.t);
  const queue = [...similar, ...filler].slice(0, Math.max(1, limit));
  return { queue, similarCount: Math.min(similar.length, queue.length), fromMetadata: similar.length > 0 };
}

/** "Starting radio based on X by Y, sir: 20 tracks queued." — and an honest note when the picks were filler. */
export function formatArtistRadioReply(seed: TrackMeta, result: ArtistRadioResult): string {
  if (!result.queue.length) {
    return 'Your music library is empty, sir. Add some tracks in the Music Hub first, and I can start a radio queue for you.';
  }
  const seedName = `${seed.title}${seed.artist ? ` by ${seed.artist}` : ''}`;
  const base = `Starting radio based on ${seedName}, sir: ${result.queue.length} track${result.queue.length === 1 ? '' : 's'} queued.`;
  if (!result.fromMetadata) return `${base} Nothing in your library closely matches it, so I shuffled your library instead.`;
  if (result.similarCount < result.queue.length) {
    return `${base} ${result.similarCount} of them closely match; the rest fill out the queue.`;
  }
  return base;
}

/**
 * Local radio only, so "play a jazz radio (station)" and "find a radio
 * station" still reach the internet radio search, and "play something like
 * this" still reaches the recommendations, which name tracks instead of
 * queueing them. A named artist ("radio like Adele") is not a request: the
 * seed is always the track now playing.
 */
export function isArtistRadioRequest(lower: string): boolean {
  const said = bareRequest(lower);
  return /^(?:play (?:a |an )?radio (?:like|based on) (?:this|that)(?: (?:song|track))?|start (?:a |an )?radio(?: (?:like|based on) (?:this|that)(?: (?:song|track))?)?|(?:play |start )?(?:a |an )?artist radio|radio (?:like|based on) (?:this|that)(?: (?:song|track))?|make (?:a )?radio (?:from|based on|like) (?:this|that)(?: (?:song|track))?)$/.test(
    said,
  );
}
