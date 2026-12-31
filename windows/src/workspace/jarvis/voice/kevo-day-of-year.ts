/**
 * Voice "what day of the year is it" or "day number of the year".
 * Local only, based on system date.
 */

export function isDayOfYearRequest(lower: string): boolean {
  const said = lower.replace(/[.!?]+$/, '').trim().replace(/^kevo[\s,]+/, '');
  return /^(?:what day of the year is it|day of the year|what is the day number|day number of the year)$/.test(said);
}

export function dayOfYear(date = new Date()): number {
  const start = new Date(date.getFullYear(), 0, 0);
  const diff = date.getTime() - start.getTime();
  return Math.floor(diff / (1000 * 60 * 60 * 24));
}

export function spokenDayOfYear(date = new Date()): string {
  const n = dayOfYear(date);
  return `It is day ${n} of the year.`;
}
