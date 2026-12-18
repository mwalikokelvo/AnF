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
  'earlier ISO deadline first; no deadline (or an unparseable one) last',
  'title, then source id, so equal items always order the same way',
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
}

function clean(value: unknown, limit: number): string {
  if (typeof value !== 'string') return '';
  // One line only: newlines, controls and bidi overrides cannot break out
  // of the row they belong to or reorder what the user reads.
  const flat = value
    .replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ufeff]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = flat.split(' ').filter(Boolean);
  const wordCap = Math.max(2, Math.ceil(limit / 8));
  const bounded = words.length > wordCap ? `${words.slice(0, wordCap).join(' ')}…` : flat;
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

function deadlineKey(deadline: string | undefined): number {
  // Only an ISO-looking date is sortable; "Friday" stays text, not a guess.
  if (!deadline || !/^\d{4}-\d{2}-\d{2}/.test(deadline)) return Number.POSITIVE_INFINITY;
  const t = Date.parse(deadline);
  return Number.isFinite(t) ? t : Number.POSITIVE_INFINITY;
}

function compare(a: Merged, b: Merged): number {
  if (a.priority !== b.priority) return b.priority - a.priority;
  if (a.asksUser !== b.asksUser) return a.asksUser ? -1 : 1;
  if (KIND_RANK[a.kind] !== KIND_RANK[b.kind]) return KIND_RANK[a.kind] - KIND_RANK[b.kind];
  const da = deadlineKey(a.deadline), db = deadlineKey(b.deadline);
  if (da !== db) return da - db;
  const byTitle = normalize(a.title).localeCompare(normalize(b.title));
  if (byTitle) return byTitle;
  return (a.sourceId ?? '').localeCompare(b.sourceId ?? '');
}

const MERGE_FIELDS = ['owner', 'deadline', 'status', 'askedBy', 'askedAt'] as const;

function merge(items: SignalItem[]): { merged: Merged[]; folded: number; invalid: number } {
  const byKey = new Map<string, Merged>();
  let folded = 0, invalid = 0;
  for (const item of items) {
    const title = clean(item?.title, 300);
    if (!item || !KINDS.includes(item.kind) || !title) { invalid++; continue; }
    const sourceId = clean(item.sourceId, 200) || undefined;
    // Same source id is the same item however many channels repeat it;
    // otherwise same kind + normalized title + deadline. Distinct
    // decisions that merely share words keep distinct deadlines/ids.
    const key = sourceId ? `id:${sourceId}` : `${item.kind}|${normalize(title)}|${clean(item.deadline, 60).toLowerCase()}`;
    const url = validSourceUrl(item.sourceUrl);
    const label = clean(item.sourceLabel, 60);
    const priority = Number.isFinite(item.priority) ? Math.max(-1000, Math.min(1000, item.priority as number)) : 0;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, {
        kind: item.kind, title, sourceId, priority, asksUser: item.asksUser === true,
        owner: clean(item.owner, 60) || undefined,
        deadline: clean(item.deadline, 60) || undefined,
        status: clean(item.status, 60) || undefined,
        askedBy: clean(item.askedBy, 60) || undefined,
        askedAt: clean(item.askedAt, 60) || undefined,
        links: url ? [{ label: label || 'source', url }] : [],
        labels: !url && label ? [label] : [],
        conflicts: [],
      });
      continue;
    }
    folded++;
    existing.priority = Math.max(existing.priority, priority);
    existing.asksUser = existing.asksUser || item.asksUser === true;
    for (const name of MERGE_FIELDS) {
      const incoming = clean(item[name], 60) || undefined;
      if (!existing[name] && incoming) existing[name] = incoming;
      else if (existing[name] && incoming && existing[name] !== incoming && !existing.conflicts.includes(name)) {
        existing.conflicts.push(name);
      }
    }
    // Dedupe never loses provenance: every distinct source link is kept.
    if (url && !existing.links.some((l) => l.url === url)) existing.links.push({ label: label || 'source', url });
    if (!url && label && !existing.labels.includes(label)) existing.labels.push(label);
  }
  return { merged: [...byKey.values()].sort(compare), folded, invalid };
}

function sourceText(item: Merged): string {
  const parts = [
    ...item.links.map((l) => `[${inert(l.label)}](${l.url})`),
    ...item.labels.map((l) => inert(l)),
  ];
  if (!parts.length) return NOT_SPECIFIED;
  // Provenance is kept in the merged item; rendering is capped so a
  // hundred repeats cannot blow the word spec, and the rest is counted.
  return parts.length > 4 ? `${parts.slice(0, 4).join(', ')} (+${parts.length - 4} more sources)` : parts.join(', ');
}

function row(item: Merged, titleLimit: number): string {
  const title = inert(clean(item.title, titleLimit));
  const conflict = item.conflicts.length ? ` · conflict: ${item.conflicts.join('/')} differs across sources` : '';
  if (item.kind === 'unanswered') {
    return `- ${title} · asked by: ${field(item.askedBy)} · since: ${field(item.askedAt)} · status: ${field(item.status)} · source: ${sourceText(item)}${conflict}`;
  }
  return `- ${title} · owner: ${field(item.owner)} · deadline: ${field(item.deadline)} · status: ${field(item.status)} · source: ${sourceText(item)}${conflict}`;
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
  const errors = (options.errors ?? []).slice(0, 6).map((e) => clean(e, 60)).filter(Boolean);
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
    // Silence must be distinguishable from a broken run.
    if (errors.length) {
      return finish([...header, `Brief could not be built — sources not checked: ${errors.map(inert).join(', ')}. This is a failed run, not an empty day.`].join('\n'), 'error', [], 0);
    }
    return finish([...header, 'No material updates.'].join('\n'), 'no-material', [], 0);
  }

  const top = merged.slice(0, 3);
  const topSet = new Set(top);
  const errorLine = errors.length ? `Sources not checked: ${errors.map(inert).join(', ')}.` : null;

  const render = (kept: Merged[], omitted: number, titleLimit: number): string => {
    const lines = [...header, '', 'Top 3', ...top.map((item, i) => `${i + 1}. ${inert(clean(item.title, titleLimit))}`)];
    for (const { kind, heading } of SECTIONS) {
      const section = kept.filter((item) => item.kind === kind);
      if (section.length) lines.push('', heading, ...section.map((item) => row(item, titleLimit)));
    }
    if (errorLine) lines.push('', errorLine);
    if (omitted) lines.push('', `+${omitted} lower items omitted`);
    return lines.join('\n');
  };

  // Word cap is a spec, not a hope: drop lowest-ranked non-Top-3 items
  // first (Top 3 rows always stay), then shorten titles if even that
  // will not fit. The omitted count is stated, never hidden.
  let kept = [...merged];
  let text = render(kept, 0, 160);
  while (countWords(text) > maxWords) {
    const droppable = [...kept].reverse().find((item) => !topSet.has(item));
    if (!droppable) break;
    kept = kept.filter((item) => item !== droppable);
    text = render(kept, merged.length - kept.length, 160);
  }
  for (const limit of [100, 60, 32]) {
    if (countWords(text) <= maxWords) break;
    text = render(kept, merged.length - kept.length, limit);
  }
  return finish(text, errors.length ? 'partial' : 'ok', top.map((i) => clean(i.title, 160)), merged.length - kept.length);
}
