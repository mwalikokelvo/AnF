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
  | { action: 'set'; time: string; label?: string; daily: boolean; tomorrow?: boolean }
  | { action: 'list' }
  | { action: 'cancel'; query: string };

export const ALARM_PREFIX = 'Alarm: ';

// A clock time in digits or words: "6:30 AM", "six thirty", "seven o'clock".
const CLOCK_TIME = String.raw`(?:\d{1,2}(?::\d{2})?\s*(?:am|pm)?|noon|midnight|(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?:\s+(?:oh\s+)?(?:five|ten|fifteen|twenty|thirty|forty|fifty)(?:\s+five)?|\s+o'clock)?(?:\s*(?:am|pm))?)`;

/** Splits "wake me at 7 AM" / "7 AM to call Mom" into a time and a label. */
function extractTimeAndLabel(rest: string): { time: string; label?: string } | null {
  const text = rest.trim();
  if (!text) return null;
  if (parseTimeOfDay(text)) return { time: text };
  const trailingTime = new RegExp(String.raw`^(.+?)\s+(?:at\s+)?(${CLOCK_TIME})$`, 'i').exec(text);
  if (trailingTime && parseTimeOfDay(trailingTime[2])) {
    const label = trailingTime[1].replace(/^(?:to|for)\s+/i, '').trim();
    return { time: trailingTime[2], label: label || undefined };
  }
  const leadingTime = new RegExp(String.raw`^(${CLOCK_TIME})(?:\s+to\s+(.+))?$`, 'i').exec(text);
  if (leadingTime && parseTimeOfDay(leadingTime[1])) {
    return { time: leadingTime[1], label: leadingTime[2]?.trim() || undefined };
  }
  return null;
}

/**
 * "… every day" / "… every morning" is a daily alarm and "… tomorrow" is
 * tomorrow's, wherever they sit: "wake me at 5 AM every day", "set an alarm
 * for 6:30 AM tomorrow", "wake me tomorrow at 5". Without this the words were
 * read as part of the time, the parse failed, and the request fell to the
 * model — or worse, a same-day alarm was set for a tomorrow request.
 */
function stripWhen(rest: string): { rest: string; daily: boolean; tomorrow: boolean } {
  let text = rest.trim();
  let daily = false;
  let tomorrow = false;
  if (/\s+(?:every day|every morning|daily)$/i.test(text)) {
    daily = true;
    text = text.replace(/\s+(?:every day|every morning|daily)$/i, '');
  }
  if (/\s+tomorrow(?: morning)?$/i.test(text)) {
    tomorrow = true;
    text = text.replace(/\s+tomorrow(?: morning)?$/i, '');
  }
  if (/^tomorrow(?: morning)?\s+(?:at\s+)?/i.test(text)) {
    tomorrow = true;
    text = text.replace(/^tomorrow(?: morning)?\s+(?:at\s+)?/i, '');
  }
  // Leading daily words too: "wake me every day at 5", "set an alarm every
  // day for 6". Left in, "every day" became the alarm's label and the alarm
  // was one-off instead of daily.
  if (/^(?:every day|every morning|daily)\s+(?:at\s+|for\s+)?/i.test(text)) {
    daily = true;
    text = text.replace(/^(?:every day|every morning|daily)\s+(?:at\s+|for\s+)?/i, '');
  }
  return { rest: text.trim(), daily, tomorrow };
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
    const when = stripWhen(wakeMatch[1]);
    const parts = extractTimeAndLabel(when.rest);
    if (!parts) return null;
    return {
      action: 'set',
      time: parts.time,
      label: parts.label || 'Wake up',
      daily: when.daily,
      ...(when.tomorrow && !when.daily ? { tomorrow: true } : {}),
    };
  }

  const alarmMatch =
    /^(?:set|create|add)(?: an?)? alarm(?: for)? (.+)$/.exec(said)
    || /^alarm (?:at|for) (.+)$/.exec(said);
  if (alarmMatch) {
    const when = stripWhen(alarmMatch[1]);
    const parts = extractTimeAndLabel(when.rest);
    if (!parts) return null;
    return {
      action: 'set',
      time: parts.time,
      label: parts.label,
      daily: when.daily,
      ...(when.tomorrow && !when.daily ? { tomorrow: true } : {}),
    };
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

/**
 * Goodnight's alarm line: only the first alarm that rings tomorrow (the next calendar day), never the whole list.
 * A daily alarm counts when its next ring is tomorrow. (Kelvin approved Dec 13, 2026.)
 */
export async function firstAlarmTomorrow(now = new Date()): Promise<string> {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2).getTime();
  const tomorrow = (await getAlarms()).filter((a) => a.trigger_at >= start && a.trigger_at < end).sort((a, b) => a.trigger_at - b.trigger_at);
  if (!tomorrow.length) return 'No alarm set for tomorrow.';
  const first = new Date(tomorrow[0].trigger_at);
  const label = tomorrow[0].message.slice(ALARM_PREFIX.length);
  const extra = label.includes(' — ') ? ` (${label.slice(label.indexOf(' — ') + 3)})` : '';
  return `Your first alarm tomorrow is at ${formatTimeOfDay(first.getHours(), first.getMinutes())}${extra}.`;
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
  tomorrow = false,
): Promise<{ ok: boolean; speech: string; reminder?: KevoReminder }> {
  const parsed = parseTimeOfDay(timeStr);
  if (!parsed) {
    return { ok: false, speech: `I could not understand the time "${timeStr}", sir. Try something like "wake me at 7 AM".` };
  }
  // "tomorrow" means tomorrow's date even when the time is still ahead today;
  // the next-occurrence rule alone would ring today.
  const base = tomorrow ? new Date(fromDate.getTime() + 24 * 60 * 60 * 1000) : fromDate;
  if (tomorrow) base.setHours(0, 0, 0, 0);
  const triggerAt = calculateNextDailyOccurrence(parsed.hours, parsed.minutes, base);
  const timeLabel = formatTimeOfDay(parsed.hours, parsed.minutes);
  const message = `${ALARM_PREFIX}${timeLabel}${label ? ` — ${label}` : ''}`;
  const reminder = await createReminder(message, triggerAt, daily ? 'daily' : undefined);
  return {
    ok: true,
    speech: `Alarm set for ${timeLabel}${tomorrow && !daily ? ' tomorrow' : ''}${label ? ` (${label})` : ''}${daily ? ', every day' : ''}, sir.`,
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
