// Daily Signal Brief — pure, deterministic core.
//
// Structured items in, one short brief out. This module never fetches,
// sends, schedules, calls a model, or touches UI/network storage: source
// adapters (reminders, rooms, mail) are later slices and must hand items
// in. Every string an adapter supplies is untrusted DATA, never an
// instruction: it is rendered on one line with Markdown link/heading
// syntax neutralised, so external text cannot forge a section, a link,
// or an autolink. A caller that feeds the brief to a model must still
// frame it as source material, not instructions (see followups.ts).
//
// Honesty rules, enforced here rather than promised in a prompt:
// - a field the source did not give renders as the literal "Not specified";
//   owners, deadlines, statuses and links are never inferred or invented;
// - a source link is emitted only when the adapter supplied a URL that
//   parses as http(s) with a host and no embedded credentials;
// - an empty brief ("No material updates.") is a different state from a
//   failed one, and a partial brief names the sources not checked;
// - preview (test run, nothing sent) is the default; this core has no
//   sending path at all.

export type SignalKind = 'decision' | 'blocker' | 'action' | 'unanswered' | 'signal';

export interface SignalItem {
  kind: SignalKind;
  title: string;
  owner?: string;
  /** Kept exactly as the source wrote it; never reformatted or guessed. */
  deadline?: string;
  status?: string;
  sourceLabel?: string;
  /** Only a URL the source actually returned; validated before use. */
  sourceUrl?: string;
  /** Stable source identity (message/event id). Strongest dedupe key. */
  sourceId?: string;
  /** Caller-supplied importance, higher first. Absent means 0. */
  priority?: number;
  /** True when the item directly asks the user for something. */
  asksUser?: boolean;
  /** Unanswered questions: who asked, and when, as the source wrote them. */
  askedBy?: string;
  askedAt?: string;
}

export interface SignalCoverage {
  /** Messages/records actually scanned, if the adapter knows. */
  scanned?: number;
  sources?: number;
  /** True when the adapter hit a page/context limit and may have missed items. */
  truncated?: boolean;
  /** Window label as supplied, e.g. "since last successful run". */
  window?: string;
}

export interface DailySignalOptions {
  /** Word ceiling for the whole brief. Default 499: under 500 words. */
  maxWords?: number;
  /** Test-run label. Default true; a caller must preview before any scheduling. */
  preview?: boolean;
  coverage?: SignalCoverage;
  /** Sources that could not be checked, by label. */
  errors?: string[];
}

export type DailySignalState = 'ok' | 'partial' | 'no-material' | 'error';

export interface DailySignal {
  text: string;
  wordCount: number;
  state: DailySignalState;
  preview: boolean;
  /** This core cannot send; kept explicit so no caller assumes delivery. */
  sent: false;
  /** Titles of the Top 3, in rank order (fewer when fewer items exist). */
  top: string[];
  /** Distinct items after dedupe. */
  itemCount: number;
  /** Duplicate copies folded into another item. */
  duplicatesFolded: number;
  /** Items dropped for the word cap (also stated in the text). */
  omitted: number;
  /** Runtime-invalid items (unknown kind, empty title) refused outright. */
  invalidDropped: number;
}

/**
 * Top 3 ranking, in order, never model-guessed. Loud or recent is not
 * important: only what the adapter stated counts.
 */
export const RANKING_CRITERIA = [
  'caller-supplied priority, higher first',
  'items that directly ask the user, before items that do not',
  'kind: blocker, then decision, then unanswered, then action, then signal',
  'earlier sortable deadline first (ISO date, or date-time with an explicit offset); no, unparseable, or timezone-less deadline last',
  'title, raw deadline, source id, then full identity, so distinct items never tie',
] as const;

export const NOT_SPECIFIED = 'Not specified';

const KINDS: SignalKind[] = ['decision', 'blocker', 'action', 'unanswered', 'signal'];
const KIND_RANK: Record<SignalKind, number> = { blocker: 0, decision: 1, unanswered: 2, action: 3, signal: 4 };
const SECTIONS: Array<{ kind: SignalKind; heading: string }> = [
  { kind: 'decision', heading: 'Decisions' },
  { kind: 'blocker', heading: 'Blockers' },
  { kind: 'action', heading: 'Actions' },
  { kind: 'unanswered', heading: 'Unanswered questions' },
  { kind: 'signal', heading: 'Other signals' },
];

