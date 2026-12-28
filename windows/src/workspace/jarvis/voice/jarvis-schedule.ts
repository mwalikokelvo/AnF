/**
 * Kevo Schedule and Reminders (Phase 4 Step 4.1).
 * Interfaces with native schedule engine via Bridge, falling back to local memory in headless tests.
 */

import { Bridge } from '../../../core/bridge.js';

export interface KevoReminder {
  id: string;
  message: string;
  trigger_at: number;
  created_at: number;
  fired: boolean;
  recurring?: string;
}

const STORAGE_KEY_REMINDERS = 'kevo_schedule_reminders';
let localReminders: KevoReminder[] = [];
/** The local store was present but unreadable/corrupt at load; cleared by a successful persist. */
let localStoreUnreadable = false;

function hasTauri(): boolean {
  return typeof window !== 'undefined' && Boolean((window as any).__TAURI__);
}

function loadLocalStore(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(STORAGE_KEY_REMINDERS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) localReminders = parsed;
        else localStoreUnreadable = true;
      }
    }
  } catch {
    localStoreUnreadable = true; /* fallback to memory, but never call it a clean read */
  }
}

function persistLocalStore(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY_REMINDERS, JSON.stringify(localReminders));
      localStoreUnreadable = false;
    }
  } catch {
    /* ignore storage quota errors */
  }
}

loadLocalStore();

export async function createReminder(
  message: string,
  trigger_at: number,
  recurring?: string
): Promise<KevoReminder> {
  const clean = message.trim();
  if (!clean) throw new Error('Reminder message cannot be empty');

  try {
    if (hasTauri() && typeof Bridge.kevoScheduleCreateReminder === 'function') {
      const res = await Bridge.kevoScheduleCreateReminder(clean, trigger_at, recurring);
      if (res && res.id) {
        localReminders.push(res);
        persistLocalStore();
        return res;
      }
    }
  } catch {
    /* fallback to localReminders */
  }

  const now = Date.now();
  const reminder: KevoReminder = {
    id: `rem_${now}_${Math.floor(Math.random() * 100000)}`,
    message: clean,
    trigger_at,
    created_at: now,
    fired: false,
    recurring: recurring?.trim().toLowerCase(),
  };

  localReminders.push(reminder);
  persistLocalStore();
  return reminder;
}

export async function listReminders(include_fired = false): Promise<KevoReminder[]> {
  return (await listRemindersWithHealth(include_fired)).items;
}

/**
 * listReminders, but a read that did not actually happen says so. The
 * plain helper catches a failed native (Tauri IPC) read and quietly
 * returns the local cache, which keeps voice replies working but must
 * never let a brief present stale or unreadable data as a clean,
 * complete check. `problem` is the honest label for that: stale cache
 * shown, or nothing readable at all. Outside Tauri the local store is
 * the store, so only an unreadable one is a problem.
 */
export async function listRemindersWithHealth(
  include_fired = false
): Promise<{ items: KevoReminder[]; problem?: string }> {
  const cached = () => (include_fired ? [...localReminders] : localReminders.filter((r) => !r.fired));
  if (!hasTauri()) {
    return localStoreUnreadable
      ? { items: cached(), problem: 'Kevo reminders (local store unreadable)' }
      : { items: cached() };
  }
  try {
    if (typeof Bridge.kevoScheduleListReminders === 'function') {
      const res = await Bridge.kevoScheduleListReminders(include_fired);
      if (Array.isArray(res)) {
        localReminders = res;
        persistLocalStore();
        return { items: res };
      }
    }
  } catch {
    /* native read threw; a non-array (Bridge.call returns null on an
       IPC failure) falls through the same way, to the labelled cache */
  }
  return {
    items: cached(),
    problem: localStoreUnreadable
      ? 'Kevo reminders (native and cache unreadable)'
      : 'Kevo reminders (native failed; stale cache shown)',
  };
}

export async function cancelReminder(idOrQuery: string): Promise<boolean> {
  const target = idOrQuery.trim().toLowerCase();
  if (!target) return false;

  try {
    if (hasTauri() && typeof Bridge.kevoScheduleCancelReminder === 'function') {
      const res = await Bridge.kevoScheduleCancelReminder(idOrQuery);
      if (!res) return false; // native store refused: cache stays, nothing deleted
      localReminders = localReminders.filter(
        (r) => r.id !== idOrQuery && !r.message.toLowerCase().includes(target)
      );
      persistLocalStore();
      return true;
    }
  } catch {
    /* fallback to localReminders */
  }

  const initialLen = localReminders.length;
  localReminders = localReminders.filter(
    (r) => r.id !== idOrQuery && !r.message.toLowerCase().includes(target)
  );
  const changed = localReminders.length !== initialLen;
  if (changed) persistLocalStore();
  return changed;
}

