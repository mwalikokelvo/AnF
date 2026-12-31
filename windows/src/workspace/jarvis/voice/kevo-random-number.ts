/**
 * Voice "give me a random number between 1 and 10" or "random number from 5 to 20".
 * Local only, no network.
 */

export function parseRandomNumberRequest(lower: string): { min: number; max: number } | null {
  const said = lower.replace(/[.!?]+$/, '').trim().replace(/^kevo[\s,]+/, '');
  const m = /^(?:give me |tell me )?(?:a )?random number(?: between| from)?\s+(\d+)\s+(?:and|to)\s+(\d+)$/.exec(said);
  if (!m) return null;
  const min = parseInt(m[1], 10);
  const max = parseInt(m[2], 10);
  if (isNaN(min) || isNaN(max) || min > max) return null;
  return { min, max };
}

export function randomNumberInRange(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function spokenRandomNumber(min: number, max: number): string {
  const n = randomNumberInRange(min, max);
  return `Here is a random number between ${min} and ${max}: ${n}.`;
}
