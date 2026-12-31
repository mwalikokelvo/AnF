/**
 * Kevo: DJ / mood queue by voice.
 * "play something upbeat", "play a chill mix", "DJ for my workout", "play something to sleep to".
 * Builds a queue from the Music Hub library metadata the dispatcher already has
 * (`getMusicLibrary`: title, artist, album, genre). A fixed mood vocabulary maps
 * to genre keywords; a mood with no genre match in the library falls back to a
 * deterministic shuffle of the library, and the reply says so honestly instead
 * of pretending the picks were matched. There is no BPM or energy field anywhere
 * in the library metadata, so none is invented — genre tags are the only signal.
 * Canonical pick for audit row 10 (the `grok/kevo-focus-dj-context-2026-12` family,
 * rebuilt on the repo's `node:test` runner).
 */
import { bareRequest, parseSpokenCount, SPOKEN_COUNT } from './kevo-fun';
import { cleanSpokenName, cleanSpokenTitle } from './kevo-whats-playing';
import type { TrackMeta } from './kevo-recommend';

export type Mood = 'upbeat' | 'chill' | 'focus' | 'workout' | 'party' | 'sleep';

/** How many tracks a mood queue holds. A voice queue is a mix, not the whole library. */
export const MOOD_QUEUE_LIMIT = 8;

/**
 * Genre keywords per mood, matched as substrings against a track's genre tag.
 * The user's library leans Kenyan party sounds, so party also matches gengetone,
 * afrobeats, amapiano, mugithi and rhumba when those tags are present.
 */
export const MOOD_GENRES: Record<Mood, string[]> = {
  upbeat: ['upbeat', 'pop', 'dance', 'funk', 'disco', 'rock', 'happy', 'electronic', 'edm'],
  chill: ['chill', 'lofi', 'lo-fi', 'ambient', 'acoustic', 'jazz', 'soul', 'chillout', 'downtempo'],
  focus: ['ambient', 'classical', 'lofi', 'lo-fi', 'instrumental', 'minimal', 'piano', 'focus'],
  workout: ['workout', 'rock', 'hip-hop', 'hip hop', 'rap', 'electronic', 'dance', 'edm', 'metal'],
  party: ['party', 'dance', 'pop', 'disco', 'funk', 'edm', 'electronic', 'hip-hop', 'hip hop', 'gengetone', 'afrobeats', 'afrobeat', 'amapiano', 'mugithi', 'rhumba'],
  sleep: ['ambient', 'sleep', 'classical', 'piano', 'lullaby', 'drone', 'meditation'],
};

const MOOD_WORDS: Record<string, Mood> = {
  upbeat: 'upbeat',
  'up-beat': 'upbeat',
  energetic: 'upbeat',
  happy: 'upbeat',
  chill: 'chill',
  chilled: 'chill',
  relaxing: 'chill',
  mellow: 'chill',
  calm: 'chill',
  focus: 'focus',
  focused: 'focus',
  concentration: 'focus',
  work: 'focus',
  study: 'focus',
  studying: 'focus',
  'working out': 'workout',
  workout: 'workout',
  exercise: 'workout',
  gym: 'workout',
  running: 'workout',
  training: 'workout',
  party: 'party',
  dance: 'party',
  dancing: 'party',
  celebration: 'party',
  sleep: 'sleep',
  sleepy: 'sleep',
  bedtime: 'sleep',
  lullaby: 'sleep',
  night: 'sleep',
};

function moodWordList(): string {
  return Object.keys(MOOD_WORDS)
    .sort((a, b) => b.length - a.length)
    .join('|');
}

/**
 * "play something upbeat", "play a chill mix", "DJ for my workout",
 * "play something to sleep to", "put on some focus music".
 * Null for anything else — including "play something like this" (recommendations)
 * and "play music" (resume playback).
 */
