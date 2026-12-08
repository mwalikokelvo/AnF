/**
 * Kevo: listening stats by voice.
 * "what have I been listening to most", "most played artists", "how much
 * music have I listened to", "my listening stats".
 *
 * Pure computation and speech only. The only real source is the Music Hub's
 * listening record (`listening.seconds`, keyed `year|trackId`, seconds
 * actually heard, sampled while a track plays) plus the library's track
 * metadata for names. Nothing is invented: a stat with no real source is
 * left out and, when there is no history at all, Kevo says so instead of
 * making up a favourite. Canonical pick for audit row 24 (the
 * grok/kevo-air-quality-news-music-stats family, rebuilt on the repo's
 * node:test runner).
 */

import { bareRequest } from './kevo-fun';

export interface ListeningTrackMeta {
  id: string;
  title: string;
  artist?: string;
}

export interface MostPlayedTrack {
  id: string;
  title: string;
  artist?: string;
  seconds: number;
}

export interface MostPlayedArtist {
  artist: string;
  seconds: number;
}

export interface ListeningStats {
  hasData: boolean;
  totalSeconds: number;
  totalSecondsThisYear: number;
  distinctTracks: number;
  mostPlayedTracks: MostPlayedTrack[];
  mostPlayedArtists: MostPlayedArtist[];
  year: number;
}

export type ListeningStatsFocus = 'summary' | 'tracks' | 'artists' | 'total';

/** "1 hour 2 minutes", "45 minutes", "30 seconds" — words, for speech. */
export function formatListeningDuration(totalSeconds: number): string {
  const total = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const parts: string[] = [];
  if (hours) parts.push(`${hours} hour${hours === 1 ? '' : 's'}`);
  if (minutes) parts.push(`${minutes} minute${minutes === 1 ? '' : 's'}`);
  if (!hours && !minutes) parts.push(`${seconds} second${seconds === 1 ? '' : 's'}`);
  return parts.join(' ');
}

/**
 * Computes stats from the hub's heard-seconds record (`year|trackId` keys)
 * and the library's track metadata. Unknown ids (tracks since removed)
 * still count toward the totals, but are never named as a most-played
 * track or artist — a name is only spoken when the library has it.
 */
export function computeListeningStats(
  seconds: Record<string, number>,
  tracks: ListeningTrackMeta[],
  now = new Date(),
  limit = 5
): ListeningStats {
  const year = now.getFullYear();
  const byId = new Map<string, number>();
  const byArtist = new Map<string, number>();
  const meta = new Map(tracks.map((t) => [t.id, t]));
  let totalSeconds = 0;
  let totalSecondsThisYear = 0;
  for (const [key, value] of Object.entries(seconds)) {
    if (!Number.isFinite(value) || value <= 0) continue;
    const bar = key.indexOf('|');
    if (bar < 0) continue;
    const entryYear = Number(key.slice(0, bar));
    const id = key.slice(bar + 1);
    if (!id) continue;
    totalSeconds += value;
    if (entryYear === year) totalSecondsThisYear += value;
    byId.set(id, (byId.get(id) ?? 0) + value);
    const artist = meta.get(id)?.artist?.trim();
    if (artist) byArtist.set(artist, (byArtist.get(artist) ?? 0) + value);
  }
  const mostPlayedTracks = [...byId.entries()]
    .map(([id, s]) => ({ id, seconds: s, track: meta.get(id) }))
    .filter((x): x is { id: string; seconds: number; track: ListeningTrackMeta } => !!x.track)
    .sort((a, b) => b.seconds - a.seconds || a.track.title.localeCompare(b.track.title))
    .slice(0, limit)
    .map((x) => ({ id: x.id, title: x.track.title, artist: x.track.artist, seconds: x.seconds }));
  const mostPlayedArtists = [...byArtist.entries()]
    .map(([artist, s]) => ({ artist, seconds: s }))
    .sort((a, b) => b.seconds - a.seconds || a.artist.localeCompare(b.artist))
    .slice(0, limit);
  return {
    hasData: totalSeconds > 0,
    totalSeconds,
    totalSecondsThisYear,
    distinctTracks: byId.size,
    mostPlayedTracks,
    mostPlayedArtists,
    year,
  };
}

