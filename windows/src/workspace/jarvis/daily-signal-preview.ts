/**
 * Daily Signal preview adapter: the one real local data slice wired into
 * the Kevo command desk. Open reminders (jarvis-schedule) and open
 * to-do items (kevo-todo-list) already on this device become structured
 * items for the pure core in shared/domain/daily-signal. Preview only:
 * nothing is sent, scheduled, or fetched, and no mail/calendar/room
 * sync is implied — those adapters do not exist yet and are not faked.
 * A field the local record does not carry (a to-do has no deadline or
 * owner) stays absent, so the core renders "Not specified".
 */

import { buildDailySignal, type DailySignal, type SignalItem } from '../../../../shared/domain/daily-signal';
import type { KevoReminder } from './voice/jarvis-schedule';
import type { TodoItem } from './voice/kevo-todo-list';

/**
 * A stored epoch as ISO with this device's explicit offset, so the core
 * can sort it without ever guessing a timezone, and the user reads the
 * local time the reminder was set for.
 */
export function isoWithLocalOffset(epochMs: number): string | undefined {
  const d = new Date(epochMs);
  if (!Number.isFinite(epochMs) || Number.isNaN(d.getTime())) return undefined;
  const pad = (n: number) => String(n).padStart(2, '0');
  const offsetMinutes = -d.getTimezoneOffset();
  const sign = offsetMinutes < 0 ? '-' : '+';
  const abs = Math.abs(offsetMinutes);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
    + `T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
    + `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

export function localSignalItems(
  reminders: KevoReminder[],
  todos: TodoItem[],
  nowMs = Date.now(),
): SignalItem[] {
  const items: SignalItem[] = [];
  for (const r of reminders) {
    if (r.fired) continue;
    const base = Number.isFinite(r.trigger_at) && r.trigger_at < nowMs ? 'overdue' : 'open';
    items.push({
      kind: 'action',
      title: r.message,
      deadline: isoWithLocalOffset(r.trigger_at),
      status: r.recurring ? `${base}, recurring ${r.recurring}` : base,
      sourceLabel: 'Kevo reminders',
      sourceId: `reminder:${r.id}`,
    });
  }
  for (const t of todos) {
    if (t.done) continue;
    items.push({
      kind: 'action',
      title: t.task,
      status: 'open',
      sourceLabel: 'Kevo to-do list',
      sourceId: `todo:${t.id}`,
    });
  }
  return items;
}

/**
 * The desk preview. `errors` names local sources that could not be read,
 * so a partial brief says so instead of looking complete.
 */
export function buildLocalDailySignalPreview(
  reminders: KevoReminder[],
  todos: TodoItem[],
  errors: string[] = [],
  nowMs = Date.now(),
): DailySignal {
  return buildDailySignal(localSignalItems(reminders, todos, nowMs), {
    preview: true,
    errors,
    coverage: {
      scanned: reminders.length + todos.length,
      sources: Math.max(0, 2 - errors.length),
      // A source that failed or came back stale may be missing items,
      // so "truncated: no" is only claimed on a clean read of both.
      truncated: errors.length > 0,
      window: 'open reminders and to-do items on this device',
    },
  });
}
