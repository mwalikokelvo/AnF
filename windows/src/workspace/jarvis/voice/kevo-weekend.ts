/**
 * Voice "is it the weekend" or "is today a weekend".
 * Local only, based on system date.
 */

export function isWeekendRequest(lower: string): boolean {
  const said = lower.replace(/[.!?]+$/, '').trim().replace(/^kevo[\s,]+/, '');
  return /^(?:is it the weekend|is today a weekend|is it a weekend|is today the weekend)$/.test(said);
}

export function isWeekend(date = new Date()): boolean {
  const day = date.getDay();
  return day === 0 || day === 6;
}

export function spokenWeekend(date = new Date()): string {
  return isWeekend(date) ? 'Yes, it is the weekend.' : 'No, it is a weekday.';
}
