// Original AnF music-session logic: named queues, listen history with a
// user-set threshold, most-played over any range, smart rules in search,
// repeat-N-times and sleep-by-tracks. Pure functions over local / M3U /
// Navidrome track ids — no network, no copied code or look.

export type NamedQueue = {
  id: string;
  name: string;
  queue: string[];
  current?: string;
  position: number;
  updatedAt: number;
};

export type HistoryEvent = {
  trackId: string;
  /** Epoch milliseconds when the listen crossed the threshold. */
  at: number;
  /** Seconds actually heard in that play when it counted. */
  seconds: number;
};

export type HistoryThreshold = { minSeconds: number; minPercent: number };

export const DEFAULT_HISTORY_THRESHOLD: HistoryThreshold = { minSeconds: 30, minPercent: 50 };

const MAX_NAMED_QUEUES = 50;
const MAX_QUEUE_IDS = 10000;
const MAX_HISTORY_EVENTS = 20000;

const cleanIds = (value: unknown): string[] =>
  Array.isArray(value)
    ? [...new Set(value.filter((s): s is string => typeof s === 'string' && s.length > 0))].slice(0, MAX_QUEUE_IDS)
    : [];

/** Validate persisted named queues; anything malformed is dropped, never trusted. */
export function sanitizeNamedQueues(value: unknown): NamedQueue[] {
  if (!Array.isArray(value)) return [];
  const out: NamedQueue[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Partial<NamedQueue>;
    const name = typeof r.name === 'string' ? r.name.trim().slice(0, 80) : '';
    const queue = cleanIds(r.queue);
    if (!name || !queue.length) continue;
    out.push({
      id: typeof r.id === 'string' && r.id ? r.id : name.toLocaleLowerCase(),
      name,
      queue,
      current: typeof r.current === 'string' && queue.includes(r.current) ? r.current : queue[0],
      position: Number.isFinite(r.position) ? Math.max(0, Math.min(604800, r.position as number)) : 0,
      updatedAt: Number.isFinite(r.updatedAt) ? (r.updatedAt as number) : 0,
    });
    if (out.length >= MAX_NAMED_QUEUES) break;
  }
  return out;
}

/** Save (or replace, same name case-insensitively) a named queue snapshot. */
export function upsertNamedQueue(
  queues: NamedQueue[],
  snapshot: { name: string; queue: string[]; current?: string; position: number },
  now = Date.now(),
): NamedQueue[] {
  const name = snapshot.name.trim().slice(0, 80);
  const queue = cleanIds(snapshot.queue);
  if (!name || !queue.length) return queues;
  const entry: NamedQueue = {
    id: name.toLocaleLowerCase(),
    name,
    queue,
    current: snapshot.current && queue.includes(snapshot.current) ? snapshot.current : queue[0],
    position: Number.isFinite(snapshot.position) ? Math.max(0, snapshot.position) : 0,
    updatedAt: now,
  };
  return [entry, ...queues.filter(q => q.id !== entry.id)].slice(0, MAX_NAMED_QUEUES);
}

/**
 * Restore a named queue against the tracks that still exist. Missing ids are
 * dropped; if the saved current track is gone, the first surviving track is
 * offered at position 0 instead of a stale offset into a different song.
 */
export function restoreNamedQueue(
  saved: NamedQueue,
  availableIds: Iterable<string>,
): { queue: string[]; current?: string; position: number } {
  const available = new Set(availableIds);
  const queue = saved.queue.filter(id => available.has(id));
  if (!queue.length) return { queue, position: 0 };
  if (saved.current && queue.includes(saved.current)) {
    return { queue, current: saved.current, position: Math.max(0, saved.position) };
  }
  return { queue, current: queue[0], position: 0 };
}

export function sanitizeThreshold(value: unknown): HistoryThreshold {
  const r = value && typeof value === 'object' ? (value as Partial<HistoryThreshold>) : {};
  const clamp = (n: unknown, fallback: number, max: number) =>
    Number.isFinite(n) ? Math.max(0, Math.min(max, n as number)) : fallback;
  return {
    minSeconds: clamp(r.minSeconds, DEFAULT_HISTORY_THRESHOLD.minSeconds, 3600),
    minPercent: clamp(r.minPercent, DEFAULT_HISTORY_THRESHOLD.minPercent, 100),
  };
}