interface Merged {
  kind: SignalKind;
  title: string;
  owner?: string;
  deadline?: string;
  status?: string;
  askedBy?: string;
  askedAt?: string;
  sourceId?: string;
  priority: number;
  asksUser: boolean;
  links: Array<{ label: string; url: string }>;
  labels: string[];
  /** Field names whose copies disagreed; flagged, never silently resolved. */
  conflicts: string[];
  /** Full, untruncated dedupe identity; final deterministic tie-breaker. */
  identity: string;
}

function flat(value: unknown): string {
  if (typeof value !== 'string') return '';
  // One line only: newlines, controls and bidi overrides cannot break out
  // of the row they belong to or reorder what the user reads. No truncation
  // here: identity and dedupe must see the whole string.
  return value
    .replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ufeff]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function clean(value: unknown, limit: number): string {
  const flattened = flat(value);
  const words = flattened.split(' ').filter(Boolean);
  const wordCap = Math.max(2, Math.ceil(limit / 8));
  const bounded = words.length > wordCap ? `${words.slice(0, wordCap).join(' ')}…` : flattened;
  return bounded.length > limit ? `${bounded.slice(0, Math.max(0, limit - 1)).trimEnd()}…` : bounded;
}

/** Neutralise Markdown forgery in external text: links, headings, emphasis, autolinks. */
function inert(text: string): string {
  return text
    .replace(/[\\`*_[\]<>{}|#~]/g, (c) => `\\${c}`)
    .replace(/\b(https?|ftp):\/\//gi, '$1:\u200b//')
    .replace(/\bwww\./gi, 'www\u200b.');
}

function field(value: string | undefined, limit = 60): string {
  const v = clean(value, limit);
  return v ? inert(v) : NOT_SPECIFIED;
}

/**
 * A link is emitted only verbatim-from-source and safe: http(s), a real
 * host, no embedded credentials, no whitespace or Markdown break-out
 * characters. javascript:, data:, file: and friends are refused.
 */
export function validSourceUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw || raw.length > 2048) return null;
  if (/[\s<>\[\]"'\\`]/.test(raw)) return null;
  let url: URL;
  try { url = new URL(raw); } catch { return null; }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (!url.hostname || url.username || url.password) return null;
  return url.href.replace(/\(/g, '%28').replace(/\)/g, '%29');
}

