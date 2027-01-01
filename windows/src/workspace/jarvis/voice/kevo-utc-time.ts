/**
 * Voice "what time is it in UTC" or "UTC time" reports the current UTC time.
 * Local only.
 */

export function isUtcTimeRequest(lower: string): boolean {
  const said = lower.replace(/[.!?]+$/, '').trim().replace(/^kevo[\s,]+/, '');
  return /^(?:what(?:'s| is) the |whats the )?(?:current )?time(?: is it)? in utc$/.test(said) ||
         /^(?:utc time|time in utc)$/.test(said) ||
         /^what time is it in utc$/.test(said);
}

export function spokenUtcTime(date: Date = new Date()): string {
  const hours = date.getUTCHours().toString().padStart(2, '0');
  const minutes = date.getUTCMinutes().toString().padStart(2, '0');
  return `It is ${hours}:${minutes} UTC.`;
}
