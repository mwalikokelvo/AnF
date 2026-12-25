// Syllabus deadline mapper — pure, deterministic, approve-first.
//
// Paste a syllabus (or any course outline) and this core proposes the
// deadlines it can actually read from the words on the page. Nothing here
// becomes a deadline on its own: every candidate starts `pending`, and only
// an explicit approve turns it into one. Rejecting and undoing are first
// class, so a wrong read costs one tap, never a wrong calendar.
//
// Honesty rules, enforced in code rather than promised in a prompt:
// - A date is only ever read from the line itself. A missing year is filled
//   in ONLY from semester bounds the caller supplied, and is labelled
//   `yearInferred` so the user can see the guess before approving.
// - Ambiguous slash dates (01/06/2027) are flagged low-confidence and need
//   an explicit confirmation to approve; the mapper never silently picks
//   a country convention.
// - Undated obligations ("final exam TBA") surface as proposals with no
//   date. They cannot be approved until the user supplies one.
// - Every proposal carries its source line verbatim, so the evidence is
//   always one glance away. No model, no network, no clock of its own.

export type DeadlineKind =
  | 'exam' | 'quiz' | 'essay' | 'paper' | 'presentation' | 'review'
  | 'assignment' | 'reading' | 'deadline' | 'other';

export type ProposalStatus = 'pending' | 'approved' | 'rejected';
export type Confidence = 'high' | 'medium' | 'low';

export interface DeadlineProposal {
  /** Deterministic id from source line + date; stable across re-parses. */
  id: string;
  title: string;
  kind: DeadlineKind;
  /** YYYY-MM-DD, or null when the syllabus named no date. */
  date: string | null;
  /** HH:MM 24-hour when the line stated a time, else null. Never guessed. */
  time: string | null;
  /** The exact line this was read from. */
  sourceLine: string;
  confidence: Confidence;
  /** True when the year came from semester bounds, not the line. */
  yearInferred: boolean;
  /** Human-readable reasons this needs a closer look. Empty = clean read. */
  flags: string[];
  status: ProposalStatus;
}

export interface SyllabusInput {
  text: string;
  /** YYYY-MM-DD. Used only to infer a missing year and to number weeks. */
  semesterStart?: string;
  semesterEnd?: string;
}

export interface DeadlineBook {
  proposals: DeadlineProposal[];
}

export interface ApprovedDeadline extends DeadlineProposal {
  date: string;
  /** 1-based week of semester, or null without a semester start / before it. */
  week: number | null;
  /** Days from the caller's "today"; negative means overdue. */
  daysFromToday: number;
  overdue: boolean;
  /** True when 3+ approved deadlines land within 7 days of this one. */
  clustered: boolean;
}

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
  may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9,
  september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};

const KIND_WORDS: Array<[DeadlineKind, RegExp]> = [
  ['exam', /\b(final exam|midterm|exam|test)\b/i],
  ['quiz', /\bquiz\b/i],
  ['essay', /\bessay\b/i],
  ['paper', /\b(paper|thesis|dissertation)\b/i],
  ['presentation', /\b(presentation|present|homily|sermon|talk)\b/i],
  ['review', /\b(article review|book review|review)\b/i],
  ['assignment', /\b(assignment|homework|problem set|project|lab report)\b/i],
  ['reading', /\b(reading|read)\b/i],
  ['deadline', /\b(due|deadline|submit|submission)\b/i],
];

const MONTH_RE = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';

function pad(n: number): string { return String(n).padStart(2, '0'); }

function isRealDate(y: number, m: number, d: number): boolean {
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function iso(y: number, m: number, d: number): string { return `${y}-${pad(m)}-${pad(d)}`; }

function hashId(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  return `dl-${h.toString(36)}`;
}

function kindOf(line: string): DeadlineKind | null {
  for (const [kind, re] of KIND_WORDS) if (re.test(line)) return kind;
  return null;
}

function parseTime(line: string): { time: string | null; flag?: string } {
  // Recognize invalid numeric clocks too; do not fall back to a valid-looking substring.
  const matches = [...line.matchAll(/\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)(?![a-z])|\b(\d{1,2}):(\d{2})\b/gi)];
  if (!matches.length) return { time: null };
  if (matches.length > 1) return { time: null, flag: 'multiple times on the line — time unresolved' };
  const m = matches[0];
  if (m[1]) {
    const hour = Number(m[1]), min = Number(m[2] ?? '00');
    if (hour < 1 || hour > 12 || min > 59) return { time: null, flag: 'invalid clock time — time unresolved' };
    return { time: `${pad(hour % 12 + (/^p/i.test(m[3]) ? 12 : 0))}:${pad(min)}` };
  }
  const hour = Number(m[4]), min = Number(m[5]);
  return hour <= 23 && min <= 59
    ? { time: `${pad(hour)}:${pad(min)}` }
    : { time: null, flag: 'invalid clock time — time unresolved' };
}

