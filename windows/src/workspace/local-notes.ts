/**
 * Real local records for dashboard panels, computed only from notes the
 * caller passes in (the user's own project notes, attached sources and
 * daily-log history already in this install). Nothing here invents a
 * person, amount, date or count: a line becomes a record only when the
 * note itself says so, ages come only from a dated daily-log name, and
 * undated notes are treated as seen today rather than aged by guess.
 * Fenced code examples are not actionable content.
 */
import { draftTasks, outsideCodeLines } from './dashboard-data';
import { redactPileSecrets, type PileItem } from './pile-triage';
import type { WatchRecord } from './watch-desk';

/** Loader may report how many notes exist beyond the ones passed in,
 * so a capped scan is never presented as complete. */
export type LocalNotesLoad = LocalNote[] | { notes: LocalNote[]; totalNotes: number };

export interface LocalNote {
  id: string;
  name: string;
  draft: string;
  sources?: readonly { name: string }[];
}

/** Shown wherever example records are on screen. Never optional. */
export const EXAMPLE_BANNER =
  'Example data — not connected. These records are made up to show the shape; ' +
  'they are not yours, nothing is live, and turning the example toggle off removes them.';

const MAX_RECORDS = 200;
const MAX_PILE_ITEMS = 100;

/** Stable identity from the line's own words, not its line number:
 * inserting lines above a task must not move its suppression to
 * another task. Identical lines in one note get an occurrence count. */
function stableId(noteId: string, title: string, occurrence: number): string {
  let hash = 0x811c9dc5;
  const s = title.toLowerCase();
  for (let i = 0; i < s.length; i++) { hash ^= s.charCodeAt(i); hash = Math.imul(hash, 0x01000193); }
  return `local:${noteId}:${(hash >>> 0).toString(16)}:${occurrence}`;
}
function occurrenceCounter() {
  const counts = new Map<string, number>();
  return (noteId: string, title: string) => {
    const key = `${noteId}\n${title.toLowerCase()}`;
    const n = counts.get(key) ?? 0;
    counts.set(key, n + 1);
    return stableId(noteId, title, n);
  };
}
const DATE_RE = /\b(\d{4})-(\d{2})-(\d{2})\b/;

/** Date of a `Daily · YYYY-MM-DD` log, or null. The only age we trust. */
export function noteDate(name: string): string | null {
  const m = /^Daily · (\d{4}-\d{2}-\d{2})$/.exec(name.trim());
  return m && validDate(m[1]) ? m[1] : null;
}

function validDate(iso: string): boolean {
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso;
}

/**
 * Due date written in the line itself: an ISO date, or today/tomorrow
 * relative to a dated daily log. Relative words in an undated note have
 * no anchor, so they yield no date instead of a guessed one.
 */
