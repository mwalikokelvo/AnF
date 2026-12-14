/**
 * YouTube embed lane (Dec 13, 2026, user approved).
 *
 * Outcome: YouTube plays directly inside AnF, no reroute outside the app.
 * Rules kept: visible player (>=200x200, enforced in music-hub.css),
 * ads intact, no background/audio-only playback, no downloading or
 * audio extraction, no API key in code (keyless embed + oEmbed).
 * Search metadata may come from existing providers; playback is always
 * the official youtube-nocookie embed.
 */

import type { StreamTrackMetadata } from './streaming-provider';

export interface YouTubePick {
  videoId: string;
  title: string;
  artist: string;
  addedAt: number;
}

export interface GenreShelf {
  id: string;
  label: string;
  query: string;
  note: string;
}

/** Original curation for the user's ear; shelves are searches, not copied lists. */
export const KENYAN_SHELVES: GenreShelf[] = [
  { id: 'gengetone', label: 'Gengetone', query: 'Gengetone mix clean', note: 'Nairobi street sound, clean edits' },
  { id: 'afrobeats', label: 'Afrobeats & Bongo', query: 'Afrobeats Bongo Flava mix clean', note: 'East and West, party-ready' },
  { id: 'amapiano', label: 'Amapiano', query: 'Amapiano mix clean', note: 'Log drum, slow build' },
  { id: 'mugithi', label: 'Mugithi', query: 'Mugithi live mix', note: 'Kikuyu classics, live energy' },
  { id: 'rhumba', label: 'Rhumba', query: 'Rhumba classics mix', note: 'Old-school guitar lines' },
  { id: 'gospel-ke', label: 'Kenyan Gospel', query: 'Kenyan gospel worship mix', note: 'For prayer and choir days' },
  { id: 'old-school', label: 'Old School Classics', query: 'Kenyan old school classics mix', note: 'The ones everybody knows' },
];

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

export function parseYouTubeLaneId(raw: string): string | null {
  const text = raw.trim();
  if (VIDEO_ID.test(text)) return text;
  try {
    const url = new URL(text.includes('://') ? text : `https://${text}`);
    const host = url.hostname.toLowerCase().replace(/^(www\.|m\.|music\.)/, '');
    if (host === 'youtu.be') {
      const id = url.pathname.split('/').filter(Boolean)[0] ?? '';
      return VIDEO_ID.test(id) ? id : null;
    }
    if (host !== 'youtube.com' && host !== 'youtube-nocookie.com') return null;
    const v = url.searchParams.get('v');
    if (v && VIDEO_ID.test(v)) return v;
    const parts = url.pathname.split('/').filter(Boolean);
    // `embed/videoseries` is a playlist embed (11 letters, so it looks like an id).
    if (['embed', 'shorts', 'live', 'v'].includes(parts[0] ?? '') && parts[1] !== 'videoseries' && VIDEO_ID.test(parts[1] ?? '')) return parts[1];
    return null;
  } catch {
    return null;
  }
}

export function parseYouTubePlaylistId(raw: string): string | null {
  try {
    const url = new URL(raw.trim().includes('://') ? raw.trim() : `https://${raw.trim()}`);
    const host = url.hostname.toLowerCase().replace(/^(www\.|m\.|music\.)/, '');
    if (host !== 'youtube.com' && host !== 'youtube-nocookie.com' && host !== 'youtu.be') return null;
    const list = url.searchParams.get('list');
    return list && /^[A-Za-z0-9_-]{10,}$/.test(list) ? list : null;
  } catch {
    return null;
  }
}

/** Official embed. autoplay only after the user's tap; ads and controls intact. */
export function youTubeEmbedUrl(videoId: string, autoplay = true): string {
  if (!VIDEO_ID.test(videoId)) throw new Error('Invalid YouTube video id');
  const params = new URLSearchParams({
    autoplay: autoplay ? '1' : '0',
    enablejsapi: '1',
    playsinline: '1',
    rel: '0',
    origin: typeof location !== 'undefined' ? location.origin : 'https://www.youtube-nocookie.com',
  });
  return `https://www.youtube-nocookie.com/embed/${videoId}?${params}`;
}

export function youTubePlaylistEmbedUrl(playlistId: string): string {
  if (!/^[A-Za-z0-9_-]{10,}$/.test(playlistId)) throw new Error('Invalid YouTube playlist id');
  const params = new URLSearchParams({ list: playlistId, autoplay: '1', enablejsapi: '1', playsinline: '1', rel: '0', origin: typeof location !== 'undefined' ? location.origin : 'https://www.youtube-nocookie.com' });
  return `https://www.youtube-nocookie.com/embed/videoseries?${params}`;
}

export function isYouTubeEmbedUrl(url: string | undefined | null): boolean {
  return !!url && /^https:\/\/(www\.)?youtube(-nocookie)?\.com\/embed\//.test(url);
}

