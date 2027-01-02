/**
 * Voice "how many days left in the year" or "days remaining in the year".
 * Local only, based on system date.
 */

export function isDaysLeftInYearRequest(lower: string): boolean {
  const said = lower.replace(/[.!?]+$/, '').trim().replace(/^kevo[\s,]+/, '');
  return /^(?:how many days (?:left|remaining) in (?:the |this )?year|days (?:left|remaining) in (?:the |this )?year|how many days until (?:the )?end of (?:the |this )?year)$/.test(said);
}

/** Days remaining after today (not including today). 0 on Dec 31. */
export function daysLeftInYear(date = new Date()): number {
  const year = date.getFullYear();
  const end = new Date(year, 11, 31);
  const startOfToday = new Date(year, date.getMonth(), date.getDate());
  const diff = end.getTime() - startOfToday.getTime();
  return Math.max(0, Math.floor(diff / (1000 * 60 * 60 * 24)));
}

export function spokenDaysLeftInYear(date = new Date()): string {
  const n = daysLeftInYear(date);
  if (n === 0) return 'There are no days left in the year. It is the last day.';
  if (n === 1) return 'There is 1 day left in the year.';
  return `There are ${n} days left in the year.`;
}