export function parseMoodRequest(lower: string): Mood | null {
  const said = bareRequest(lower);
  if (!said) return null;
  const words = moodWordList();
  const patterns = [
    new RegExp(`^(?:play|put on|give me|dj)(?: something| some| a| an)? (${words})(?: (?:music|songs?|tracks?|mix|playlist|vibes?))?$`),
    new RegExp(`^(?:play|put on) (?:a |an |some )?(${words}) mix$`),
    new RegExp(`^dj (?:for|something for)(?: my)? (${words})$`),
    new RegExp(`^(?:play|put on) (?:something|some music|a mix) for (?:my )?(${words})$`),
    new RegExp(`^(?:play|put on) (?:something|some music|a mix) to (${words}) to$`),
  ];
  for (const pattern of patterns) {
    const m = pattern.exec(said);
    if (m) {
      const word = (m[1] || '').trim().toLowerCase();
      const mood = MOOD_WORDS[word];
      if (mood) return mood;
    }
  }
  return null;
}

/** FNV-1a hash: the shuffle seed, so the same mood over the same library always queues the same way. */
function hashSeed(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Deterministic shuffle (mulberry32): same input, same order, every run. */
export function seededShuffle<T>(items: T[], seedText: string): T[] {
  const out = [...items];
  let seed = hashSeed(seedText);
  const next = (): number => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export interface MoodQueueResult {
  /** Tracks to queue, in play order. */
  queue: TrackMeta[];
  /** True when at least one track matched the mood's genre keywords; false is the honest shuffle fallback. */
  fromMetadata: boolean;
}

/**
 * Builds a mood queue from library metadata. Genre matches come first (more
 * keyword hits first); ties keep the deterministic shuffle order, so the queue
 * is stable for the same library. With no genre match at all, the queue is a
 * deterministic shuffle of the library and `fromMetadata` is false.
 */
export function buildMoodQueue(mood: Mood, library: TrackMeta[], limit = MOOD_QUEUE_LIMIT): MoodQueueResult {
  if (!library.length) return { queue: [], fromMetadata: false };
  const keywords = MOOD_GENRES[mood];
  const shuffled = seededShuffle(library, `${mood}|${library.map((t) => t.title).join('|')}`);
  const scored = shuffled
    .map((t) => {
      const genre = (t.genre || '').toLowerCase();
      const hits = genre ? keywords.filter((k) => genre.includes(k)).length : 0;
      return { t, hits };
    })
    .filter((x) => x.hits > 0)
    .sort((a, b) => b.hits - a.hits)
    .map((x) => x.t);
  if (scored.length) return { queue: scored.slice(0, Math.max(1, limit)), fromMetadata: true };
  return { queue: shuffled.slice(0, Math.max(1, limit)), fromMetadata: false };
}

/** "Here's an upbeat mix, sir: …" — and an honest note when the picks were a shuffle, not a match. */
export function formatMoodQueueReply(mood: Mood, result: MoodQueueResult): string {
  if (!result.queue.length) return 'Your music library is empty, sir. Add some tracks in the Music Hub first, and I can DJ for you.';
  const list = result.queue.map((t) => `${t.title}${t.artist ? ` by ${t.artist}` : ''}`).join(', ');
  const base = `Here's a ${mood} mix, sir: ${list}.`;
  return result.fromMetadata ? base : `${base} Your library has no genre tags for ${mood}, so I shuffled your library instead.`;
}

/**
 * Timed mixes: "play 30 minutes of chill music".
 * Since track durations are not always in metadata, we queue a larger set
 * and note the requested length. Original addition for session-length mixes.
 */
export function parseTimedMoodRequest(lower: string): { mood: Mood; minutes: number } | null {
  const m = lower.match(/(\d+)\s*(minute|min|minutes)\s+of\s+(\w+)/i);
  if (!m) return null;
  const minutes = parseInt(m[1], 10);
  const moodWord = m[3].toLowerCase();
  const mood = MOOD_WORDS[moodWord] || (Object.values(MOOD_WORDS).includes(moodWord as Mood) ? moodWord as Mood : null);
  if (!mood || minutes < 1 || minutes > 180) return null;
  return { mood, minutes };
}

export function timedQueueLimit(minutes: number): number {
  // Approximate 3 min per track; cap reasonably.
  return Math.min(40, Math.max(MOOD_QUEUE_LIMIT, Math.ceil(minutes / 3)));
}


/** How many tracks a bare "play random songs" queues. */
export const RANDOM_QUEUE_LIMIT = 10;

export interface RandomQueueRequest {
  count: number;
  /** Artist as said, lower-case; matched against the library, never searched online. */
  artist?: string;
}

/**
 * "play a random song", "play random songs", "play twenty random songs by
 * Adele", "shuffle my library", "play something random". Null for anything
 * else — "shuffle the queue" is the shuffle toggle, "play a random fact"
 * is not music, and a named song is a search, not a shuffle.
 */
export function parseRandomQueueRequest(lower: string): RandomQueueRequest | null {
  const said = bareRequest(lower.toLowerCase().replace(/[‘’]/g, "'"));
  if (/^(?:shuffle|randomi[sz]e) (?:my |the )?(?:library|music|songs|tracks)$/.test(said)) {
    return { count: RANDOM_QUEUE_LIMIT };
  }
  if (/^(?:play|put on) something random$/.test(said)) return { count: RANDOM_QUEUE_LIMIT };
  const m = new RegExp(
    `^(?:play|put on|queue)(?: me)?(?: (${SPOKEN_COUNT}))? random (song|songs|track|tracks|music)(?: by (.+))?$`,
  ).exec(said);
  if (!m) return null;
  const named = m[1] ? parseSpokenCount(m[1]) : null;
  if (m[1] && (named === null || named < 1)) return null;
  const count = named ?? (/s$/.test(m[2]) || m[2] === 'music' ? RANDOM_QUEUE_LIMIT : 1);
  const artist = m[3]?.trim().replace(/[.!?]+$/, '');
  return { count: Math.min(count, 100), ...(artist ? { artist } : {}) };
}

/**
 * A shuffled pick from the library: duplicates (same title and artist) are
 * queued once, an artist request only picks that artist's tracks, and the
 * shuffle is a real one — `random` is injectable so tests can pin it.
 */
export function buildRandomQueue(
  library: TrackMeta[],
  count: number,
  artist?: string,
  random: () => number = Math.random,
): TrackMeta[] {
  const want = artist?.trim().toLowerCase();
  const seen = new Set<string>();
  const pool = library.filter((t) => {
    if (!t.title?.trim()) return false;
    if (want && !(t.artist ?? '').toLowerCase().includes(want)) return false;
    const key = `${t.title.toLowerCase()}|${(t.artist ?? '').toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, Math.max(0, count));
}

/** "Playing 10 random songs, sir, starting with …" — and an honest shortfall when the library is smaller. */
export function formatRandomQueueReply(req: RandomQueueRequest, queue: TrackMeta[], playedCount: number): string {
  if (!queue.length) {
    return req.artist
      ? `I have no songs by ${req.artist} in your library, sir, so there is nothing to shuffle.`
      : 'Your music library is empty, sir. Add some tracks in the Music Hub first, and I can shuffle them.';
  }
  const first = queue[0];
  const name = `"${cleanSpokenTitle(first.title, first.artist)}"${first.artist ? ` by ${cleanSpokenName(first.artist)}` : ''}`;
  const oneArtist = first.artist && queue.every((t) => (t.artist ?? '').toLowerCase() === first.artist!.toLowerCase());
  const by = req.artist && oneArtist ? ` by ${cleanSpokenName(first.artist)}` : '';
  const short = playedCount < req.count ? ` That is all ${playedCount === 1 ? 'the one' : `the ${playedCount}`} I have${by}.` : '';
  if (playedCount === 1) return `Playing a random song${by}, sir: ${name}.${short}`;
  return `Playing ${playedCount} random songs${by}, sir, starting with ${name}.${short}`;
}
