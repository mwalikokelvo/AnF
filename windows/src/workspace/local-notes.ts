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
import type { PileItem } from './pile-triage';
import type { WatchRecord } from './watch-desk';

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
  const m = DATE_RE.exec(text);
  if (m) {
    const iso = `${m[1]}-${m[2]}-${m[3]}`;
    if (validDate(iso)) return `${iso}T00:00:00Z`;
  }
  if (anchorDate && /\btomorrow\b/i.test(text)) {
    const d = new Date(`${anchorDate}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    return `${d.toISOString().slice(0, 10)}T00:00:00Z`;
  }
  if (anchorDate && /\btoday\b/i.test(text)) return `${anchorDate}T00:00:00Z`;
  return undefined;
}

const clean = (text: string) =>
  text.replace(/^\s*(?:[-*]|\d+[.)])\s+/, '').replace(/\s+/g, ' ').trim().slice(0, 160);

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
export function recordsFromLocalNotes(notes: readonly LocalNote[], nowIso: string): WatchRecord[] {
  const out: WatchRecord[] = [];
  const seen = new Set<string>();
  const push = (r: WatchRecord) => {
    if (out.length >= MAX_RECORDS || seen.has(r.id) || !r.title) return;
    seen.add(r.id);
    out.push(r);
  };
  for (const note of notes) {
    const dated = noteDate(note.name);
    const updatedAt = dated ? `${dated}T00:00:00Z` : nowIso;
    const taskLines = new Set<number>();
    for (const task of draftTasks(note.draft)) {
      taskLines.add(task.line);
      if (task.status === 'done') continue;
      const dueAt = parseDue(task.text, dated);
      push({
        id: `local:${note.id}:${task.line}`,
        connectorId: 'local-notes',
        kind: dueAt ? 'task' : 'commitment',
        title: clean(task.text),
        party: note.name,
        updatedAt,
        dueAt,
        status: 'open',
        note: `Open task in your note “${note.name}”.`,
      });
    }
    for (const { line, text } of outsideCodeLines(note.draft)) {
      if (taskLines.has(line) || /^\s*#/.test(text)) continue;
      const title = clean(text);
      if (title.length < 4) continue;
      const base = {
        id: `local:${note.id}:${line}`,
        connectorId: 'local-notes',
        title,
        party: note.name,
        updatedAt,
        status: 'open' as const,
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
          note: `Money line in your note “${note.name}”.`,
        });
      } else if (PROMISE.test(text)) {
        push({ ...base, kind: 'promise', dueAt: parseDue(text, dated), note: `Promise written in your note “${note.name}”.` });
      } else if (WAITING_THEM.test(text)) {
        push({ ...base, kind: 'thread', status: 'waiting-on-them', note: `Waiting noted in your note “${note.name}”.` });
      } else if (WAITING_ME.test(text)) {
        push({ ...base, kind: 'thread', status: 'waiting-on-me', note: `Reply owed, from your note “${note.name}”.` });
      } else if (EVENT.test(text) && parseDue(text, dated)) {
        push({ ...base, kind: 'event', dueAt: parseDue(text, dated), note: `Event written in your note “${note.name}”.` });
      }
    }
  }
  return out;
}

/** Pile items from the same real notes: open tasks and waiting lines. */
export function pileItemsFromLocalNotes(notes: readonly LocalNote[]): PileItem[] {
  const out: PileItem[] = [];
  for (const note of notes) {
    const dated = noteDate(note.name);
    for (const task of draftTasks(note.draft)) {
      if (task.status === 'done' || out.length >= 100) continue;
      out.push({
        id: `local:${note.id}:${task.line}`,
        kind: 'task',
        title: clean(task.text),
        source: `Your note “${note.name}”`,
        dueAt: parseDue(task.text, dated),
        asksReply: /\?|approve|decide/i.test(task.text),
      });
    }
    for (const { line, text } of outsideCodeLines(note.draft)) {
      if (out.length >= 100 || /^\s*#/.test(text) || /^\s*[-*] \[[ xX/~]\]/.test(text)) continue;
      if (!PROMISE.test(text) && !WAITING_THEM.test(text) && !WAITING_ME.test(text)) continue;
      out.push({
        id: `local:${note.id}:${line}`,
        kind: 'message',
        title: clean(text),
        source: `Your note “${note.name}”`,
        dueAt: parseDue(text, dated),
        asksReply: WAITING_ME.test(text),
      });
    }
  }
  return out;
}

/** Honest scan summary: only counts of what was actually passed in. */
export function localNotesSummary(notes: readonly LocalNote[], records: readonly WatchRecord[]): string[] {
  const dated = notes.map((n) => noteDate(n.name)).filter((d): d is string => !!d).sort();
  const sources = notes.reduce((sum, n) => sum + (n.sources?.length ?? 0), 0);
  const openTasks = notes.reduce(
    (sum, n) => sum + draftTasks(n.draft).filter((t) => t.status !== 'done').length, 0);
  const lines = [
    `Scanned ${notes.length} of your local note(s) in this install; ${records.length} watch record(s) found in their own words.`,
    `Open tasks in those notes: ${openTasks}. Attached sources named on them: ${sources}.`,
  ];
  lines.push(dated.length
    ? `Daily-log history scanned: ${dated.length} dated log(s), ${dated[0]} to ${dated[dated.length - 1]}. Ages come from those dates only.`
    : 'No dated daily logs were scanned, so nothing is aged by guess.');
  if (!notes.length) lines.push('No local notes yet — write a note or a daily log and run again. Nothing is shown in their place.');
  return lines;
}
