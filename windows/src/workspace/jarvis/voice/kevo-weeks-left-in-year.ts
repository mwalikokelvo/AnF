/**
 * Voice "how many weeks left in the year" or "weeks remaining in the year".
 * Local only, based on system date. Uses whole weeks remaining after the current ISO week.
 */

export function isWeeksLeftInYearRequest(lower: string): boolean {
  const said = lower.replace(/[.!?]+$/, '').trim().replace(/^kevo[\s,]+/, '');
  return /^(?:how many weeks (?:left|remaining) in (?:the |this )?year|weeks (?:left|remaining) in (?:the |this )?year)$/.test(said);
}

function isoWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
}

/** Approximate whole weeks left after the current week (52 or 53 total). */
export function weeksLeftInYear(date = new Date()): number {
  const week = isoWeekNumber(date);
  const year = date.getFullYear();
  // Dec 28 is always in the last ISO week of the year
  const lastWeek = isoWeekNumber(new Date(year, 11, 28));
  return Math.max(0, lastWeek - week);
}

export function spokenWeeksLeftInYear(date = new Date()): string {
  const n = weeksLeftInYear(date);
  if (n === 0) return 'There are no weeks left in the year. This is the last week.';
  if (n === 1) return 'There is 1 week left in the year.';
  return `There are ${n} weeks left in the year.`;
}
