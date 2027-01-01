/**
 * Voice "what is next on my calendar" or "next appointment".
 * Uses existing reminders as the calendar store for this path. Local only.
 */

import { listReminders } from './jarvis-schedule';

export function isNextEventRequest(lower: string): boolean {
  const said = lower.replace(/[.!?]+$/, '').trim().replace(/^kevo[\s,]+/, '');
  return /^(?:what is next on my calendar|next on my calendar|next appointment|what's next on the calendar)$/.test(said);
}

export async function spokenNextEvent(): Promise<string> {
  const reminders = await listReminders();
  const future = reminders
    .filter(r => r.when > Date.now())
    .sort((a, b) => a.when - b.when);
  if (future.length === 0) return 'No upcoming events.';
  const next = future[0];
  const when = new Date(next.when);
  const time = when.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return `Next is ${next.label || 'event'} at ${time}.`;
}
