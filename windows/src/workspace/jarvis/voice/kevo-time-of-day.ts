/**
 * Voice "what time of day is it" or "is it morning".
 * Local only, based on system hour.
 */

export function isTimeOfDayRequest(lower: string): boolean {
  const said = lower.replace(/[.!?]+$/, '').trim().replace(/^kevo[\s,]+/, '');
  return /^(?:what time of day is it|is it morning|is it afternoon|is it evening|is it night|current time of day)$/.test(said);
}

export function spokenTimeOfDay(date = new Date()): string {
  const hour = date.getHours();
  let period = 'night';
  if (hour >= 5 && hour < 12) period = 'morning';
  else if (hour >= 12 && hour < 17) period = 'afternoon';
  else if (hour >= 17 && hour < 21) period = 'evening';
  return `It is ${period}.`;
}
