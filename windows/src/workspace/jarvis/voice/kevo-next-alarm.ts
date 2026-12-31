/**
 * Spoken next alarm: "when is my next alarm", "what is the next alarm".
 * Uses existing getAlarms. Local only, read-only.
 */

import { getAlarms } from "./kevo-alarm";

export function isNextAlarmRequest(lower: string): boolean {
  const said = lower.replace(/[.!?]+$/, '').trim();
  return /^(?:when is my next alarm|what is the next alarm|next alarm|what'?s my next alarm)$/.test(said);
}

export async function nextAlarmReply(): Promise<string> {
  const alarms = await getAlarms();
  const now = Date.now();
  const upcoming = alarms.filter(a => a.trigger_at > now).sort((a, b) => a.trigger_at - b.trigger_at);
  if (!upcoming.length) return 'You have no alarms.';
  const next = upcoming[0];
  const when = new Date(next.trigger_at);
  const label = next.message.replace(/^Alarm:\s*/, '').split(' — ')[0] || '';
  const time = when.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return label ? `Your next alarm is at ${time} (${label}).` : `Your next alarm is at ${time}.`;
}
