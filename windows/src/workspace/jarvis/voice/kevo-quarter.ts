/**
 * Voice "what quarter is it" or "current quarter".
 * Local only, based on system date.
 */

export function isQuarterRequest(lower: string): boolean {
  const said = lower.replace(/[.!?]+$/, '').trim().replace(/^kevo[\s,]+/, '');
  return /^(?:what quarter is it|current quarter|what is the current quarter|quarter of the year)$/.test(said);
}

export function quarter(date = new Date()): number {
  return Math.floor(date.getMonth() / 3) + 1;
}

export function spokenQuarter(date = new Date()): string {
  const q = quarter(date);
  return `It is the ${q}${q === 1 ? 'st' : q === 2 ? 'nd' : q === 3 ? 'rd' : 'th'} quarter.`;
}