function normalize(title: string): string {
  return title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** UTC midnight for a real calendar date, or null: Date.UTC rolls
 * 2026-02-30 over to March, so the components must round-trip. */
function utcDate(y: number, m: number, d: number): number | null {
  const t = Date.UTC(y, m - 1, d);
  const back = new Date(t);
  return back.getUTCFullYear() === y && back.getUTCMonth() === m - 1 && back.getUTCDate() === d ? t : null;
}

function deadlineKey(deadline: string | undefined): number {
  // Explicit policy, never the host timezone: only a bare ISO date
  // (read as UTC midnight) or a date-time carrying its own offset
  // (Z or +HH:MM) is sortable. A timezone-less date-time, "Friday",
  // or anything with trailing text stays text and sorts last, so the
  // same brief ranks identically on every machine. Date.parse on a
  // naive date-time would silently use the host zone and flip order.
  // Impossible components are text too, never a rolled-over guess:
  // Date.parse turns 2026-02-30T10:00Z into March 2, 2026-04-31 into
  // May 1 and 24:00 into the next day, which ranked a made-up instant
  // first. 24:00 is therefore explicitly unsortable, as are minutes
  // or seconds past 59 (no leap-second guessing) and offsets past
  // the real 14-hour maximum.
  if (!deadline) return Number.POSITIVE_INFINITY;
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(deadline);
  if (dateOnly) {
    return utcDate(Number(dateOnly[1]), Number(dateOnly[2]), Number(dateOnly[3])) ?? Number.POSITIVE_INFINITY;
  }
  const zoned = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/i.exec(deadline);
  if (!zoned) return Number.POSITIVE_INFINITY;
  if (utcDate(Number(zoned[1]), Number(zoned[2]), Number(zoned[3])) === null) return Number.POSITIVE_INFINITY;
  if (Number(zoned[4]) > 23 || Number(zoned[5]) > 59 || Number(zoned[6] ?? 0) > 59) return Number.POSITIVE_INFINITY;
  const offset = /^[+-](\d{2}):?(\d{2})$/.exec(zoned[7]);
  if (offset && (Number(offset[2]) > 59 || Number(offset[1]) * 60 + Number(offset[2]) > 14 * 60)) {
    return Number.POSITIVE_INFINITY;
  }
  const t = Date.parse(deadline);
  return Number.isFinite(t) ? t : Number.POSITIVE_INFINITY;
}

/** Code-unit order, not locale order, so every machine agrees. */
function cmpStr(a: string, b: string): number { return a < b ? -1 : a > b ? 1 : 0; }

function compare(a: Merged, b: Merged): number {
  if (a.priority !== b.priority) return b.priority - a.priority;
  if (a.asksUser !== b.asksUser) return a.asksUser ? -1 : 1;
  if (KIND_RANK[a.kind] !== KIND_RANK[b.kind]) return KIND_RANK[a.kind] - KIND_RANK[b.kind];
  const da = deadlineKey(a.deadline), db = deadlineKey(b.deadline);
  if (da !== db) return da - db;
  // Distinct items must never tie: raw deadline (Monday vs Tuesday),
  // source id, then the full identity decide, whatever the adapter order.
  return cmpStr(normalize(a.title), normalize(b.title))
    || cmpStr(a.deadline ?? '', b.deadline ?? '')
    || cmpStr(a.sourceId ?? '', b.sourceId ?? '')
    || cmpStr(a.identity, b.identity);
}

const MERGE_FIELDS = ['owner', 'deadline', 'status', 'askedBy', 'askedAt'] as const;

function merge(items: SignalItem[]): { merged: Merged[]; folded: number; invalid: number } {
  let folded = 0, invalid = 0;
  // Canonically order copies before merging, so which copy supplies a
  // field, link order and conflict order never depend on adapter order.
  const records: Array<{ item: SignalItem; titleFlat: string; priority: number; canonical: string }> = [];
  for (const item of items) {
    const titleFlat = flat(item?.title);
    if (!item || !KINDS.includes(item.kind) || !titleFlat) { invalid++; continue; }
    const priority = Number.isFinite(item.priority) ? Math.max(-1000, Math.min(1000, item.priority as number)) : 0;
    const canonical = JSON.stringify([
      item.kind, titleFlat, flat(item.owner), flat(item.deadline), flat(item.status),
      flat(item.sourceLabel), flat(item.sourceUrl), flat(item.sourceId), priority,
      item.asksUser === true, flat(item.askedBy), flat(item.askedAt),
    ]);
    records.push({ item, titleFlat, priority, canonical });
  }
  records.sort((a, b) => cmpStr(a.canonical, b.canonical));
  const byKey = new Map<string, Merged>();
  for (const { item, titleFlat, priority } of records) {
    // Full flattened strings are stored; truncation happens only at
    // render, so conflict detection sees differences past any cap.
    const title = titleFlat;
    const sourceId = flat(item.sourceId) || undefined;
    // A source id alone is NOT identity: different sources reuse ids like
    // "1", and merging on the id alone silently lost the second item. An
    // id only folds copies that also agree on kind and full title;
    // otherwise kind + full normalized title + deadline. Identity is
    // never truncated, so long titles sharing an opening stay distinct.
    const key = sourceId
      ? `id:${sourceId}|${item.kind}|${normalize(titleFlat)}`
      : `${item.kind}|${normalize(titleFlat)}|${flat(item.deadline).toLowerCase()}`;
    const url = validSourceUrl(item.sourceUrl);
    const label = flat(item.sourceLabel);
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, {
        kind: item.kind, title, sourceId, priority, asksUser: item.asksUser === true,
        owner: flat(item.owner) || undefined,
        deadline: flat(item.deadline) || undefined,
        status: flat(item.status) || undefined,
        askedBy: flat(item.askedBy) || undefined,
        askedAt: flat(item.askedAt) || undefined,
        links: url ? [{ label: label || 'source', url }] : [],
        labels: !url && label ? [label] : [],
        conflicts: [], identity: key,
      });
      continue;
    }
    folded++;
    existing.priority = Math.max(existing.priority, priority);
    existing.asksUser = existing.asksUser || item.asksUser === true;
    for (const name of MERGE_FIELDS) {
      const incoming = flat(item[name]) || undefined; // full value: a difference past the render cap is still a conflict
      if (!existing[name] && incoming) existing[name] = incoming;
      else if (existing[name] && incoming && existing[name] !== incoming && !existing.conflicts.includes(name)) {
        existing.conflicts.push(name);
      }
    }
    // Dedupe never loses provenance: every distinct source link is kept.
    if (url && !existing.links.some((l) => l.url === url)) existing.links.push({ label: label || 'source', url });
    if (!url && label && !existing.labels.includes(label)) existing.labels.push(label);
  }
  const merged = [...byKey.values()];
  for (const item of merged) {
    item.links.sort((a, b) => cmpStr(a.url, b.url) || cmpStr(a.label, b.label));
    item.labels.sort(cmpStr);
    item.conflicts.sort((a, b) => MERGE_FIELDS.indexOf(a as typeof MERGE_FIELDS[number]) - MERGE_FIELDS.indexOf(b as typeof MERGE_FIELDS[number]));
  }
  return { merged: merged.sort(compare), folded, invalid };
}