export function parseDue(text: string, anchorDate: string | null): string | undefined {
  // A labelled due date wins. With several unlabelled dates (created /
  // invoice date / due date) guessing the first invents a deadline,
  // so only a single unlabelled date is taken as the due date.
  const labelled = /\b(?:due|deadline|by|before|on)\b[^\d]{0,12}(\d{4})-(\d{2})-(\d{2})\b/i.exec(text);
  const all = [...text.matchAll(new RegExp(DATE_RE.source, 'g'))]
    .filter((m) => validDate(`${m[1]}-${m[2]}-${m[3]}`));
  const single = all.length === 1 ? all[0] : null;
  // A lone date introduced as dated/created/issued/sent is that
  // event's date, not a deadline.
  const singleIsStamp = !!single
    && /\b(?:dated|created|issued|sent|written)\b[^\d]{0,12}$/i.test(text.slice(0, single.index));
  const m = labelled && validDate(`${labelled[1]}-${labelled[2]}-${labelled[3]}`)
    ? labelled : single && !singleIsStamp ? single : null;
  if (m) return `${m[1]}-${m[2]}-${m[3]}T00:00:00Z`;
  if (anchorDate && /\btomorrow\b/i.test(text)) {
    const d = new Date(`${anchorDate}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    return `${d.toISOString().slice(0, 10)}T00:00:00Z`;
  }
  if (anchorDate && /\btoday\b/i.test(text)) return `${anchorDate}T00:00:00Z`;
  return undefined;
}

const clean = (text: string) =>
  // Titles leave the note (digest, draft, receipt): credential-looking
  // text is redacted here, not copied into a follow-up or saved log.
  redactPileSecrets(text.replace(/^\s*(?:[-*]|\d+[.)])\s+/, '').replace(/\s+/g, ' ').trim()).slice(0, 160);
const cleanName = (name: string) => redactPileSecrets(name.replace(/\s+/g, ' ').trim());

const PROMISE = /\b(i promised|promise to|i will send|i'll send|i will follow up|follow up with)\b/i;
const WAITING_THEM = /\b(waiting (?:on|for)|awaiting)\b[^.]*\b(reply|response|answer|them|him|her)\b/i;
const WAITING_ME = /\b(reply to|answer|respond to|get back to)\b/i;
const MONEY = /\b(invoice|deposit|bill|payment due|amount due)\b/i;
const EVENT = /\b(meeting|call with|appointment|site visit)\b/i;
const AMOUNT = /\$\s?([\d,]+(?:\.\d{1,2})?)/;

/**
 * Watch records from the user's notes: open tasks, promises, waiting
 * threads, money lines and dated events — each titled with the note's
 * own words and partied to the note it came from, never to an invented
 * contact. `connectorId` is `local-notes`: no account is involved.
 */
export interface LocalScan<T> { items: T[]; totalFound: number; truncated: boolean }

/** Records plus honest coverage: the cap never silently presents a
 * truncated scan as an all-clear. */
export function scanLocalNotes(notes: readonly LocalNote[], nowIso: string): LocalScan<WatchRecord> {
  const out: WatchRecord[] = [];
  const seen = new Set<string>();
  const nextId = occurrenceCounter();
  let totalFound = 0;
  const push = (r: WatchRecord) => {
    if (seen.has(r.id) || !r.title) return;
    seen.add(r.id);
    totalFound++;
    out.push(r); // cap applied after urgency ranking, below
  };
  const noteOccurrence = new Map<string, number>();
  for (const note of notes) {
    const dated = noteDate(note.name);
    const updatedAt = dated ? `${dated}T00:00:00Z` : nowIso;
    const occ = noteOccurrence.get(note.id) ?? 0;
    noteOccurrence.set(note.id, occ + 1);
    const noteKey = occ ? `${note.id}#${occ}` : note.id;
    const party = cleanName(note.name);
    const taskLines = new Set<number>();
    for (const task of draftTasks(note.draft)) {
      taskLines.add(task.line);
      if (task.status === 'done') continue;
      const dueAt = parseDue(task.text, dated);
      const title = clean(task.text);
      push({
        id: nextId(noteKey, title),
        connectorId: 'local-notes',
        kind: dueAt ? 'task' : 'commitment',
        title,
        party,
        updatedAt,
        dueAt,
        dueDateOnly: !!dueAt,
        status: 'open',
        note: `Open task in your note “${party}”.`,
        ageKnown: !!dated,
      });
    }
    for (const { line, text } of outsideCodeLines(note.draft)) {
      if (taskLines.has(line) || /^\s*#/.test(text)) continue;
      const title = clean(text);
      if (title.length < 4) continue;
      const dueAt = parseDue(text, dated);
      const base = {
        id: nextId(noteKey, title),
        connectorId: 'local-notes',
        title,
        party,
        updatedAt,
        dueDateOnly: !!dueAt,
        status: 'open' as const,
        ageKnown: !!dated,
      };
      const amount = AMOUNT.exec(text);
      const amountCents = amount
        ? Math.round(Number(amount[1].replace(/,/g, '')) * 100)
        : undefined;
      if (MONEY.test(text) && (amountCents !== undefined || parseDue(text, dated))) {
        push({
          ...base,
          kind: /\bdeposit\b/i.test(text) ? 'deposit' : 'invoice',
          dueAt: parseDue(text, dated),
          amountCents,
          note: `Money line in your note “${party}”.`,
        });
      } else if (PROMISE.test(text)) {
        push({ ...base, kind: 'promise', dueAt: parseDue(text, dated), note: `Promise written in your note “${party}”.` });
      } else if (WAITING_THEM.test(text)) {
        push({ ...base, kind: 'thread', status: 'waiting-on-them', note: `Waiting noted in your note “${party}”.` });
      } else if (WAITING_ME.test(text)) {
        push({ ...base, kind: 'thread', status: 'waiting-on-me', note: `Reply owed, from your note “${party}”.` });
      } else if (EVENT.test(text) && parseDue(text, dated)) {
        push({ ...base, kind: 'event', dueAt: parseDue(text, dated), note: `Event written in your note “${party}”.` });
      }
    }
  }
  // Urgent first before the cap bites: dated/overdue records are kept
  // ahead of undated ones, so a late overdue task is never the one cut.
  const ranked = [...out].sort((a, b) =>
    (a.dueAt ?? '9999').localeCompare(b.dueAt ?? '9999'));
  const items = ranked.slice(0, MAX_RECORDS);
  return { items, totalFound, truncated: totalFound > items.length };
}

export function recordsFromLocalNotes(notes: readonly LocalNote[], nowIso: string): WatchRecord[] {
  return scanLocalNotes(notes, nowIso).items;
}

/** Pile items from the same real notes, with honest cap coverage. */
export function scanPileItems(notes: readonly LocalNote[]): LocalScan<PileItem> {
  const out: PileItem[] = [];
  const nextId = occurrenceCounter();
  const noteOccurrence = new Map<string, number>();
  for (const note of notes) {
    const dated = noteDate(note.name);
    const occ = noteOccurrence.get(note.id) ?? 0;
    noteOccurrence.set(note.id, occ + 1);
    const noteKey = occ ? `${note.id}#${occ}` : note.id;
    for (const task of draftTasks(note.draft)) {
      if (task.status === 'done') continue;
      const title = clean(task.text);
      const dueAt = parseDue(task.text, dated);
      out.push({
        id: nextId(noteKey, title),
        kind: 'task',
        title,
        source: `Your note “${cleanName(note.name)}”`,
        dueAt,
        dueDateOnly: !!dueAt,
        asksReply: /\?|approve|decide/i.test(task.text),
      });
    }
    for (const { text } of outsideCodeLines(note.draft)) {
      if (/^\s*#/.test(text) || /^\s*[-*] \[[ xX/~]\]/.test(text)) continue;
      if (!PROMISE.test(text) && !WAITING_THEM.test(text) && !WAITING_ME.test(text)) continue;
      const title = clean(text);
      const dueAt = parseDue(text, dated);
      out.push({
        id: nextId(noteKey, title),
        kind: 'message',
        title,
        source: `Your note “${cleanName(note.name)}”`,
        dueAt,
        dueDateOnly: !!dueAt,
        asksReply: WAITING_ME.test(text),
      });
    }
  }
  const ranked = [...out].sort((a, b) => (a.dueAt ?? '9999').localeCompare(b.dueAt ?? '9999'));
  const items = ranked.slice(0, MAX_PILE_ITEMS);
  return { items, totalFound: out.length, truncated: out.length > items.length };
}

export function pileItemsFromLocalNotes(notes: readonly LocalNote[]): PileItem[] {
  return scanPileItems(notes).items;
}

/** Honest scan summary: only counts of what was actually passed in. */
export function localNotesSummary(notes: readonly LocalNote[], records: readonly WatchRecord[]): string[] {
  const dated = notes.map((n) => noteDate(n.name)).filter((d): d is string => !!d).sort();
  const sources = notes.reduce((sum, n) => sum + (n.sources?.length ?? 0), 0);
  const openTasks = notes.reduce(
    (sum, n) => sum + draftTasks(n.draft).filter((t) => t.status !== 'done').length, 0);
  const lines = [
    `Scanned ${notes.length} of your local note(s) in this install; ${records.length} watch record(s) found in their own words.`,
    `Open tasks in those notes: ${openTasks}. Attached sources named on them: ${sources} (names counted only — source text was not scanned).`,
  ];
  const unaged = records.filter((r) => r.ageKnown === false).length;
  if (unaged) {
    lines.push(`${unaged} record(s) came from undated notes and cannot be aged, so age-based watchers cannot clear them; only their written due dates were judged.`);
  }
  lines.push(dated.length
    ? `Daily-log history scanned: ${dated.length} dated log(s), ${dated[0]} to ${dated[dated.length - 1]}. Ages come from those dates only.`
    : 'No dated daily logs were scanned, so nothing is aged by guess.');
  if (!notes.length) lines.push('No local notes yet — write a note or a daily log and run again. Nothing is shown in their place.');
  return lines;
}
