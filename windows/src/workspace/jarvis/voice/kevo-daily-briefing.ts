/** Daily briefing aggregator: time, weather snippet, open reminders, reading nudge. */

export interface BriefingParts {
  time: string;
  weather?: string;
  reminders: string[];
  readingNudge?: string;
}

/** Compose a short spoken daily briefing. */
export function composeBriefing(parts: BriefingParts): string {
  const bits = [`Good day. It is ${parts.time}.`];
  if (parts.weather) bits.push(parts.weather);
  if (parts.reminders.length) bits.push(`You have ${parts.reminders.length} reminder${parts.reminders.length > 1 ? 's' : ''}: ${parts.reminders.slice(0, 3).join(', ')}.`);
  if (parts.readingNudge) bits.push(parts.readingNudge);
  return bits.join(' ');
}