/**
 * A play counts as a listen once it passes EITHER bar: enough seconds heard,
 * or enough of the track heard (so a short song is not held to a long-song
 * bar). A 5-second skip passes neither default bar. Unknown duration means
 * only the seconds bar can pass. A zero bar disables that side.
 */
export function countsAsListen(heardSeconds: number, durationSeconds: number, t: HistoryThreshold, mediaSeconds = heardSeconds): boolean {
  if (!Number.isFinite(heardSeconds) || heardSeconds <= 0) return false;
  if (t.minSeconds > 0 && heardSeconds >= t.minSeconds) return true;
  if (t.minPercent > 0 && Number.isFinite(durationSeconds) && durationSeconds > 0) {
    return (mediaSeconds / durationSeconds) * 100 >= t.minPercent;
  }
  return t.minSeconds <= 0 && t.minPercent <= 0;
}

export function sanitizeHistoryEvents(value: unknown): HistoryEvent[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((e): e is HistoryEvent =>
      !!e && typeof e === 'object' &&
      typeof (e as HistoryEvent).trackId === 'string' && (e as HistoryEvent).trackId.length > 0 &&
      Number.isFinite((e as HistoryEvent).at) && (e as HistoryEvent).at > 0 &&
      Number.isFinite((e as HistoryEvent).seconds) && (e as HistoryEvent).seconds >= 0)
    .slice(-MAX_HISTORY_EVENTS);
}

/** Append one counted listen, keeping the newest events when capped. */
export function appendHistoryEvent(events: HistoryEvent[], event: HistoryEvent): HistoryEvent[] {
  return [...events, event].slice(-MAX_HISTORY_EVENTS);
}

export type MostPlayedRow = { trackId: string; plays: number; seconds: number };

/** Most-played over ANY range [fromMs, toMs). Ties break by seconds, then id for stability. */
export function mostPlayed(events: HistoryEvent[], fromMs: number, toMs: number, limit = 10): MostPlayedRow[] {
  const byId = new Map<string, MostPlayedRow>();
  for (const e of events) {
    if (e.at < fromMs || e.at >= toMs) continue;
    const row = byId.get(e.trackId) || { trackId: e.trackId, plays: 0, seconds: 0 };
    row.plays += 1;
    row.seconds += e.seconds;
    byId.set(e.trackId, row);
  }
  return [...byId.values()]
    .sort((a, b) => b.plays - a.plays || b.seconds - a.seconds || a.trackId.localeCompare(b.trackId))
    .slice(0, Math.max(0, limit));
}

/**
 * Tracks heard together with `seedId`: same named queue, or counted listens
 * within 30 minutes of a seed listen. The seed itself is excluded.
 */
export function coListenedIds(seedId: string, events: HistoryEvent[], queues: NamedQueue[] = []): Set<string> {
  const out = new Set<string>();
  for (const q of queues) if (q.queue.includes(seedId)) for (const id of q.queue) if (id !== seedId) out.add(id);
  const seedTimes = events.filter(e => e.trackId === seedId).map(e => e.at);
  if (seedTimes.length) {
    const windowMs = 30 * 60 * 1000;
    for (const e of events) {
      if (e.trackId !== seedId && seedTimes.some(at => Math.abs(e.at - at) <= windowMs)) out.add(e.trackId);
    }
  }
  return out;
}

// --- Smart rules usable inside the normal search box -----------------------
// Examples:  genre:jazz year:1990-1999   mood:focus rating>=4
//            year>=2010 with:Morning      chill genre:folk
export type SmartQuery = {
  text: string;
  genre?: string;
  mood?: string;
  minRating?: number;
  yearFrom?: number;
  yearTo?: number;
  withText?: string;
  hasRules: boolean;
};