/** Spoken answer for listening stats. With no history, says so honestly. */
export function formatListeningStats(stats: ListeningStats, focus: ListeningStatsFocus = 'summary'): string {
  if (!stats.hasData) {
    return `I don't have any listening history yet, sir — play some music first and I'll keep track.`;
  }
  const total = formatListeningDuration(stats.totalSeconds);
  if (focus === 'total') {
    return `You've listened for ${total} in total, ${formatListeningDuration(stats.totalSecondsThisYear)} of it this year, across ${stats.distinctTracks} track${stats.distinctTracks === 1 ? '' : 's'}, sir.`;
  }
  if (focus === 'tracks') {
    if (!stats.mostPlayedTracks.length) {
      return `You've listened for ${total} in total, sir, but I don't have titles for the tracks in your history.`;
    }
    const top = stats.mostPlayedTracks.slice(0, 3);
    const list = top.map((t, i) => `${i + 1}. ${t.title}${t.artist ? ` by ${t.artist}` : ''} — ${formatListeningDuration(t.seconds)}`).join('; ');
    return `Your most-played tracks are: ${list}, sir.`;
  }
  if (focus === 'artists') {
    if (!stats.mostPlayedArtists.length) {
      return `You've listened for ${total} in total, sir, but I don't have artists for the tracks in your history.`;
    }
    const top = stats.mostPlayedArtists.slice(0, 3);
    const list = top.map((a, i) => `${i + 1}. ${a.artist} — ${formatListeningDuration(a.seconds)}`).join('; ');
    return `Your most-played artists are: ${list}, sir.`;
  }
  const topTrack = stats.mostPlayedTracks[0];
  const topArtist = stats.mostPlayedArtists[0];
  const parts = [`You've listened for ${total} in total, ${formatListeningDuration(stats.totalSecondsThisYear)} of it this year`];
  if (topTrack) parts.push(`your most-played track is ${topTrack.title}${topTrack.artist ? ` by ${topTrack.artist}` : ''} — ${formatListeningDuration(topTrack.seconds)}`);
  if (topArtist) parts.push(`your most-played artist is ${topArtist.artist} — ${formatListeningDuration(topArtist.seconds)}`);
  return parts.join(', ') + ', sir.';
}

/** Parses a listening-stats request, or null when the words ask something else. */
export function parseListeningStatsRequest(lower: string): ListeningStatsFocus | null {
  const said = bareRequest(lower);
  if (!said) return null;

  if (/^(?:what(?:'s| is)|who)(?: are)? (?:my )?(?:most.?played|top|favourite|favorite) artists?$/.test(said)
    || /^(?:who|whom) do i listen to (?:the )?most$/.test(said)
    || /^(?:my )?(?:most.?played|top|favourite|favorite) artists?$/.test(said)) return 'artists';

  if (/^(?:what(?:'s| is)|what are) (?:my )?(?:most.?played|top) (?:songs?|tracks?|music)$/.test(said)
    || /^(?:my )?(?:most.?played|top) (?:songs?|tracks?)$/.test(said)
    || /^what (?:have i been listening to|do i listen to)(?: the)? most$/.test(said)
    || /^what (?:songs?|tracks?) (?:have i|do i) listen to (?:the )?most$/.test(said)) return 'tracks';

  if (/^how much (?:music )?(?:have i|did i) listen(?:ed)? to$/.test(said)
    || /^how long (?:have i|did i) listen(?:ed)?(?: to music)?$/.test(said)
    || /^total listening time$/.test(said)
    || /^how much have i listened$/.test(said)) return 'total';

  if (/^(?:what have i been listening to|my listening (?:stats|history)|listening stats|show me my listening stats|what(?:'s| is) my listening history)$/.test(said)) return 'summary';

  return null;
}
