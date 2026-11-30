/**
 * Kevo Date Math: "how many days until Christmas", "what day is it in 10 days".
 * Pure local calculation, no network.
 * Complements existing time/date commands.
 */

export function daysUntil(target: Date, from: Date = new Date()): number {
  const ms = target.setHours(0, 0, 0, 0) - from.setHours(0, 0, 0, 0);
  return Math.round(ms / 86400000);
}

export function parseDaysUntil(query: string): string | null {
  const lower = query.toLowerCase().trim();
  const m = /(?:how many |how long |days? until |until )(.+)/.exec(lower);
  if (!m) return null;
  const target = m[1].replace(/[?.!]/g, '').trim();
  if (target.includes('christmas')) return 'Christmas';
  if (target.includes('new year')) return 'New Year';
  return target;
}

export function answerDaysUntil(targetName: string, now: Date = new Date()): string {
  let target: Date | null = null;
  const year = now.getFullYear();
  if (targetName.toLowerCase().includes('christmas')) {
    target = new Date(year, 11, 25);
    if (target < now) target = new Date(year + 1, 11, 25);
  } else if (targetName.toLowerCase().includes('new year')) {
    target = new Date(year + 1, 0, 1);
  }
  if (!target) return `I don't know the date for "${targetName}". Try "Christmas" or "New Year".`;
  const days = daysUntil(target, new Date(now));
  if (days === 0) return `Today is ${targetName}.`;
  if (days === 1) return `Tomorrow is ${targetName}.`;
  return `There are ${days} days until ${targetName}.`;
}
