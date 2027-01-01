/**
 * Voice "how many days in this month" or "days in the current month".
 * Local only, based on system date.
 */

export function isDaysInMonthRequest(lower: string): boolean {
  const said = lower.replace(/[.!?]+$/, '').trim().replace(/^kevo[\s,]+/, '');
  return /^(?:how many days in this month|days in the current month|how many days does this month have)$/.test(said);
}

export function spokenDaysInMonth(date = new Date()): string {
  const year = date.getFullYear();
  const month = date.getMonth();
  const days = new Date(year, month + 1, 0).getDate();
  return `This month has ${days} days.`;
}