export function parseSmartQuery(raw: string): SmartQuery {
  const q: SmartQuery = { text: '', hasRules: false };
  const words: string[] = [];
  for (const token of raw.trim().split(/\s+/).filter(Boolean)) {
    const lower = token.toLocaleLowerCase();
    const rating = lower.match(/^rating>=([0-5](?:\.\d+)?)$/);
    const yearRange = lower.match(/^year:(\d{4})-(\d{4})$/);
    const yearMin = lower.match(/^year>=(\d{4})$/);
    const yearMax = lower.match(/^year<=(\d{4})$/);
    const yearOne = lower.match(/^year:(\d{4})$/);
    if (lower.startsWith('genre:') && token.length > 6) { q.genre = lower.slice(6); q.hasRules = true; }
    else if (lower.startsWith('mood:') && token.length > 5) { q.mood = lower.slice(5); q.hasRules = true; }
    else if (lower.startsWith('with:') && token.length > 5) { q.withText = token.slice(5); q.hasRules = true; }
    else if (rating) { q.minRating = Number(rating[1]); q.hasRules = true; }
    else if (yearRange) { q.yearFrom = Number(yearRange[1]); q.yearTo = Number(yearRange[2]); q.hasRules = true; }
    else if (yearMin) { q.yearFrom = Number(yearMin[1]); q.hasRules = true; }
    else if (yearMax) { q.yearTo = Number(yearMax[1]); q.hasRules = true; }
    else if (yearOne) { q.yearFrom = q.yearTo = Number(yearOne[1]); q.hasRules = true; }
    else words.push(token);
  }
  q.text = words.join(' ').toLocaleLowerCase();
  return q;
}

export type SmartTrack = {
  id: string;
  title?: string;
  artist?: string;
  album?: string;
  genre?: string;
  year?: number;
  /** 1–5 when the source carries one (e.g. Navidrome); liked tracks count as 5. */
  rating?: number;
};

const MOOD_WORDS: Record<string, string[]> = {
  focus: ['classical', 'ambient', 'instrumental', 'soundtrack', 'lo-fi', 'lofi', 'piano', 'study', 'focus'],
  energy: ['rock', 'metal', 'pop', 'dance', 'edm', 'house', 'techno', 'hip-hop', 'rap', 'punk', 'upbeat', 'remix'],
  chill: ['jazz', 'soul', 'blues', 'acoustic', 'folk', 'indie', 'reggae', 'mellow', 'ballad', 'night'],
  spoken: ['audiobook', 'podcast', 'speech', 'spoken', 'interview', 'talk'],
};

export function trackMatchesSmart(
  track: SmartTrack,
  q: SmartQuery,
  ctx: { favorites?: Iterable<string>; coListened?: Set<string> } = {},
): boolean {
  if (q.genre && !(track.genre || '').toLocaleLowerCase().includes(q.genre)) return false;
  if (q.mood) {
    const words = MOOD_WORDS[q.mood];
    const hay = `${track.genre || ''} ${track.title || ''} ${track.artist || ''}`.toLocaleLowerCase();
    if (words ? !words.some(w => hay.includes(w)) : !hay.includes(q.mood)) return false;
  }
  if (q.minRating !== undefined) {
    const liked = ctx.favorites ? (ctx.favorites instanceof Set ? ctx.favorites : new Set(ctx.favorites)).has(track.id) : false;
    const rating = Number.isFinite(track.rating) ? (track.rating as number) : liked ? 5 : 0;
    if (rating < q.minRating) return false;
  }
  if (q.yearFrom !== undefined && !(track.year && track.year >= q.yearFrom)) return false;
  if (q.yearTo !== undefined && !(track.year && track.year <= q.yearTo)) return false;
  if (q.withText !== undefined && !(ctx.coListened && ctx.coListened.has(track.id))) return false;
  if (q.text) {
    const hay = [track.title, track.artist, track.album, track.genre]
      .map(s => (s || '').toLocaleLowerCase());
    if (!hay.some(s => s.includes(q.text))) return false;
  }
  return true;
}

// --- Repeat-N-times and sleep-by-tracks ------------------------------------

/** One automatic track-end decision. Sleep wins over repeat: a sleep budget
 *  spent on the finished track stops playback even if repeats remain. */
export function trackEndDecision(state: { repeatRemaining: number; sleepTracksRemaining: number | null }):
  { action: 'stop' | 'repeat' | 'next'; repeatRemaining: number; sleepTracksRemaining: number | null } {
  let { repeatRemaining, sleepTracksRemaining } = state;
  if (sleepTracksRemaining !== null) {
    sleepTracksRemaining -= 1;
    if (sleepTracksRemaining <= 0) return { action: 'stop', repeatRemaining, sleepTracksRemaining: null };
  }
  if (repeatRemaining > 0) {
    repeatRemaining -= 1;
    return { action: 'repeat', repeatRemaining, sleepTracksRemaining };
  }
  return { action: 'next', repeatRemaining, sleepTracksRemaining };
}
