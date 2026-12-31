/**
 * Voice "what season is it" or "what is the current season".
 * Based on northern hemisphere month; local only.
 */

export function isSeasonRequest(lower: string): boolean {
  const said = lower.replace(/[.!?]+$/, '').trim().replace(/^kevo[\s,]+/, '');
  return /^(?:what(?:'s| is) the )?(?:current )?season(?: is it| now)?$/.test(said);
}

export function currentSeason(now: Date = new Date()): string {
  const month = now.getMonth(); // 0-11
  if (month >= 2 && month <= 4) return 'spring';
  if (month >= 5 && month <= 7) return 'summer';
  if (month >= 8 && month <= 10) return 'autumn';
  return 'winter';
}

export function spokenSeason(now: Date = new Date()): string {
  const s = currentSeason(now);
  return `It is ${s}.`;
}
