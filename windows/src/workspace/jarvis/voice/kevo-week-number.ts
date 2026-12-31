/**
 * Voice "what week of the year is it" or "week number".
 * Local only, based on system date. ISO week number.
 */

export function isWeekNumberRequest(lower: string): boolean {
  const said = lower.replace(/[.!?]+$/, '').trim().replace(/^kevo[\s,]+/, '');
  return /^(?:what week of the year is it|week of the year|what is the week number|week number)$/.test(said);
}

export function weekNumber(date = new Date()): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
}

export function spokenWeekNumber(date = new Date()): string {
  const n = weekNumber(date);
  return `It is week ${n} of the year.`;
}