interface FoundDate {
  date: string | null;
  confidence: Confidence;
  yearInferred: boolean;
  flags: string[];
  /** Text span consumed, so the title can drop it. */
  span: string;
}

/** Resolve a month/day with a possibly-missing year against semester bounds. */
function resolveYear(
  month: number, day: number, year: number | null, input: SyllabusInput,
): { date: string | null; yearInferred: boolean; flags: string[] } {
  if (year !== null) {
    return isRealDate(year, month, day)
      ? { date: iso(year, month, day), yearInferred: false, flags: [] }
      : { date: null, yearInferred: false, flags: ['date on the line is not a real calendar date'] };
  }
  const startYear = input.semesterStart ? Number(input.semesterStart.slice(0, 4)) : null;
  const endYear = input.semesterEnd ? Number(input.semesterEnd.slice(0, 4)) : null;
  if (startYear === null) {
    return { date: null, yearInferred: false, flags: ['no year on the line and no semester start given'] };
  }
  // Try the semester's years in order; keep the first that lands inside bounds.
  const years = endYear !== null && endYear !== startYear ? [startYear, endYear] : [startYear];
  for (const y of years) {
    if (!isRealDate(y, month, day)) continue;
    const candidate = iso(y, month, day);
    const afterStart = !input.semesterStart || candidate >= input.semesterStart;
    const beforeEnd = !input.semesterEnd || candidate <= input.semesterEnd;
    if (afterStart && beforeEnd) return { date: candidate, yearInferred: true, flags: ['year inferred from semester dates'] };
  }
  const fallback = iso(startYear, month, day);
  return {
    date: isRealDate(startYear, month, day) ? fallback : null,
    yearInferred: true,
    flags: ['year inferred from semester dates', 'falls outside the semester dates given'],
  };
}

