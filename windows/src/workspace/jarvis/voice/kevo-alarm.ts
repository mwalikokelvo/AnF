/**
 * Kevo alarms: a thin wrapper over the existing reminder system
 * (`jarvis-schedule.ts`). An alarm is a reminder whose message starts
 * with "Alarm: ", so it persists in the same store (Tauri schedule
 * store in the app, localStorage fallback) and fires through the same
 * `checkDueReminders` path — no second scheduler, no in-memory-only
 * list. (The `grok/kevo-weather-alarm-habit` branch kept alarms in a
 * module-local array that vanished on reload and never fired; that
 * version is not used.)
 *
 * Phrases: "wake me at 7 AM", "set an alarm for 7:30 AM",
 * "set an alarm for 7 AM every day", "what alarms do I have",
 * "cancel my 7 AM alarm", "cancel all alarms".
 */

import {
  createReminder,
  listReminders,
  cancelReminder,
  parseTimeOfDay,
  calculateNextDailyOccurrence,
  formatTimeOfDay,
  type KevoReminder,
} from './jarvis-schedule';
import { bareRequest } from './kevo-fun';

export type AlarmRequest =
  | { action: 'set'; time: string; label?: string; daily: boolean }
  | { action: 'list' }
  | { action: 'cancel'; query: string };

export const ALARM_PREFIX = 'Alarm: ';

/** Splits "wake me at 7 AM" / "7 AM to call Mom" into a time and a label. */
function extractTimeAndLabel(rest: string): { time: string; label?: string } | null {
  const text = rest.trim();
  if (!text) return null;
  if (parseTimeOfDay(text)) return { time: text };
  const trailingTime = /^(.+?)\s+(?:at\s+)?(\d{1,2}(?::\d{2})?\s*(?:am|pm)?|noon|midnight)$/i.exec(text);
  if (trailingTime && parseTimeOfDay(trailingTime[2])) {
    const label = trailingTime[1].replace(/^(?:to|for)\s+/i, '').trim();
    return { time: trailingTime[2], label: label || undefined };
  }
  const leadingTime = /^(\d{1,2}(?::\d{2})?\s*(?:am|pm)?|noon|midnight)(?:\s+to\s+(.+))?$/i.exec(text);
  if (leadingTime && parseTimeOfDay(leadingTime[1])) {
    return { time: leadingTime[1], label: leadingTime[2]?.trim() || undefined };
  }
  return null;
}

