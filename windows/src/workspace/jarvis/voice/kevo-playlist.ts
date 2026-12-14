/**
 * Kevo: voice playlist builder.
 * "create a playlist called Chill", "make a playlist of Adele", "add Hello to
 * playlist Chill", "play playlist Chill", "list my playlists".
 *
 * Pure parsing and matching only: the Music Hub owns storage (IndexedDB
 * `playlists` via `library.savePlaylist`) and rehydrates streamed ids from
 * the stream cache on refresh, so a playlist built by voice comes back with
 * its tracks instead of "Empty playlist". Canonical pick for audit row 4:
 * the grok/kevo-clipboard-playlist-status family built voice creation on the
 * local library; this rebuilds it on the repo's node:test runner, wired into
 * the dispatcher and KEVO_ACTIONS, with stream resolution through the hub's
 * existing resolveStreamingTrack path.
 */

import { bareRequest } from './kevo-fun';

export interface PlaylistTrackMeta {
  id: string;
  title: string;
  artist?: string;
  album?: string;
  genre?: string;
}

export interface PlaylistSummary {
  id: string;
  name: string;
  count: number;
}

export type PlaylistVoiceReason =
  | 'exists'
  | 'no-matches'
  | 'invalid'
  | 'not-found'
  | 'preview-only'
  | 'already-there'
  | 'empty';

export interface PlaylistVoiceResult {
  ok: boolean;
  name: string;
  count?: number;
  track?: string;
  reason?: PlaylistVoiceReason;
}

export type PlaylistRequest =
  | { kind: 'create'; name: string; query?: string }
  | { kind: 'add'; trackQuery: string; playlistName: string }
  | { kind: 'play'; name: string }
  | { kind: 'play-unnamed' }
  | { kind: 'list' };

/** Playlist names are at most 80 characters, like the hub's playlist-file check. */
export function normalizePlaylistName(name: string): string {
  return name
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\s+playlist$/i, '')
    .replace(/^(?:my|the)\s+/i, '')
    .replace(/^playlist\s+/i, '')
    .trim()
    .slice(0, 80);
}

function cleanQuery(query: string): string {
  return query.trim().replace(/\s+/g, ' ').slice(0, 200);
}

/** A name the owner chose ("called The Weeknd") keeps their words: only a trailing "playlist" is dropped, never a leading article. */
function cleanCreatedName(raw: string): string {
  return cleanQuery(raw).replace(/\s+playlist$/i, '').trim().slice(0, 80);
}

/**
 * Parses a playlist request, or null when the words are not one. "play X" and
 * "add X to my shopping list" must not match: only playlist phrasings count.
 */
export function parsePlaylistRequest(lower: string): PlaylistRequest | null {
  const said = bareRequest(lower);

  const list = /^(?:list|show|what are)(?: my)? playlists?$/.test(said)
    || /^(?:what playlists do i have|what are my playlists|show me my playlists|list my playlists)$/.test(said);
  if (list) return { kind: 'list' };

  // The word "playlist" must be said: "add this to the list" names no list
  // Kevo can tell apart (shopping, to-do, playlist), so it is not taken for
  // a playlist add. "add this song to Chill" is handled earlier, on the
  // track playing now.
  const add = /^add (.+?) to (?:my |the )?playlist (.+)$/.exec(said)
    || /^add (.+?) to (?:my |the )?(.+?) playlist$/.exec(said);
  if (add) {
    const trackQuery = cleanQuery(add[1]);
    const playlistName = normalizePlaylistName(add[2]);
    if (trackQuery && playlistName && !/shopping|to-?do|todo|habit/i.test(add[2])) {
      return { kind: 'add', trackQuery, playlistName };
    }
    return null;
  }

  // "play my playlist" / "play the playlist" / "play a playlist" names no
  // playlist: the word before "playlist" is only an article, not a name.
  if (/^play (?:my|the|an?) playlists?$/.test(said)) return { kind: 'play-unnamed' };

  const play = /^play (?:my |the )?(.+?) playlist$/.exec(said)
    || /^play playlist (.+)$/.exec(said);
  if (play) {
    const name = normalizePlaylistName(play[1]);
    if (name) return { kind: 'play', name };
    return null;
  }

  const called = /^(?:create|make|start)(?: me)? (?:a |an |my )?playlist called (.+)$/.exec(said)
    || /^(?:create|make|start)(?: me)? (?:a |an |my )?new playlist called (.+)$/.exec(said);
  if (called) {
    // "make a playlist called Road Trip with Kenyan gospel": the name is
    // before "with", what fills it is after.
    const withQuery = /^(.+?)\s+with\s+(.+)$/.exec(called[1]);
    const name = cleanCreatedName(withQuery ? withQuery[1] : called[1]);
    if (!name) return null;
    return withQuery ? { kind: 'create', name, query: cleanQuery(withQuery[2]) } : { kind: 'create', name };
  }

  const of = /^(?:create|make)(?: me)? (?:a |an |my )?playlist of (.+)$/.exec(said);
  if (of) {
    const query = cleanQuery(of[1]);
    if (query) return { kind: 'create', name: cleanCreatedName(query), query };
    return null;
  }

  const bareCreate = /^(?:create|make)(?: me)? (?:a |an |my )?playlist (.+)$/.exec(said);
  if (bareCreate) {
    const name = cleanCreatedName(bareCreate[1]);
    if (name && !/^of\b/.test(bareCreate[1])) return { kind: 'create', name };
    return null;
  }

  return null;
}