/** A reminder that went off this long ago or less is the one "snooze" means. */
const SNOOZE_RECENT_MS = 30 * 60_000;

/**
 * Which reminder "snooze ten minutes" acts on: the one that went off most recently (within the last
 * half hour). Null when none did: a reminder still to come is never moved earlier (user, Dec 13 2026).
 */
export function pickReminderToSnooze(reminders: KevoReminder[], nowMs = Date.now()): KevoReminder | null {
  let recent: KevoReminder | null = null;
  for (const r of reminders) {
    if (r.fired && r.trigger_at <= nowMs && nowMs - r.trigger_at <= SNOOZE_RECENT_MS && (!recent || r.trigger_at > recent.trigger_at)) recent = r;
  }
  return recent;
}

/**
 * Snoozes the reminder picked by `pickReminderToSnooze`: it goes off again `minutes` from now
 * (the same rule as the native `kevo_schedule_snooze_reminder`). `ok: false` when there is none.
 */
export async function snoozeNextReminder(
  minutes: number,
  nowMs = Date.now()
): Promise<{ ok: boolean; message?: string }> {
  if (!Number.isFinite(minutes) || minutes <= 0) return { ok: false };
  const target = pickReminderToSnooze(await listReminders(true), nowMs);
  if (!target) return { ok: false };

  try {
    if (hasTauri() && typeof Bridge.kevoScheduleSnoozeReminder === 'function') {
      const res = await Bridge.kevoScheduleSnoozeReminder(target.id, `${Math.round(minutes)} minutes`);
      if (!res) return { ok: false };
      localReminders = localReminders.map((r) => (r.id === res.id ? res : r));
      persistLocalStore();
      return { ok: true, message: res.message };
    }
  } catch {
    /* fallback to localReminders */
  }

  const local = localReminders.find((r) => r.id === target.id);
  if (!local) return { ok: false };
  // A daily reminder that already went off has made tomorrow's copy; the snoozed one is a one-off.
  if (local.fired) local.recurring = undefined;
  local.trigger_at = nowMs + Math.round(minutes) * 60_000;
  local.fired = false;
  persistLocalStore();
  return { ok: true, message: local.message };
}

export async function clearReminders(): Promise<boolean> {
  try {
    if (hasTauri() && typeof Bridge.kevoScheduleClearReminders === 'function') {
      const res = await Bridge.kevoScheduleClearReminders();
      if (!res) return false;
      localReminders = [];
      persistLocalStore();
      return true;
    }
  } catch {
    /* fallback to localReminders */
  }

  const had = localReminders.length > 0;
  localReminders = [];
  persistLocalStore();
  return had;
}

export async function checkDueReminders(nowMs = Date.now()): Promise<KevoReminder[]> {
  try {
    if (hasTauri() && typeof Bridge.kevoScheduleCheckDue === 'function') {
      const res = await Bridge.kevoScheduleCheckDue();
      if (Array.isArray(res)) return res;
    }
  } catch {
    /* fallback to localReminders */
  }

  const fired: KevoReminder[] = [];
  for (const r of localReminders) {
    if (!r.fired && r.trigger_at <= nowMs) {
      r.fired = true;
      fired.push({ ...r });
      if (r.recurring === 'daily') {
        localReminders.push({
          id: `rem_${nowMs}_${Math.floor(Math.random() * 100000)}`,
          message: r.message,
          trigger_at: r.trigger_at + 86400000,
          created_at: nowMs,
          fired: false,
          recurring: 'daily',
        });
      }
    }
  }

  if (fired.length > 0) {
    persistLocalStore();
    for (const rem of fired) {
      void triggerReminderAlert('Kevo Reminder', rem.message);
    }
  }
  return fired;
}

// ─────────────────────────────────────────────────────────────
// Minimised Window Alert & Audio Notification (Phase 4 Step 4.4)
// ─────────────────────────────────────────────────────────────

export function playWebAlertChime(): void {
  try {
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = 'sine';
    const now = ctx.currentTime;
    osc.frequency.setValueAtTime(587.33, now); // D5
    osc.frequency.setValueAtTime(880, now + 0.15); // A5
    gain.gain.setValueAtTime(0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    osc.start(now);
    osc.stop(now + 0.4);
  } catch {
    /* ignore audio errors in restricted/headless test contexts */
  }
}

export async function triggerReminderAlert(title: string, message: string): Promise<void> {
  playWebAlertChime();
  try {
    if (hasTauri() && typeof Bridge.kevoScheduleTriggerAlert === 'function') {
      await Bridge.kevoScheduleTriggerAlert(title, message);
    }
  } catch {
    /* fallback to desktop notification */
  }
  if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    try {
      new Notification(title, { body: message });
    } catch {
      /* ignore */
    }
  }
}

