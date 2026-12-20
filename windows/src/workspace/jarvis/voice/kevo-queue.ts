/**
 * Kevo: the Music Hub play queue by voice.
 * "add Hello to the queue", "queue up Hello", "play Hello next",
 * "what's next", "what's in the queue", "clear the queue".
 *
 * Parsing, queue arithmetic and replies only; the Music Hub owns the queue
 * (the same `queue` its Queue / Play next buttons change), so voice and the
 * hub never disagree. Library tracks only: streaming search stays with "play X".
 */

import { bareRequest } from './kevo-fun';
import { findTrackByQuery, type PlaylistTrackMeta } from './kevo-playlist';

export type QueueRequest =
  | { kind: 'add'; query: string; next: boolean }
  | { kind: 'add-current' }
  | { kind: 'upcoming'; list: boolean }
  | { kind: 'clear' };

const QUEUE = '(?:the |my )?(?:play |music |song )?queue';
const CURRENT = /^(?:this|that|it|this (?:song|track)|that (?:song|track)|the (?:current )?(?:song|track))$/;

/** Parses a play-queue request, or null when the words are not one. */
export function parseQueueRequest(lower: string): QueueRequest | null {
  const said = bareRequest(lower.toLowerCase());

  if (new RegExp(`^(?:clear|empty)(?: out)? ${QUEUE}$`).test(said)) return { kind: 'clear' };

  if (/^what(?:'s| is)(?: up)? next(?: in (?:the |my )?queue)?$/.test(said)
    || /^what(?:'s| is) (?:playing )?(?:after this(?: one| song| track)?|next up)$/.test(said)) {
    return { kind: 'upcoming', list: false };
  }
  if (new RegExp(`^(?:what(?:'s| is) (?:in|on) ${QUEUE}|(?:show|read|list)(?: me)? ${QUEUE})$`).test(said)) {
    return { kind: 'upcoming', list: true };
  }

  const add = new RegExp(`^(?:add|put) (.+?) (?:to|in|on|into) ${QUEUE}(?: next)?$`).exec(said)
    || /^queue(?: up)? (.+)$/.exec(said);
  const next = /^play (.+?) next$/.exec(said);
  const raw = (add?.[1] ?? next?.[1])?.trim();
  if (!raw) return null;
  if (CURRENT.test(raw)) return { kind: 'add-current' };
  return { kind: 'add', query: raw.slice(0, 200), next: !!next || / next$/.test(said) };
}

/** The library track for a spoken name: the playlist matcher first, then "Hello by Adele" as title and artist. */
export function findQueueTrack<T extends PlaylistTrackMeta>(query: string, tracks: T[]): T | undefined {
  const found = findTrackByQuery(query, tracks);
  if (found) return found;
  const by = /^(.+) by (.+)$/.exec(query.trim().toLowerCase());
  if (!by) return undefined;
  return tracks.find((t) => t.title.toLowerCase().includes(by[1].trim()) && (t.artist || '').toLowerCase().includes(by[2].trim()));
}

export type QueueAddOutcome = 'added' | 'moved' | 'already-queued' | 'playing';

/**
 * Puts `id` in the queue: right after the current track for "play X next",
 * else at the end. A track already waiting later in the queue is left where it
 * is for a plain add ("already-queued"); one that already played is moved to
 * the end ("moved"). The current track is never moved ("playing").
 */
export function addToQueue(ids: string[], currentId: string | undefined, id: string, next: boolean): { ids: string[]; outcome: QueueAddOutcome } {
  if (id === currentId) return { ids: [...ids], outcome: 'playing' };
  const at = ids.indexOf(id);
  const ci = currentId ? ids.indexOf(currentId) : -1;
  if (!next && at >= 0 && at > ci) return { ids: [...ids], outcome: 'already-queued' };
  const rest = ids.filter((x) => x !== id);
  if (next) {
    const i = currentId ? rest.indexOf(currentId) : -1;
    rest.splice(i + 1, 0, id);
  } else rest.push(id);
  return { ids: rest, outcome: at >= 0 ? 'moved' : 'added' };
}

/** The ids still to play after the current track (the whole queue when nothing is loaded). */
export function upcomingIds(ids: string[], currentId: string | undefined): string[] {
  const ci = currentId ? ids.indexOf(currentId) : -1;
  return ids.slice(ci + 1);
}

/** "Clear the queue" keeps only the current track, like the hub's Clear queue button. */
export function clearQueue(ids: string[], currentId: string | undefined): { ids: string[]; removed: number } {
  const kept = currentId && ids.includes(currentId) ? [currentId] : [];
  return { ids: kept, removed: ids.length - kept.length };
}

export interface QueueTrackMeta { title: string; artist?: string }

export type QueueVoiceResult =
  | { ok: true; track: string; outcome: QueueAddOutcome; playing: boolean }
  | { ok: false; reason: 'not-found' | 'preview-only'; track?: string };

const named = (t: QueueTrackMeta) => `"${t.title}"${t.artist ? ` by ${t.artist}` : ''}`;

/** Spoken reply for an add or "play next" request, naming the real outcome. */
export function formatQueueAddReply(query: string, next: boolean, res: QueueVoiceResult): string {
  if (!res.ok) {
    return res.reason === 'preview-only'
      ? `"${res.track ?? query}" only has a 30-second preview clip, so I did not queue it, sir.`
      : `I could not find "${query}" in your music library, sir.`;
  }
  const t = `"${res.track}"`;
  if (res.outcome === 'playing') return `${t} is playing now, sir.`;
  if (res.outcome === 'already-queued') return `${t} is already in the queue, sir.`;
  const tail = res.playing ? '' : ' Nothing is playing yet; say "play music" to start.';
  return (next ? `${t} will play next, sir.` : `Added ${t} to the queue, sir.`) + tail;
}

/** Spoken reply for "what's next" (first track) or "what's in the queue" (up to three, with the total). */
export function formatUpcomingReply(upcoming: QueueTrackMeta[], total: number, list: boolean): string {
  if (!upcoming.length || total === 0) return 'Nothing is queued after this, sir.';
  if (!list) return `Up next: ${named(upcoming[0])}, sir.`;
  const shown = upcoming.slice(0, 3).map(named).join(', ');
  const more = total > 3 ? `, and ${total - 3} more` : '';
  return `${total} track${total === 1 ? '' : 's'} in the queue, sir: ${shown}${more}.`;
}

/** Spoken reply for "clear the queue". */
export function formatClearReply(removed: number): string {
  return removed
    ? `Cleared ${removed} track${removed === 1 ? '' : 's'} from the queue, sir. The current song keeps playing.`
    : 'The queue is already empty, sir.';
}

/**
 * A bare "what's next" / "what is next" / "what's up next", with no mention of the queue or the song.
 * User (Dec 13, 2026): it is about music only while something is playing; otherwise about the next reminder.
 */
export function isBareWhatsNext(lower: string): boolean {
  return /^what(?:'s| is)(?: up)? next$/.test(bareRequest(lower.toLowerCase()));
}

/**
 * The next reminder still to go off: the pending one (not fired) with the earliest time, from the same
 * reminder store "list my reminders" reads. Null when there is none.
 */
export function nextReminder(reminders: unknown[]): { message: string; trigger_at: number } | null {
  const pending = (reminders as { message?: unknown; trigger_at?: unknown; fired?: unknown }[])
    .filter((r) => r && !r.fired && typeof r.trigger_at === 'number' && Number.isFinite(r.trigger_at))
    .sort((a, b) => (a.trigger_at as number) - (b.trigger_at as number));
  const first = pending[0];
  return first ? { message: String(first.message ?? '').trim(), trigger_at: first.trigger_at as number } : null;
}

/** "Next up: reminder "call Mum" at 3:00 PM, sir." / "Next up: reminder "call Mum" tomorrow at 9:00 AM, sir." */
export function formatNextReminderReply(reminder: { message: string; trigger_at: number } | null, now = new Date()): string {
  if (!reminder) return 'Nothing is playing, and you have no upcoming reminders, sir.';
  const at = new Date(reminder.trigger_at);
  const time = at.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const sameDay = at.toDateString() === now.toDateString();
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toDateString() === at.toDateString();
  const day = sameDay ? '' : tomorrow ? 'tomorrow ' : `${at.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })} `;
  const what = reminder.message ? `reminder "${reminder.message}"` : 'reminder';
  return `Nothing is playing. Next up: ${what} ${day}at ${time}, sir.`;
}

/** Relative time to the next reminder: "In 45 minutes." or "You have no reminders." */
export function formatRelativeNextReminder(reminders: unknown[], now = Date.now()): string {
  const next = nextReminder(reminders);
  if (!next) return 'You have no reminders.';
  const ms = next.trigger_at - now;
  if (ms <= 0) return 'Your next reminder is overdue.';
  const minutes = Math.round(ms / 60000);
  if (minutes < 60) return `In ${minutes} minute${minutes === 1 ? '' : 's'}.`;
  const hours = Math.round(minutes / 60);
  return `In ${hours} hour${hours === 1 ? '' : 's'}.`;
}

/** Count of pending reminders. */
export function countPendingReminders(reminders: unknown[]): number {
  return (reminders as { fired?: unknown }[]).filter(r => r && !r.fired).length;
}

export function formatReminderCount(count: number): string {
  if (count === 0) return 'You have no reminders.';
  return `You have ${count} reminder${count === 1 ? '' : 's'}.`;
}
