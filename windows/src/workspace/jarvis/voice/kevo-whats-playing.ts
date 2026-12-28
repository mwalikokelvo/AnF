/**
 * Kevo: What's playing, and questions about the track that is playing.
 * Reports the current track from the Music Hub if available: title, artist,
 * album, and — when the hub can read them — position, duration, playback
 * state, genre and volume. A field the hub cannot read (the position of a
 * YouTube embed, a missing genre tag) is said plainly, never invented.
 *
 * Titles are cleaned for speech first: file extensions, track numbers,
 * underscores and bracketed release noise ("(Official Video)", "[Lyrics]",
 * "- Topic") are not read aloud. Meaningful suffixes — (Live), (Acoustic),
 * (Remix), (feat. …) — stay, because they name a different recording.
 */

import { bareRequest } from './kevo-fun';

export interface CurrentTrack {
  title: string;
  artist?: string;
  album?: string;
  genre?: string;
  /** Seconds into the track, when the hub can read it. Absent for embeds. */
  positionSec?: number;
  /** Track length in seconds, when known. */
  durationSec?: number;
  /** Hub playback state: 'playing' | 'paused' | 'buffering' | … */
  state?: string;
  /** True when the track is in the hub's Liked (favorites) list. */
  liked?: boolean;
}

const NOISE = /^(?:official\s+)?(?:music\s+)?(?:video|audio|lyric\s+video|visualizer|visualiser)$|^lyrics?(?:\s+video)?$|^audio$|^(?:hd|4k|8k|uhd)$|^explicit$|^(?:clean|explicit)\s+version$|^(?:\d{4}\s+)?remaster(?:ed)?(?:\s+\d{4})?$|^radio\s+edit$|^topic$/i;

/** A track title as it should be spoken: release noise off, the name itself untouched. */
export function cleanSpokenTitle(raw: string, artist?: string): string {
  const original = (raw ?? '').trim();
  if (!original) return '';
  let title = original
    .replace(/\.(?:mp3|m4a|flac|wav|ogg|opus|aac|wma)$/i, '')
    .replace(/_/g, ' ')
    .replace(/^\d{1,3}\s*[-.)]\s+/, '');
  // Bracketed noise only: "(Live)" and "(feat. X)" name the recording, so they stay.
  title = title.replace(/[[(]([^\])]*)[\])]/g, (whole, inner: string) => (NOISE.test(inner.trim()) ? ' ' : whole));
  // Trailing dash noise: "Song - Official Video", "Artist - Topic".
  title = title.replace(/\s+[-–—]\s+([^-–—]+)$/, (whole, tail: string) => (NOISE.test(tail.trim()) ? '' : whole));
  // "Adele - Hello" with the artist already known: the prefix is not the title.
  const who = (artist ?? '').trim();
  if (who && title.toLowerCase().startsWith(`${who.toLowerCase()} - `)) title = title.slice(who.length + 3);
  title = title.replace(/\s+/g, ' ').replace(/[\s\-–—|]+$/, '').trim();
  return title || original;
}

/** An artist or album name as it should be spoken ("Adele - Topic" is Adele). */
export function cleanSpokenName(raw: string | undefined): string {
  return cleanSpokenTitle(raw ?? '');
}

export function formatWhatsPlaying(track: CurrentTrack | null | undefined): string {
  if (!track || !track.title || !track.title.trim()) {
    return 'Nothing is playing right now, sir.';
  }
  const title = cleanSpokenTitle(track.title, track.artist);
  const artist = cleanSpokenName(track.artist);
  const album = cleanSpokenName(track.album);
  const lead = track.state === 'paused' ? 'Paused on' : track.state === 'buffering' ? 'Loading' : track.state && track.state !== 'playing' ? 'Loaded' : 'Now playing';
  let reply = `${lead} ${title}`;
  if (artist) reply += ` by ${artist}`;
  if (album) reply += ` from ${album}`;
  return reply + ', sir.';
}