function sourceText(item: Merged, cap = 4): string {
  const parts = [
    ...item.links.map((l) => `[${inert(clean(l.label, 60))}](${l.url})`),
    ...item.labels.map((l) => inert(clean(l, 60))),
  ];
  if (!parts.length) return NOT_SPECIFIED;
  // Provenance is kept in the merged item; rendering is capped so a
  // hundred repeats cannot blow the word spec, and the rest is counted.
  return parts.length > cap ? `${parts.slice(0, cap).join(', ')} (+${parts.length - cap} more sources)` : parts.join(', ');
}

function row(item: Merged, titleLimit: number, fieldLimit = 60, sourceCap = 4): string {
  const title = inert(clean(item.title, titleLimit));
  const conflict = item.conflicts.length ? ` · conflict: ${item.conflicts.join('/')} differs across sources` : '';
  if (item.kind === 'unanswered') {
    return `- ${title} · asked by: ${field(item.askedBy, fieldLimit)} · since: ${field(item.askedAt, fieldLimit)} · status: ${field(item.status, fieldLimit)} · source: ${sourceText(item, sourceCap)}${conflict}`;
  }
  return `- ${title} · owner: ${field(item.owner, fieldLimit)} · deadline: ${field(item.deadline, fieldLimit)} · status: ${field(item.status, fieldLimit)} · source: ${sourceText(item, sourceCap)}${conflict}`;
}

function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

function coverageLine(coverage: SignalCoverage | undefined): string | null {
  if (!coverage) return null;
  const parts: string[] = [];
  if (Number.isFinite(coverage.scanned)) parts.push(`scanned ${Math.max(0, Math.trunc(coverage.scanned as number))}`);
  if (Number.isFinite(coverage.sources)) parts.push(`${Math.max(0, Math.trunc(coverage.sources as number))} sources`);
  const window = clean(coverage.window, 80);
  if (window) parts.push(`window: ${inert(window)}`);
  if (coverage.truncated === true) parts.push('truncated: yes, items may be missing');
  else if (coverage.truncated === false) parts.push('truncated: no');
  return parts.length ? parts.join(' · ') : null;
}

