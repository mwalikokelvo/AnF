/**
 * Kevo Days / date math: "how many days until Christmas?", "what day is it
 * in 10 days?". Canonical pick: `kevo-how-long.ts` from
 * `grok/kevo-new-capabilities` (audit #21) — the richest of the three
 * competing implementations — merged with the calendar-day counting of
 * `kevo-days.ts` from `grok/kevo-weather-news-days` and fixed: the pick
 * counted raw milliseconds (time-of-day skew) and `kevo-days.ts` mutated
 * the Dates it was handed. Here all counting is local-midnight calendar
 * days, and inputs are never mutated.
 *
 * No invented dates: fixed-date holidays are real calendar dates, and the
 * two computed ones use real algorithms — Thanksgiving is the fourth
 * Thursday of November, Easter is the Anonymous Gregorian computus.
 * Anything else named ("my birthday", "the wedding") is refused honestly
 * instead of guessed.
 */

export interface DaysTarget {
  target: Date;
  label: string;
}

const MONTHS: Record<string, number> = {
  january: 0, jan: 0,
  february: 1, feb: 1,
  march: 2, mar: 2,
  april: 3, apr: 3,
  may: 4,
  june: 5, jun: 5,
  july: 6, jul: 6,
  august: 7, aug: 7,
  september: 8, sep: 8, sept: 8,
  october: 9, oct: 9,
  november: 10, nov: 10,
  december: 11, dec: 11,
};

const KNOWN_LIST = 'Christmas, New Year\u2019s Day, Valentine\u2019s Day, St. Patrick\u2019s Day, Easter, Independence Day, Thanksgiving, Halloween, or a date like March 15, 2027';