/** "what's playing", "what song is this", "what is playing right now", "what track is playing", "current song" */
export function isWhatsPlayingRequest(lower: string): boolean {
  const said = bareRequest(lower).replace(/^(?:(?:can|could|would) you )?(?:tell me |show me )?/, '');
  return /^(?:what(?:'s| is) (?:currently |now )?(?:playing|on)(?: right now)?|what song is (?:this|that|playing)(?: right now)?|what track is (?:this|that|playing)(?: right now)?|what(?:'s| is) (?:this|the|that) song|what(?:'s| is) (?:this|the|that) track|what are we listening to|current (?:song|track)|who is (?:this|singing))$/.test(
    said
  );
}

export type PlaybackQueryKind = 'position' | 'remaining' | 'duration' | 'state' | 'genre' | 'volume' | 'album';

const SONG = '(?:this|the|that) (?:song|track)';

/**
 * A question about the track now playing, or null. Whole request only, so
 * "how long is the meeting" and "set a timer for this song" are not claimed.
 */
export function parsePlaybackQuery(lower: string): PlaybackQueryKind | null {
  const said = bareRequest(lower.toLowerCase().replace(/[‘’]/g, "'"))
    .replace(/^(?:(?:can|could|would) you )?(?:tell me |show me )?/, '');
  if (new RegExp(`^(?:how far (?:into|through) ${SONG}(?: are we| am i)?|where (?:are we|am i) in ${SONG}|what(?:'s| is) (?:the )?(?:position|timestamp)(?: in ${SONG})?|how much of ${SONG} have (?:i|we) heard)$`).test(said)) return 'position';
  if (new RegExp(`^(?:how much (?:time )?(?:is )?(?:left|remaining)(?: in| on| of)? ${SONG}|how long (?:is )?(?:left|remaining)(?: in| on)? ${SONG}|how long until ${SONG} (?:ends|finishes|is over))$`).test(said)) return 'remaining';
  if (new RegExp(`^(?:how long is ${SONG}|what(?:'s| is) the (?:length|duration) of ${SONG})$`).test(said)) return 'duration';
  if (/^(?:is (?:the )?(?:music|song|track|playback|it) (?:playing|paused)|is it (?:playing|paused)|are we paused|is (?:the )?music on)$/.test(said)) return 'state';
  if (new RegExp(`^(?:what genre is ${SONG}|what(?:'s| is) the genre(?: of ${SONG})?|what kind of music is this)$`).test(said)) return 'genre';
  if (/^(?:what(?:'s| is) the (?:music )?volume|how loud is (?:it|the music)|what volume (?:is it|are we) at)$/.test(said)) return 'volume';
  if (new RegExp(`^(?:what album is (?:${SONG}|this|that)(?: from| on)?|which album is (?:${SONG}|this|that)(?: from| on)?|what(?:'s| is) the album)$`).test(said)) return 'album';
  return null;
}

/** Seconds as speech: "45 seconds", "2 minutes and 5 seconds", "1 hour and 3 minutes". */
export function formatSpokenSeconds(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const part = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;
  const parts: string[] = [];
  if (h) parts.push(part(h, 'hour'));
  if (m) parts.push(part(m, 'minute'));
  if (s && !h) parts.push(part(s, 'second'));
  return parts.length ? parts.join(' and ') : '0 seconds';
}

const known = (n: number | undefined): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;

/**
 * The spoken answer to a playback question, from the hub's real track fields.
 * `volume`/`muted` come from the hub's volume getters; absent means the hub
 * is not there, and the reply says so instead of guessing a level.
 */
export function formatPlaybackQuery(
  kind: PlaybackQueryKind,
  track: CurrentTrack | null | undefined,
  volume?: number,
  muted?: boolean,
): string {
  if (kind === 'volume') {
    if (!known(volume)) return 'The music volume needs the Music Hub, which is not available right now, sir.';
    const level = Math.min(100, Math.round(volume));
    return muted ? `The music is muted, sir. The level is ${level} percent.` : `The music volume is ${level} percent, sir.`;
  }
  if (!track || !track.title?.trim()) return 'Nothing is playing right now, sir.';
  const title = cleanSpokenTitle(track.title, track.artist);
  switch (kind) {
    case 'position': {
      if (!known(track.positionSec)) return `I can't read the position of "${title}" from this source, sir.`;
      const left = known(track.durationSec) && track.durationSec > track.positionSec
        ? ` ${formatSpokenSeconds(track.durationSec - track.positionSec)} left.` : '';
      return `You're ${formatSpokenSeconds(track.positionSec)} into "${title}", sir.${left}`;
    }
    case 'remaining': {
      if (!known(track.positionSec) || !known(track.durationSec)) return `I can't read how much is left of "${title}" from this source, sir.`;
      const left = Math.max(0, track.durationSec - track.positionSec);
      return left === 0 ? `"${title}" is at the end, sir.` : `${formatSpokenSeconds(left)} left of "${title}", sir.`;
    }
    case 'duration':
      return known(track.durationSec) && track.durationSec > 0
        ? `"${title}" is ${formatSpokenSeconds(track.durationSec)} long, sir.`
        : `I don't have the length of "${title}", sir.`;
    case 'state':
      if (track.state === 'paused') return `The music is paused on "${title}", sir.`;
      if (track.state === 'buffering') return `"${title}" is still loading, sir.`;
      if (track.state === 'playing') return `Yes, sir: "${title}" is playing.`;
      if (!track.state) return `"${title}" is loaded, sir. I can't read whether it is playing.`;
      return `"${title}" is loaded, sir. Its state is ${track.state}.`;
    case 'genre': {
      const genre = (track.genre ?? '').trim();
      return genre ? `"${title}" is tagged ${genre}, sir.` : `"${title}" has no genre tag, sir.`;
    }
    case 'album': {
      const album = cleanSpokenName(track.album);
      return album ? `"${title}" is from ${album}, sir.` : `I don't have an album for "${title}", sir.`;
    }
    default:
      return formatWhatsPlaying(track);
  }
}