// ─────────────────────────────────────────────────────────────
// Daily Briefing Scheduler (Phase 4 Step 4.3)
// ─────────────────────────────────────────────────────────────

const HOUR_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6,
  seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};
const MINUTE_WORDS: Record<string, number> = {
  five: 5, ten: 10, fifteen: 15, twenty: 20, 'twenty five': 25, thirty: 30,
  'thirty five': 35, forty: 40, 'forty five': 45, fifty: 50, 'fifty five': 55,
};

export function parseTimeOfDay(timeStr: string): { hours: number; minutes: number } | null {
  const clean = timeStr.trim().toLowerCase().replace(/-/g, ' ');
  if (clean === 'noon') return { hours: 12, minutes: 0 };
  if (clean === 'midnight') return { hours: 0, minutes: 0 };

  // Spoken clock times: "six thirty", "six oh five", "seven o'clock", "six pm".
  const wordMatch = /^(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?:\s+(?:oh\s+(five)|o'clock|(twenty|thirty|forty|fifty)(?:\s+(five))?|(five|ten|fifteen)))?\s*(am|pm)?$/.exec(clean);
  const match = wordMatch
    ? [
        wordMatch[0],
        String(HOUR_WORDS[wordMatch[1]]),
        String(wordMatch[2] ? 5 : wordMatch[3] ? MINUTE_WORDS[wordMatch[4] ? `${wordMatch[3]} five` : wordMatch[3]] : wordMatch[5] ? MINUTE_WORDS[wordMatch[5]] : 0).padStart(2, '0'),
        wordMatch[6],
      ]
    : /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i.exec(clean);
  if (!match) return null;

  let hours = parseInt(match[1], 10);
  const minutes = match[2] ? parseInt(match[2], 10) : 0;
  const period = match[3]?.toLowerCase();

  if (minutes < 0 || minutes > 59) return null;

  if (period === 'pm' && hours < 12) {
    hours += 12;
  } else if (period === 'am' && hours === 12) {
    hours = 0;
  }

  if (hours < 0 || hours > 23) return null;

  return { hours, minutes };
}

export function calculateNextDailyOccurrence(hours: number, minutes: number, fromDate = new Date()): number {
  const target = new Date(fromDate.getTime());
  target.setHours(hours, minutes, 0, 0);
  if (target.getTime() <= fromDate.getTime()) {
    target.setDate(target.getDate() + 1);
  }
  return target.getTime();
}

export function formatTimeOfDay(hours: number, minutes: number): string {
  const period = hours >= 12 ? 'PM' : 'AM';
  const displayHours = hours % 12 === 0 ? 12 : hours % 12;
  const displayMinutes = minutes < 10 ? `0${minutes}` : `${minutes}`;
  return `${displayHours}:${displayMinutes} ${period}`;
}

export async function scheduleDailyBriefing(timeStr: string, fromDate = new Date()): Promise<KevoReminder> {
  const parsed = parseTimeOfDay(timeStr);
  if (!parsed) {
    throw new Error(`Invalid time of day: "${timeStr}". Please specify a valid time, e.g. "8:00 AM".`);
  }
  // Cancel any existing daily briefing schedule
  await cancelDailyBriefingSchedule();

  const triggerAt = calculateNextDailyOccurrence(parsed.hours, parsed.minutes, fromDate);
  const timeLabel = formatTimeOfDay(parsed.hours, parsed.minutes);
  const reminder = await createReminder(`Daily briefing (${timeLabel})`, triggerAt, 'daily');
  return reminder;
}

export async function getDailyBriefingSchedule(): Promise<KevoReminder | null> {
  const reminders = await listReminders();
  const found = reminders.find(
    (r) => !r.fired && r.recurring === 'daily' && r.message.toLowerCase().includes('briefing')
  );
  return found || null;
}

export async function cancelDailyBriefingSchedule(): Promise<boolean> {
  const reminders = await listReminders();
  const briefingReminders = reminders.filter(
    (r) => !r.fired && r.message.toLowerCase().includes('briefing') && r.recurring === 'daily'
  );
  if (briefingReminders.length === 0) return false;
  for (const r of briefingReminders) {
    await cancelReminder(r.id);
  }
  return true;
}