/** Case-insensitive playlist lookup; "my Chill playlist" and "chill" find "Chill". */
export function findPlaylistByName<T extends { name: string }>(name: string, playlists: T[]): T | undefined {
  const want = normalizePlaylistName(name).toLowerCase();
  if (!want) return undefined;
  return playlists.find((p) => p.name.trim().toLowerCase() === want);
}

/** Library tracks whose title, artist, album or genre contains the query. Same substring rule as voice "play X". */
export function matchTracksByQuery<T extends PlaylistTrackMeta>(query: string, tracks: T[]): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return tracks.filter((t) =>
    t.title.toLowerCase().includes(q)
    || (t.artist || '').toLowerCase().includes(q)
    || (t.album || '').toLowerCase().includes(q)
    || (t.genre || '').toLowerCase().includes(q));
}

/** First library track matching the query, or undefined. */
export function findTrackByQuery<T extends PlaylistTrackMeta>(query: string, tracks: T[]): T | undefined {
  return matchTracksByQuery(query, tracks)[0];
}

/** Spoken reply for a playlist result, naming the real outcome (including the honest failures). */
export function formatPlaylistResult(req: PlaylistRequest, res: PlaylistVoiceResult): string {
  if (req.kind === 'list') return '';
  if (res.ok) {
    if (req.kind === 'create') {
      return res.count
        ? `Created playlist "${res.name}" with ${res.count} track${res.count === 1 ? '' : 's'}, sir.`
        : `Created playlist "${res.name}", sir. Add tracks with "add … to playlist ${res.name}".`;
    }
    if (req.kind === 'add') {
      return `Added "${res.track}" to playlist "${res.name}", sir.`
        + (typeof res.count === 'number' ? ` That is ${res.count} track${res.count === 1 ? '' : 's'} now.` : '');
    }
    return `Playing playlist "${res.name}" — ${res.count ?? 0} tracks, sir.`;
  }
  switch (res.reason) {
    case 'exists':
      return `You already have a playlist called "${res.name}", sir.`;
    case 'no-matches':
      return `I couldn't find any tracks for "${req.kind === 'create' ? (req as { query?: string }).query ?? res.name : res.name}", sir, so I didn't create the playlist.`;
    case 'not-found':
      return req.kind === 'add'
        ? `I couldn't find "${(req as { trackQuery: string }).trackQuery}", sir, so nothing was added.`
        : `I couldn't find a playlist called "${res.name}", sir.`;
    case 'preview-only':
      return req.kind === 'play'
        ? `I found playlist "${res.name}", sir, but "${res.track ?? 'its first track'}" is only a 30-second clip, so nothing is playing.`
        : `I found "${(req as { trackQuery: string }).trackQuery}", sir, but only a 30-second clip is available, so I didn't add it.`;
    case 'already-there':
      return `"${res.track}" is already in playlist "${res.name}", sir.`;
    case 'empty':
      return `Playlist "${res.name}" is empty, sir.`;
    default:
      return `I couldn't do that with playlist "${res.name}", sir.`;
  }
}

/** Spoken reply for "list my playlists". */
export function formatPlaylistList(lists: PlaylistSummary[]): string {
  if (!lists.length) {
    return `You don't have any playlists yet, sir. Say "create a playlist called …" to start one.`;
  }
  const parts = lists.map((p) => `${p.name} (${p.count} track${p.count === 1 ? '' : 's'})`);
  return `Your playlists, sir: ${parts.join(', ')}.`;
}
