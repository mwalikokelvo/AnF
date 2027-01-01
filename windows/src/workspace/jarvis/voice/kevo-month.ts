/**
 * Voice "what month is it" or "current month".
 * Local only, based on system date.
 */

export function isMonthRequest(lower: string): boolean {
  const said = lower.replace(/[.!?]+$/, '').trim().replace(/^kevo[\s,]+/, '');
  return /^(?:what month is it|current month|what is the month)$/.test(said);
}

export function spokenMonth(date = new Date()): string {
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return `It is ${months[date.getMonth()]}.`;
}
