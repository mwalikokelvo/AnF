/**
 * Kevo How Long Until — compute time remaining until a named event or date.
 * Supports "Christmas", "New Year", "tomorrow", or ISO dates.
 * Offline. Inspired by assistant "how long until" queries.
 */

const EVENTS: Record<string, (now: Date) => Date> = {
  christmas: (now) => new Date(now.getFullYear(), 11, 25),
  'new year': (now) => new Date(now.getFullYear() + 1, 0, 1),
  halloween: (now) => new Date(now.getFullYear(), 9, 31),
  tomorrow: (now) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1),
};

export function howLongUntil(query: string, now = new Date()): string {
  const lower = query.toLowerCase().trim();
  let target: Date | null = null;

  for (const [name, maker] of Object.entries(EVENTS)) {
    if (lower.includes(name)) {
      target = maker(now);
      if (target.getTime() < now.getTime()) {
        // Next year for annual events
        if (name === 'christmas') target = new Date(now.getFullYear() + 1, 11, 25);
        else if (name === 'halloween') target = new Date(now.getFullYear() + 1, 9, 31);
      }
      break;
    }
  }

  if (!target) {
    const iso = lower.match(/\d{4}-\d{2}-\d{2}/);
    if (iso) target = new Date(iso[0]);
  }

  if (!target || isNaN(target.getTime())) {
    return 'I could not understand the date. Try "Christmas" or a date like 2027-01-01.';
  }

  const ms = target.getTime() - now.getTime();
  if (ms <= 0) return 'That moment has already passed.';

  const days = Math.floor(ms / (1000 * 60 * 60 * 24));
  const hours = Math.floor((ms % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  return `About ${days} day${days !== 1 ? 's' : ''} and ${hours} hour${hours !== 1 ? 's' : ''} until then.`;
}
