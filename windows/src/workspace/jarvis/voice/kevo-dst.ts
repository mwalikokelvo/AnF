/**
 * Voice "is it daylight saving time" or "are we on daylight saving".
 * Local only, based on system timezone offset comparison with January.
 */

export function isDstRequest(lower: string): boolean {
  const said = lower.replace(/[.!?]+$/, '').trim().replace(/^kevo[\s,]+/, '');
  return /^(?:is it daylight saving(?: time)?|are we (?:on|in) daylight saving(?: time)?|is (?:it |this )?dst|daylight saving(?: time)? check)$/.test(said);
}

/** True when the local offset is not the standard (January) offset. */
export function isDaylightSaving(date = new Date()): boolean {
  const jan = new Date(date.getFullYear(), 0, 1);
  const jul = new Date(date.getFullYear(), 6, 1);
  const std = Math.max(jan.getTimezoneOffset(), jul.getTimezoneOffset());
  return date.getTimezoneOffset() < std;
}

export function spokenDst(date = new Date()): string {
  return isDaylightSaving(date)
    ? 'Yes, it is daylight saving time.'
    : 'No, it is not daylight saving time.';
}