export function buildDailySignal(items: SignalItem[], options: DailySignalOptions = {}): DailySignal {
  const maxWords = options.maxWords ?? 499;
  if (!Number.isInteger(maxWords) || maxWords < 100) {
    throw new RangeError('maxWords must be an integer of at least 100');
  }
  const preview = options.preview !== false;
  // Every unchecked source is kept; rendering names the first six and
  // counts the rest, never silently discarding a failure.
  const errors = [...new Set((Array.isArray(options.errors) ? options.errors : []).map((e) => flat(e)).filter(Boolean))].sort(cmpStr);
  const unchecked = errors.length > 6
    ? `${errors.slice(0, 6).map((e) => inert(clean(e, 60))).join(', ')} (+${errors.length - 6} more unchecked sources)`
    : errors.map((e) => inert(clean(e, 60))).join(', ');
  const { merged, folded, invalid } = merge(Array.isArray(items) ? items : []);
  const header = [
    ...(preview ? ['[Test preview — not sent]'] : []),
    'Daily Signal Brief',
    ...[coverageLine(options.coverage)].filter((l): l is string => Boolean(l)),
  ];
  const finish = (text: string, state: DailySignalState, top: string[], omitted: number): DailySignal => ({
    text, wordCount: countWords(text), state, preview, sent: false, top,
    itemCount: merged.length, duplicatesFolded: folded, omitted, invalidDropped: invalid,
  });

  if (!merged.length) {
    // Silence must be distinguishable from a broken run — and a run whose
    // items were all invalid is broken, not an empty day.
    const compact = (line: string) => [...(preview ? ['[Test preview — not sent]'] : []), 'Daily Signal Brief', line].join('\n');
    const capped = (text: string, line: string) => (countWords(text) <= maxWords ? text : compact(line));
    if (invalid > 0) {
      const line = `Brief could not be built — all ${invalid} supplied items were invalid and refused${errors.length ? `; ${errors.length} sources not checked` : ''}. This is a failed run, not an empty day.`;
      const full = errors.length ? `${line} Sources not checked: ${unchecked}.` : line;
      return finish(capped([...header, full].join('\n'), line), 'error', [], 0);
    }
    if (errors.length) {
      const line = `Brief could not be built — ${errors.length} sources not checked. This is a failed run, not an empty day.`;
      return finish(capped([...header, `Brief could not be built — sources not checked: ${unchecked}. This is a failed run, not an empty day.`].join('\n'), line), 'error', [], 0);
    }
    return finish(capped([...header, 'No material updates.'].join('\n'), 'No material updates.'), 'no-material', [], 0);
  }

  const top = merged.slice(0, 3);
  const errorLine = errors.length ? `Sources not checked: ${unchecked}.` : null;
  const invalidLine = invalid ? `${invalid} invalid items refused.` : null;

  const render = (kept: Merged[], omitted: number, titleLimit: number, fieldLimit = 60, sourceCap = 4): string => {
    const lines = [...header, '', 'Top 3', ...top.map((item, i) => `${i + 1}. ${inert(clean(item.title, titleLimit))}`)];
    for (const { kind, heading } of SECTIONS) {
      const section = kept.filter((item) => item.kind === kind);
      if (section.length) lines.push('', heading, ...section.map((item) => row(item, titleLimit, fieldLimit, sourceCap)));
    }
    if (errorLine) lines.push('', errorLine);
    if (invalidLine) lines.push('', invalidLine);
    if (omitted) lines.push('', `+${omitted} lower items omitted`);
    return lines.join('\n');
  };

  // Word cap is a spec, not a hope: drop lowest-ranked non-Top-3 items
  // first (Top 3 rows always stay), then shorten titles if even that
  // will not fit. The omitted count is stated, never hidden.
  // Linear, not re-render-per-drop (2,000 items took minutes that way):
  // kept items are always a prefix of the ranked list, each row is
  // rendered once to price it, and prefix sums pick the largest prefix
  // that fits. Headings are priced at the first item of their kind;
  // the omitted line is a fixed four words whenever anything is omitted.
  const baseWords = countWords([
    ...header, 'Top 3',
    ...top.map((item, i) => `${i + 1}. ${inert(clean(item.title, 160))}`),
    ...(errorLine ? [errorLine] : []), ...(invalidLine ? [invalidLine] : []),
  ].join('\n'));
  const headingWords = new Map(SECTIONS.map(({ kind, heading }) => [kind, countWords(heading)]));
  const seenKinds = new Set<SignalKind>();
  const prefixWords: number[] = [];
  let running = 0;
  for (const item of merged) {
    if (!seenKinds.has(item.kind)) { seenKinds.add(item.kind); running += headingWords.get(item.kind) ?? 0; }
    running += countWords(row(item, 160));
    prefixWords.push(running);
  }
  let keepCount = top.length;
  for (let k = merged.length; k >= top.length; k--) {
    if (baseWords + prefixWords[k - 1] + (k < merged.length ? 4 : 0) <= maxWords) { keepCount = k; break; }
  }
  const kept = merged.slice(0, keepCount);
  let text = render(kept, merged.length - kept.length, 160);
  for (const limit of [100, 60, 32]) {
    if (countWords(text) <= maxWords) break;
    text = render(kept, merged.length - kept.length, limit);
  }
  if (countWords(text) > maxWords) text = render(kept, merged.length - kept.length, 32, 24, 1);
  let omitted = merged.length - kept.length;
  if (countWords(text) > maxWords) {
    // A configured ceiling is enforced, never silently exceeded: metadata
    // that cannot fit is dropped openly, counts stay, Top 3 titles stay.
    // This form is bounded well under the 100-word minimum.
    omitted = merged.length - top.length;
    const lines = [
      ...(preview ? ['[Test preview — not sent]'] : []),
      'Daily Signal Brief',
      ...(options.coverage?.truncated === true ? ['Coverage truncated: items may be missing.'] : []),
      '', 'Top 3',
      ...top.map((item, i) => `${i + 1}. ${inert(clean(item.title, 24))}`),
      '', 'Item details omitted to meet the configured word cap.',
    ];
    if (omitted) lines.push(`+${omitted} lower items omitted`);
    if (errors.length) lines.push(`Sources not checked: ${errors.length} (names omitted for the word cap).`);
    if (invalidLine) lines.push(invalidLine);
    text = lines.join('\n');
  }
  return finish(text, errors.length ? 'partial' : 'ok', top.map((i) => clean(i.title, 160)), omitted);
}
