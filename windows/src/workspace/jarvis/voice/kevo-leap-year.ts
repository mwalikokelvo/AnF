/**
 * Voice "is this a leap year" or "is the year a leap year".
 * Local only, based on system date.
 */

export function isLeapYearRequest(lower: string): boolean {
  const said = lower.replace(/[.!?]+$/, '').trim().replace(/^kevo[\s,]+/, '');
  return /^(?:is this a leap year|is the year a leap year|is it a leap year|leap year check)$/.test(said);
}

export function isLeapYear(year = new Date().getFullYear()): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function spokenLeapYear(year = new Date().getFullYear()): string {
  return isLeapYear(year) ? `Yes, ${year} is a leap year.` : `No, ${year} is not a leap year.`;
}