function atLocalMidnight(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Whole calendar days from `from` to `target` (local dates, inputs untouched). */
export function daysBetween(target: Date, from: Date = new Date()): number {
  const ms = atLocalMidnight(target).getTime() - atLocalMidnight(from).getTime();
  return Math.round(ms / 86400000);
}

/** Easter Sunday for a year: Anonymous Gregorian computus (Meeus/Jones/Butcher). */
export function easterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

/** Thanksgiving (US): the fourth Thursday of November. */
export function thanksgiving(year: number): Date {
  const first = new Date(year, 10, 1);
  const offset = (4 - first.getDay() + 7) % 7; // days to the first Thursday
  return new Date(year, 10, 1 + offset + 21);
}

/** Next occurrence of a fixed month/day on or after `from` (this year, else next). */
function nextFixed(month: number, day: number, from: Date): Date {
  const thisYear = new Date(from.getFullYear(), month, day);
  return atLocalMidnight(thisYear).getTime() >= atLocalMidnight(from).getTime()
    ? thisYear
    : new Date(from.getFullYear() + 1, month, day);
}

function parseMonthNameDate(text: string, from: Date): DaysTarget | null {
  // "march 15", "15 march", "march 15, 2027", "dec 25"
  const m = /(?:(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\s+(\d{1,2})(?:\s*,?\s*(\d{4}))?|(\d{1,2})\s+(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)(?:\s*,?\s*(\d{4}))?)/i.exec(text);
  if (!m) return null;
  const monthName = (m[1] ?? m[5] ?? '').toLowerCase();
  const month = MONTHS[monthName];
  const day = Number(m[2] ?? m[4]);
  const year = Number(m[3] ?? m[6] ?? NaN);
  if (month === undefined || day < 1 || day > 31) return null;
  const candidate = new Date(Number.isNaN(year) ? from.getFullYear() : year, month, day);
  // Reject impossible dates (February 30 rolls over into March).
  if (candidate.getMonth() !== month || candidate.getDate() !== day) return null;
  if (Number.isNaN(year) && atLocalMidnight(candidate).getTime() < atLocalMidnight(from).getTime()) {
    candidate.setFullYear(from.getFullYear() + 1);
  }
  return { target: candidate, label: formatShortDate(candidate) };
}

export function formatLongDate(d: Date): string {
  return d.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}

function formatShortDate(d: Date): string {
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}

/**
 * Resolves the target of a days-until query ("christmas", "2027-01-01",
 * "march 15", "easter", "tomorrow"), or null when the query names no date
 * this module knows. Never invents a date for an unknown named event.
 */
export function parseDaysTarget(query: string, now: Date = new Date()): DaysTarget | null {
  const lower = String(query || '').toLowerCase().trim();
  if (!lower) return null;
  const from = new Date(now);

  if (lower.includes('tomorrow')) {
    const target = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 1);
    return { target, label: formatLongDate(target) };
  }
  if (lower.includes('today')) return { target: atLocalMidnight(from), label: formatLongDate(atLocalMidnight(from)) };

  const fixed: Array<[string, number, number, string]> = [
    // New Year's Eve before New Year: "new year's eve" contains "new year".
    ['new year\u2019s eve', 11, 31, 'New Year\u2019s Eve'],
    ['new years eve', 11, 31, 'New Year\u2019s Eve'],
    ['new year', 0, 1, 'New Year\u2019s Day'],
    ['valentine', 1, 14, 'Valentine\u2019s Day'],
    ['st patrick', 2, 17, 'St. Patrick\u2019s Day'],
    ['independence day', 6, 4, 'Independence Day'],
    ['july 4th', 6, 4, 'Independence Day'],
    ['4th of july', 6, 4, 'Independence Day'],
    ['halloween', 9, 31, 'Halloween'],
    ['christmas', 11, 25, 'Christmas'],
  ];
  for (const [key, month, day, label] of fixed) {
    if (lower.includes(key)) return { target: nextFixed(month, day, from), label };
  }
  if (lower.includes('easter')) {
    const thisYear = easterSunday(from.getFullYear());
    const target = atLocalMidnight(thisYear).getTime() >= atLocalMidnight(from).getTime()
      ? thisYear
      : easterSunday(from.getFullYear() + 1);
    return { target, label: 'Easter' };
  }
  if (lower.includes('thanksgiving')) {
    const thisYear = thanksgiving(from.getFullYear());
    const target = atLocalMidnight(thisYear).getTime() >= atLocalMidnight(from).getTime()
      ? thisYear
      : thanksgiving(from.getFullYear() + 1);
    return { target, label: 'Thanksgiving' };
  }

  const iso = /(\d{4})-(\d{2})-(\d{2})/.exec(lower);
  if (iso) {
    const candidate = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    if (candidate.getFullYear() === Number(iso[1]) && candidate.getMonth() === Number(iso[2]) - 1 && candidate.getDate() === Number(iso[3])) {
      return { target: candidate, label: formatShortDate(candidate) };
    }
    return null;
  }

  return parseMonthNameDate(lower, from);
}

export function answerDaysUntil(query: string, now: Date = new Date()): string {
  const resolved = parseDaysTarget(query, now);
  if (!resolved) {
    return `I don\u2019t know the date for "${String(query || '').trim()}". Try ${KNOWN_LIST}.`;
  }
  const days = daysBetween(resolved.target, now);
  // Holiday labels carry the date in parentheses; plain-date labels already are the date.
  const short = formatShortDate(resolved.target);
  const dated = resolved.label === short || resolved.label === formatLongDate(resolved.target)
    ? resolved.label
    : `${resolved.label} (${short})`;
  if (days === 0) return `Today is ${dated}.`;
  if (days === 1) return `Tomorrow is ${dated}.`;
  if (days > 1) return `There are ${days} days until ${dated}.`;
  return `${dated} was ${-days} ${-days === 1 ? 'day' : 'days'} ago.`;
}

/** "What day is it in N days?" — the date N days from `from`, as a spoken answer. */
export function dateInDays(days: number, from: Date = new Date()): string {
  if (!Number.isFinite(days) || days < 0 || Math.floor(days) !== days) {
    return 'Tell me how many days ahead to look, like "what day is it in 10 days?".';
  }
  const target = new Date(from.getFullYear(), from.getMonth(), from.getDate() + days);
  if (days === 0) return `Today is ${formatLongDate(target)}.`;
  if (days === 1) return `Tomorrow is ${formatLongDate(target)}.`;
  return `In ${days} days it will be ${formatLongDate(target)}.`;
}

/** Explicit, local calendar-position questions only. No timestamp arithmetic: DST
 * cannot change the number of remaining civil dates in the current month. */
export function answerCalendarPosition(query: string, now: Date | (() => Date) = () => new Date()): { speechReply: string; verified: boolean } | null {
  const text = query.toLowerCase().trim().replace(/[.!?]+$/, '').trim()
    .replace(/^(?:(?:can|could|would|will) you(?:\s+please)?|please)[\s,]+/, '')
    .replace(/,?\s+please$/, '').trim();
  const quarter = /^(?:(?:what|which) (?:calendar )?quarter(?: of the year)? (?:are we in|is it)(?: now)?|what(?:'s| is) (?:the )?current (?:calendar )?quarter|tell me the current (?:calendar )?quarter)$/.test(text);
  const monthEnd = /^(?:(?:how many )?days (?:are )?(?:left|remaining) (?:in )?(?:this|the current) month|how many days (?:until|till|to) (?:the )?end of (?:this|the current) month)$/.test(text);
  if (!quarter && !monthEnd) return null;
  const date = typeof now === 'function' ? now() : now;
  if (!Number.isFinite(date.getTime())) return { speechReply: 'I cannot read the local date right now.', verified: false };
  const month = date.getMonth();
  if (quarter) {
    const ordinal = ['first', 'second', 'third', 'fourth'][Math.floor(month / 3)];
    return { speechReply: `It is the ${ordinal} calendar quarter (Q${Math.floor(month / 3) + 1}).`, verified: true };
  }
  const year = date.getFullYear();
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month] - date.getDate();
  return { speechReply: `There ${days === 1 ? 'is 1 day' : `are ${days} days`} left in this month.`, verified: true };
}