/** Any YouTube-sourced item must play through the embed, never extraction. */
export function youTubeVideoIdOf(item: { id?: string; source?: string; streamUrl?: string }): string | null {
  if (item.streamUrl) {
    const fromUrl = parseYouTubeLaneId(item.streamUrl);
    if (fromUrl) return fromUrl;
  }
  const id = (item.id ?? '').replace(/^stream:/, '');
  if (id.startsWith('yt:')) return VIDEO_ID.test(id.slice(3)) ? id.slice(3) : null;
  if (item.source === 'youtube' && VIDEO_ID.test(id)) return id;
  return null;
}

export const PICKS_KEY = 'anf_youtube_picks_v1';

export function parsePicks(raw: string | null): YouTubePick[] {
  if (!raw) return [];
  try {
    const data = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return data.filter(
      (p): p is YouTubePick =>
        p && VIDEO_ID.test(p.videoId ?? '') && typeof p.title === 'string' && typeof p.artist === 'string',
    ).slice(0, 200);
  } catch {
    return [];
  }
}

export function addPick(picks: YouTubePick[], pick: YouTubePick): YouTubePick[] {
  return [pick, ...picks.filter((p) => p.videoId !== pick.videoId)].slice(0, 200);
}

export function removePick(picks: YouTubePick[], videoId: string): YouTubePick[] {
  return picks.filter((p) => p.videoId !== videoId);
}

/** Extracted YouTube media hosts must never play or download. */
export function isExtractedYouTubeUrl(url: string | undefined | null): boolean {
  if (!url) return false;
  try { const h = new URL(url).hostname.toLowerCase(); return h === 'googlevideo.com' || h.endsWith('.googlevideo.com'); }
  catch { return false; }
}

/** The embed's origin: IFrame API commands are posted only to it. */
export const YOUTUBE_EMBED_ORIGIN = 'https://www.youtube-nocookie.com';

export type YouTubeCommand = 'playVideo' | 'pauseVideo' | 'setVolume' | 'mute' | 'unMute';

/** Posts one IFrame API command to the embed. False when there is no embed window to send it to. */
export function sendYouTubeCommand(frame: HTMLIFrameElement | null | undefined, func: YouTubeCommand, args: unknown[] = []): boolean {
  const win = frame?.contentWindow;
  if (!win) return false;
  win.postMessage(JSON.stringify({ event: 'command', func, args }), YOUTUBE_EMBED_ORIGIN);
  return true;
}

/** Gives the embed the hub's volume (0 to 1, sent as 0 to 100) and mute state. */
export function syncYouTubeVolume(frame: HTMLIFrameElement | null | undefined, volume: number, muted: boolean): void {
  const level = Math.round(Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 1)) * 100);
  sendYouTubeCommand(frame, 'setVolume', [level]);
  sendYouTubeCommand(frame, muted ? 'mute' : 'unMute');
}

/** Playing, paused or ended from an embed onStateChange or infoDelivery message; null for anything else (buffering, cued, other info). */
export function youTubePlayerStateOf(data: unknown): 'playing' | 'paused' | 'ended' | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as { event?: unknown; info?: unknown };
  const state = d.event === 'onStateChange' ? d.info
    : d.event === 'infoDelivery' && d.info && typeof d.info === 'object' ? (d.info as { playerState?: unknown }).playerState
    : undefined;
  return state === 1 ? 'playing' : state === 2 ? 'paused' : state === 0 ? 'ended' : null;
}

/**
 * Title and channel of a video from YouTube's keyless oEmbed, or null. Never hangs: the request
 * (and its body) is given up after `timeoutMs`, so "Play link" goes on with a plain title.
 */
export async function fetchYouTubeTitle(
  videoId: string,
  options: { timeoutMs?: number; fetchImpl?: typeof fetch } = {},
): Promise<{ title: string; artist: string } | null> {
  if (!VIDEO_ID.test(videoId)) return null;
  const send = options.fetchImpl ?? ((url: string, init?: RequestInit) => fetch(url, init));
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const gaveUp = new Promise<null>((resolve) => {
    timer = setTimeout(() => { controller.abort(); resolve(null); }, options.timeoutMs ?? 5000);
  });
  const lookup = (async () => {
    const url = `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`;
    const res = await send(url, { signal: controller.signal });
    if (!res.ok) return null;
    const data = await res.json() as { title?: unknown; author_name?: unknown };
    const title = typeof data?.title === 'string' ? data.title.trim() : '';
    const artist = typeof data?.author_name === 'string' ? data.author_name.trim() : '';
    return title ? { title, artist: artist || 'YouTube' } : null;
  })().catch(() => null);
  try {
    return await Promise.race([lookup, gaveUp]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Stream-cache record for a YouTube hub track (`stream:yt:<id>` or `stream:ytlist:<list>`), so
 * `refresh()` can rehydrate it from the cache after a reload instead of dropping it from the queue.
 */
export function youTubeTrackMetadata(track: { id: string; title: string; artist: string; album?: string; coverUrl?: string; streamUrl?: string; duration?: number }): StreamTrackMetadata {
  return {
    id: track.id.replace(/^stream:/, ''),
    title: track.title,
    artist: track.artist,
    album: track.album || 'YouTube',
    duration: track.duration,
    coverUrl: track.coverUrl,
    artworkUrl: track.coverUrl,
    streamUrl: track.streamUrl,
    source: 'youtube',
  };
}
