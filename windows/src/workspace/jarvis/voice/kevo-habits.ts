/**
 * Kevo Habits: local daily habit tracker.
 * Add, check off, list, remove habits. Picked from `grok/kevo-weather-alarm-habit`
 * (audit #18) and reworked: the pick kept habits in module-local memory with a
 * streak that grew on every check-off, even twice in one day. This version
 * persists to localStorage (same pattern as the shipped `kevo-shopping.ts`,
 * with in-memory fallback for headless/tests) and only counts one check-off
 * per calendar day, so streaks are honest consecutive-day counts.
 */

export interface Habit {
  id: string;
  name: string;
  /** Consecutive days checked off, ending on `lastDone` (local calendar days). */
  streak: number;
  /** Local date of the last check-off, `YYYY-MM-DD`, or null if never done. */
  lastDone: string | null;
}

const STORAGE_KEY = 'anf-kevo-habits';

let memoryHabits: Habit[] = [];
let storageWriteFailed = false;

function localDateString(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function isValidHabit(h: unknown): h is Habit {
  if (!h || typeof h !== 'object') return false;
  const o = h as Record<string, unknown>;
  return typeof o.id === 'string' && typeof o.name === 'string' && typeof o.streak === 'number'
    && (o.lastDone === null || typeof o.lastDone === 'string');
}

function getStoredHabits(): Habit[] {
  if (storageWriteFailed) return memoryHabits;
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.every(isValidHabit)) return parsed;
      }
    }
  } catch {}
  return memoryHabits;
}

function setStoredHabits(list: Habit[]): void {
  memoryHabits = list;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
      storageWriteFailed = false;
    }
  } catch {
    storageWriteFailed = true;
  }
}

function newId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  } catch {}
  return `habit-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;
}

export function addHabit(name: string): string {
  const clean = String(name || '').trim();
  if (!clean) return 'What habit should I track, sir?';
  const list = getStoredHabits();
  if (list.some((h) => h.name.toLowerCase() === clean.toLowerCase())) {
    return `You already have a habit called ${clean}, sir.`;
  }
  const habit: Habit = { id: newId(), name: clean, streak: 0, lastDone: null };
  setStoredHabits([...list, habit]);
  return `Added habit ${clean}, sir.`;
}

export function checkHabit(name: string, now: Date = new Date()): string {
  const clean = String(name || '').trim();
  if (!clean) return 'Which habit did you do, sir?';
  const list = getStoredHabits();
  const habit = list.find((h) => h.name.toLowerCase() === clean.toLowerCase());
  if (!habit) return `You have no habit called ${clean}, sir. Say "add ${clean} to my habits" to start tracking it.`;
  const today = localDateString(now);
  if (habit.lastDone === today) {
    return `${habit.name} is already checked off today, sir. Streak is ${habit.streak}.`;
  }
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const consecutive = habit.lastDone === localDateString(yesterday);
  const updated: Habit = {
    ...habit,
    streak: consecutive ? habit.streak + 1 : 1,
    lastDone: today,
  };
  setStoredHabits(list.map((h) => (h.id === habit.id ? updated : h)));
  const broken = !consecutive && habit.streak > 0;
  return `Checked off ${habit.name}, sir. Streak is now ${updated.streak}${broken ? ' — the old streak had lapsed, so it starts again today' : ''}.`;
}

export function listHabits(): Habit[] {
  return [...getStoredHabits()];
}

export function formatHabits(list: Habit[]): string {
  if (!list.length) return 'You have no habits yet, sir. Say "add reading to my habits" to start one.';
  return 'Your habits: ' + list.map((h) => `${h.name} (streak ${h.streak})`).join(', ') + '.';
}

export function removeHabit(name: string): string {
  const clean = String(name || '').trim();
  if (!clean) return 'Which habit should I remove, sir?';
  const list = getStoredHabits();
  const idx = list.findIndex((h) => h.name.toLowerCase() === clean.toLowerCase());
  if (idx === -1) return `${clean} is not one of your habits, sir.`;
  const next = [...list];
  const [removed] = next.splice(idx, 1);
  setStoredHabits(next);
  return `Removed habit ${removed.name}, sir.`;
}

export function clearHabits(): string {
  const count = getStoredHabits().length;
  setStoredHabits([]);
  return `Cleared ${count} ${count === 1 ? 'habit' : 'habits'}, sir.`;
}

/** Test helper: the stored last-done date for a habit, or null. Exported for tests only. */
export function __habitLastDoneForTest(name: string): string | null {
  const habit = getStoredHabits().find((h) => h.name.toLowerCase() === String(name).toLowerCase());
  return habit ? habit.lastDone : null;
}
