/**
 * Voice "what timezone am I in" or "current timezone".
 * Local only, from system Intl.
 */

export function isTimezoneNameRequest(lower: string): boolean {
  const said = lower.replace(/[.!?]+$/, '').trim().replace(/^kevo[\s,]+/, '');
  return /^(?:what timezone am i in|what is my timezone|current timezone|what zone am i in)$/.test(said);
}

export function spokenTimezoneName(now = new Date()): string {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return zone ? `You are in the ${zone} timezone.` : 'I cannot determine your timezone.';
  } catch {
    return 'I cannot determine your timezone.';
  }
}