function findDates(line: string, input: SyllabusInput): FoundDate[] {
  const found: FoundDate[] = [];
  const lower = line.toLowerCase();

  const push = (span: string, month: number, day: number, year: number | null, base: Confidence, extra: string[] = []) => {
    const resolved = resolveYear(month, day, year, input);
    const flags = [...extra, ...resolved.flags];
    let confidence = base;
    if (resolved.yearInferred && confidence === 'high') confidence = 'medium';
    if (resolved.date === null) confidence = 'low';
    found.push({ date: resolved.date, confidence, yearInferred: resolved.yearInferred, flags, span });
  };

  // ISO: 2027-01-06
  for (const m of lower.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) {
    push(m[0], Number(m[2]), Number(m[3]), Number(m[1]), 'high');
  }

  // Month name first: January 6, 2027 / Jan 6 / Jan. 6th
  const monthFirst = new RegExp(`\\b${MONTH_RE}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:\\s*[-–]\\s*(\\d{1,2})(?:st|nd|rd|th)?)?(?:,?\\s+(\\d{4}))?\\b`, 'g');
  for (const m of lower.matchAll(monthFirst)) {
    const extra = m[3] ? ['line gives a date range; first day used'] : [];
    push(m[0], MONTHS[m[1]], Number(m[2]), m[4] ? Number(m[4]) : null, 'high', extra);
  }

  // Day first: 6 January 2027 / 6 Jan
  const dayFirst = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${MONTH_RE}\\.?(?:,?\\s+(\\d{4}))?\\b`, 'g');
  for (const m of lower.matchAll(dayFirst)) {
    push(m[0], MONTHS[m[2]], Number(m[1]), m[3] ? Number(m[3]) : null, 'high');
  }

  // Slash: 01/06/2027 — ambiguous unless one side cannot be a month.
  for (const m of lower.matchAll(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/g)) {
    const a = Number(m[1]); const b = Number(m[2]);
    const year = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : null;
    if (a > 12 && b <= 12) push(m[0], b, a, year, 'medium', ['slash date read as day/month']);
    else if (b > 12 && a <= 12) push(m[0], a, b, year, 'medium', ['slash date read as month/day']);
    else if (a <= 12 && b <= 12) {
      // Read as month/day (common in US syllabi) but say so, loudly.
      const resolved = resolveYear(a, b, year, input);
      found.push({
        date: resolved.date, confidence: 'low', yearInferred: resolved.yearInferred,
        flags: ['ambiguous slash date, read as month/day — confirm before approving', ...resolved.flags],
        span: m[0],
      });
    }
  }
  const seenSpans = new Set<string>();
  return found.filter((f) => {
    const key = `${f.span}|${f.date ?? ''}`;
    if (seenSpans.has(key)) return false;
    seenSpans.add(key);
    return true;
  });
}

function titleOf(line: string, span: string, kind: DeadlineKind): string {
  let title = line.replace(new RegExp(span.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), ' ');
  title = title
    .replace(/\b(due|deadline|submit(?:ted)?(?:\s+by)?|by)\b[:\s]*/gi, ' ')
    .replace(/\b\d{1,2}(?::\d{2})?\s*(a\.?m\.?|p\.?m\.?)(?![a-z])/gi, ' ')
    .replace(/\b([01]?\d|2[0-3]):[0-5]\d\b/g, ' ')
    .replace(/\s*[,;]\s*/g, ' ')
    .replace(/\b(at|on|by)\s*$/i, ' ')
    .replace(/^[\s\-–—•*#:.)\]]+/, '')
    .replace(/[\s\-–—•*#:.,;]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (title.length > 90) title = `${title.slice(0, 87).trimEnd()}…`;
  return title || (kind === 'other' ? 'Deadline' : kind[0].toUpperCase() + kind.slice(1));
}

/**
 * Read a syllabus into pending proposals. Lines with a deadline word but no
 * readable date still surface (undated); lines with a date but no deadline
 * word surface as low-confidence `other` so nothing dated is silently lost.
 */
export function mapSyllabus(input: SyllabusInput): DeadlineBook {
  const proposals: DeadlineProposal[] = [];
  const seen = new Set<string>();
  for (const raw of input.text.split(/\r?\n/)) {
    const line = raw.replace(/\s+/g, ' ').trim();
    if (line.length < 4) continue;
    const kind = kindOf(line);
    const dates = findDates(line, input);
    const parsedTime = parseTime(line);
    // A line containing several dates is ambiguous as a whole. Never copy one clock to every date.
    const timeFlag = dates.length > 1 && (parsedTime.time || parsedTime.flag)
      ? 'multiple dates on a timed line — time unresolved' : parsedTime.flag;
    const time = timeFlag ? null : parsedTime.time;
    if (!dates.length) {
      if (kind && kind !== 'reading') {
        const id = hashId(`${line}|undated`);
        if (seen.has(id)) continue;
        seen.add(id);
        proposals.push({
          id, title: titleOf(line, '', kind), kind, date: null, time,
          sourceLine: line, confidence: 'low', yearInferred: false,
          flags: ['no date on the line — add one before approving', ...(timeFlag ? [timeFlag] : [])], status: 'pending',
        });
      }
      continue;
    }
    for (const found of dates) {
      const id = hashId(`${line}|${found.date ?? 'nodate'}|${found.span}`);
      if (seen.has(id)) continue;
      seen.add(id);
      const flags = [...found.flags];
      let confidence = found.confidence;
      if (timeFlag) { flags.push(timeFlag); confidence = 'low'; }
      if (!kind) { flags.push('dated line with no deadline word'); if (confidence === 'high') confidence = 'medium'; }
      if (found.date && input.semesterStart && found.date < input.semesterStart) flags.push('before the semester start given');
      if (found.date && input.semesterEnd && found.date > input.semesterEnd) flags.push('after the semester end given');
      proposals.push({
        id, title: titleOf(line, found.span, kind ?? 'other'), kind: kind ?? 'other',
        date: found.date, time, sourceLine: line, confidence,
        yearInferred: found.yearInferred, flags, status: 'pending',
      });
    }
  }
  proposals.sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999') || a.title.localeCompare(b.title));
  return { proposals };
}

// A draft is not durable state. Only rows explicitly approved are stored.
export function approvedBook(book: DeadlineBook): DeadlineBook {
  return { proposals: book.proposals.filter(p => p.status === 'approved') };
}

// Re-map does not revoke approval or discard a hand-corrected date.
export function mergeMappedBook(previous: DeadlineBook, mapped: DeadlineBook): DeadlineBook {
  const byId = new Map(previous.proposals.map(p => [p.id, p]));
  const ids = new Set(mapped.proposals.map(p => p.id));
  return { proposals: [
    ...mapped.proposals.map(p => byId.get(p.id) ?? p),
    ...previous.proposals.filter(p => p.status === 'approved' && !ids.has(p.id)),
  ] };
}

export interface DecisionResult {
  book: DeadlineBook;
  ok: boolean;
  reason: string;
}

function withProposal(book: DeadlineBook, id: string, change: (p: DeadlineProposal) => DeadlineProposal): DeadlineBook {
  return { proposals: book.proposals.map((p) => (p.id === id ? change(p) : p)) };
}

function normalizedTitle(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
}

/**
 * Approve one proposal into a real deadline. Undated proposals refuse;
 * low-confidence ones need `confirmAmbiguous` so the tap itself is the
 * confirmation; an identical approved deadline refuses as a duplicate.
 */
export function approveProposal(
  book: DeadlineBook, id: string, options: { confirmAmbiguous?: boolean } = {},
): DecisionResult {
  const proposal = book.proposals.find((p) => p.id === id);
  if (!proposal) return { book, ok: false, reason: 'No such proposal.' };
  if (proposal.status === 'approved') return { book, ok: false, reason: 'Already approved.' };
  if (!proposal.date) return { book, ok: false, reason: 'Add a date first — this line named none.' };
  if (proposal.confidence === 'low' && !options.confirmAmbiguous) {
    return { book, ok: false, reason: 'Low-confidence read. Confirm the date to approve it.' };
  }
  const duplicate = book.proposals.some((p) =>
    p.id !== id && p.status === 'approved' && p.date === proposal.date
    && normalizedTitle(p.title) === normalizedTitle(proposal.title));
  if (duplicate) return { book, ok: false, reason: 'An identical deadline is already approved.' };
  return {
    book: withProposal(book, id, (p) => ({ ...p, status: 'approved' })),
    ok: true, reason: `Approved: ${proposal.title} on ${proposal.date}.`,
  };
}

export function rejectProposal(book: DeadlineBook, id: string): DecisionResult {
  const proposal = book.proposals.find((p) => p.id === id);
  if (!proposal) return { book, ok: false, reason: 'No such proposal.' };
  if (proposal.status === 'rejected') return { book, ok: false, reason: 'Already rejected.' };
  return {
    book: withProposal(book, id, (p) => ({ ...p, status: 'rejected' })),
    ok: true, reason: `Rejected: ${proposal.title}. Undo brings it back.`,
  };
}

/** Undo an approve or a reject: the proposal returns to pending, untouched. */
export function undoDecision(book: DeadlineBook, id: string): DecisionResult {
  const proposal = book.proposals.find((p) => p.id === id);
  if (!proposal) return { book, ok: false, reason: 'No such proposal.' };
  if (proposal.status === 'pending') return { book, ok: false, reason: 'Nothing to undo — still pending.' };
  return {
    book: withProposal(book, id, (p) => ({ ...p, status: 'pending' })),
    ok: true, reason: `Back to pending: ${proposal.title}.`,
  };
}

/** Supply or correct a date by hand. Only pending proposals can be edited. */
export function setProposalDate(book: DeadlineBook, id: string, date: string): DecisionResult {
  const proposal = book.proposals.find((p) => p.id === id);
  if (!proposal) return { book, ok: false, reason: 'No such proposal.' };
  if (proposal.status !== 'pending') return { book, ok: false, reason: 'Undo the decision before editing the date.' };
  const m = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m || !isRealDate(Number(m[1]), Number(m[2]), Number(m[3]))) {
    return { book, ok: false, reason: 'That is not a real calendar date (use YYYY-MM-DD).' };
  }
  return {
    book: withProposal(book, id, (p) => ({
      ...p, date, yearInferred: false,
      confidence: p.confidence === 'low' ? 'medium' : p.confidence,
      flags: p.flags.filter((f) => !/no date|no year|ambiguous|inferred/.test(f)),
    })),
    ok: true, reason: `Date set to ${date} for ${proposal.title}.`,
  };
}

function dayDiff(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

/** Approved deadlines only, in date order, with week/cluster context. */
export function approvedDeadlines(
  book: DeadlineBook, todayIso: string, semesterStart?: string,
): ApprovedDeadline[] {
  const approved = book.proposals
    .filter((p): p is DeadlineProposal & { date: string } => p.status === 'approved' && p.date !== null)
    .sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
  return approved.map((p) => {
    const days = dayDiff(todayIso, p.date);
    const week = semesterStart && p.date >= semesterStart
      ? Math.floor(dayDiff(semesterStart, p.date) / 7) + 1 : null;
    const clustered = approved.filter((q) => Math.abs(dayDiff(p.date, q.date)) <= 7).length >= 3;
    return { ...p, time: p.time && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(p.time) ? p.time : null, week, daysFromToday: days, overdue: days < 0, clustered };
  });
}

/** One honest line about the book, built only from its own counts. */
export function summarizeBook(book: DeadlineBook): string {
  const pending = book.proposals.filter((p) => p.status === 'pending').length;
  const approved = book.proposals.filter((p) => p.status === 'approved').length;
  const rejected = book.proposals.filter((p) => p.status === 'rejected').length;
  const undated = book.proposals.filter((p) => p.status === 'pending' && !p.date).length;
  if (!book.proposals.length) return 'No deadlines read from that text yet.';
  const parts = [`${approved} approved`, `${pending} waiting for your word`];
  if (undated) parts.push(`${undated} with no date`);
  if (rejected) parts.push(`${rejected} rejected`);
  return `${parts.join(', ')}. Nothing is on your calendar until you approve it.`;
}