export function parseAlarmRequest(lower: string): AlarmRequest | null {
  const said = bareRequest(lower).toLowerCase();

  if (/^(?:cancel|clear|delete|remove|turn off)(?: the| my)? all alarms?$/.test(said)) {
    return { action: 'cancel', query: 'all' };
  }
  const cancelMatch =
    /^(?:cancel|clear|delete|remove|turn off)(?: the| my)? (.+?) alarms?$/.exec(said)
    || /^(?:cancel|clear|delete|remove|turn off)(?: the| my)? alarms?(?: for| at)? ?(.+)?$/.exec(said);
  if (cancelMatch) {
    const query = (cancelMatch[1] || '').trim().replace(/^(?:the|my)(?:\s+|$)/i, '').replace(/[.!?]+$/, '').trim();
    return { action: 'cancel', query: query || 'all' };
  }

  if (
    /^(?:what alarms do i have|do i have any alarms|what(?:'s| is) my alarm|list(?: my| the)? alarms?|show(?: my| the)? alarms?|check(?: my| the)? alarms?)$/.test(said)
  ) {
    return { action: 'list' };
  }

  const wakeMatch = /^wake me(?: up)?(?: at)? (.+)$/.exec(said);
  if (wakeMatch) {
    const parts = extractTimeAndLabel(wakeMatch[1]);
    if (!parts) return null;
    return { action: 'set', time: parts.time, label: parts.label || 'Wake up', daily: false };
  }

  const alarmMatch =
    /^(?:set|create|add)(?: an?)? alarm(?: for)? (.+)$/.exec(said)
    || /^alarm (?:at|for) (.+)$/.exec(said);
  if (alarmMatch) {
    let rest = alarmMatch[1].trim();
    let daily = false;
    if (/\s+(?:every day|daily)$/i.test(rest)) {
      daily = true;
      rest = rest.replace(/\s+(?:every day|daily)$/i, '');
    }
    const parts = extractTimeAndLabel(rest);
    if (!parts) return null;
    return { action: 'set', time: parts.time, label: parts.label, daily };
  }

  return null;
}

export function isAlarmReminder(reminder: KevoReminder): boolean {
  return reminder.message.startsWith(ALARM_PREFIX);
}

export async function getAlarms(): Promise<KevoReminder[]> {
  const reminders = await listReminders();
  return reminders.filter(isAlarmReminder);
}

export function formatAlarms(alarms: KevoReminder[]): string {
  if (alarms.length === 0) return 'You have no alarms set, sir.';
  const parts = alarms.map((a) => {
    const label = a.message.slice(ALARM_PREFIX.length);
    const when = a.recurring === 'daily' ? `${label} (every day)` : label;
    return when;
  });
  return `You have ${alarms.length} alarm${alarms.length === 1 ? '' : 's'}: ${parts.join(', ')}, sir.`;
}

export async function listAlarms(): Promise<string> {
  return formatAlarms(await getAlarms());
}

/**
 * Sets an alarm for the next occurrence of `timeStr` ("7 AM", "7:30 PM",
 * "noon"). `fromDate` is the clock the next occurrence is computed
 * from — real now in production, injectable in tests.
 */
export async function setAlarm(
  timeStr: string,
  label?: string,
  daily = false,
  fromDate = new Date(),
): Promise<{ ok: boolean; speech: string; reminder?: KevoReminder }> {
  const parsed = parseTimeOfDay(timeStr);
  if (!parsed) {
    return { ok: false, speech: `I could not understand the time "${timeStr}", sir. Try something like "wake me at 7 AM".` };
  }
  const triggerAt = calculateNextDailyOccurrence(parsed.hours, parsed.minutes, fromDate);
  const timeLabel = formatTimeOfDay(parsed.hours, parsed.minutes);
  const message = `${ALARM_PREFIX}${timeLabel}${label ? ` — ${label}` : ''}`;
  const reminder = await createReminder(message, triggerAt, daily ? 'daily' : undefined);
  return {
    ok: true,
    speech: `Alarm set for ${timeLabel}${label ? ` (${label})` : ''}${daily ? ', every day' : ''}, sir.`,
    reminder,
  };
}

export async function cancelAlarm(query: string): Promise<{ ok: boolean; speech: string; count: number }> {
  const alarms = await getAlarms();
  const q = query.trim().toLowerCase();
  if (alarms.length === 0) {
    return { ok: false, speech: 'You have no alarms set, sir.', count: 0 };
  }
  const targets = !q || q === 'all' || q === 'everything'
    ? alarms
    : alarms.filter((a) => {
        const msg = a.message.toLowerCase();
        if (msg.includes(q)) return true;
        // "cancel my 7 am alarm": the stored label is "7:00 AM".
        const parsed = parseTimeOfDay(q);
        if (!parsed) return false;
        return msg.includes(formatTimeOfDay(parsed.hours, parsed.minutes).toLowerCase());
      });
  if (targets.length === 0) {
    return { ok: false, speech: `I could not find an alarm matching ${query}, sir.`, count: 0 };
  }
  for (const alarm of targets) {
    await cancelReminder(alarm.id);
  }
  return {
    ok: true,
    speech: targets.length === alarms.length
      ? 'All alarms cancelled, sir.'
      : `Cancelled ${targets.length === 1 ? 'the' : targets.length} alarm${targets.length === 1 ? '' : 's'}, sir.`,
    count: targets.length,
  };
}
