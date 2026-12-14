/**
 * Put a line into a saved note right after a named line:
 * "in my packing note, add sunscreen after towels" / "add sunscreen after towels in my packing note".
 *
 * The note is written only when exactly one note and exactly one line match. With no match, or with
 * several, nothing is written and the reply says which lines matched, so the owner can say the full line.
 * Everything else in the note stays byte for byte as it was (line endings included).
 */

export interface NoteInsertRequest {
  /** The note's name as said ("packing"). */
  note: string;
  /** What to add ("sunscreen"). */
  text: string;
  /** The line to add it after ("towels"). */
  anchor: string;
}

const LEAD = String.raw`^(?:(?:hey |hi |ok |okay )?kevo[\s,:]+)?(?:(?:can|could|would|will) you\s+)?(?:please\s+)?`;
const VERB = String.raw`(?:add|put|insert|write)`;
const NOTE = String.raw`(?:in|to|into|on) (?:my|the) (.+?) notes?`;
const NOTE_FIRST = new RegExp(`${LEAD}${NOTE}[\\s,:]+(?:please\\s+)?${VERB} (.+?) (?:right |just )?after (.+?)$`, 'i');
const NOTE_LAST = new RegExp(`${LEAD}${VERB} (.+?) (?:right |just )?after (.+?)[\\s,]+${NOTE}$`, 'i');

function clean(s: string): string {
  return s.trim().replace(/^["'“‘]+|["'”’]+$/g, '').replace(/^(?:the line|the word|line)\s+/i, '').trim();
}

/** The note, the new text and the anchor line, or null when the words are not this command. */
export function parseNoteInsert(spoken: string): NoteInsertRequest | null {
  const said = spoken.trim().replace(/[\s,]+please$/i, '').replace(/[.!?]+$/, '').trim();
  let note: string, text: string, anchor: string;
  const first = NOTE_FIRST.exec(said);
  const last = first ? null : NOTE_LAST.exec(said);
  if (first) [, note, text, anchor] = first;
  else if (last) [, text, anchor, note] = last;
  else return null;
  note = clean(note).replace(/^(?:note (?:called|named)\s+)/i, '');
  text = clean(text);
  anchor = clean(anchor);
  if (!note || !text || !anchor) return null;
  return { note, text, anchor };
}

function norm(s: string): string {
  return s.toLowerCase().replace(/[“”"‘’'`.,;:!?]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function words(haystack: string, needle: string): boolean {
  return ` ${haystack} `.includes(` ${needle} `);
}

/** Indexes of the notes whose name is the one said: an exact name wins, otherwise names that contain it as words. */
export function matchNotes(names: string[], said: string): number[] {
  const q = norm(said).replace(/ notes?$/, '');
  const base = names.map((n) => norm(n.replace(/\.(?:md|txt)$/i, '')).replace(/ notes?$/, ''));
  const exact = base.flatMap((n, i) => (n === q ? [i] : []));
  if (exact.length) return exact;
  return base.flatMap((n, i) => (q && words(n, q) ? [i] : []));
}

const MARKER = /^(\s*)((?:[-*+]\s+(?:\[[ xX]\]\s+)?)|(?:\d+[.)]\s+))?(.*)$/;

export type InsertOutcome =
  | { kind: 'inserted'; draft: string; line: string }
  | { kind: 'no-anchor' }
  | { kind: 'many-anchors'; lines: string[] };

/**
 * Inserts `text` as a new line after the one line matching `anchor`. A line that is the anchor exactly wins;
 * otherwise the anchor must appear (as whole words) in exactly one line. A list item keeps its list marker,
 * so "- towels" gets "- sunscreen" and "- [x] towels" gets "- [ ] sunscreen".
 */
export function insertAfterLine(draft: string, anchor: string, text: string): InsertOutcome {
  const lines = draft.split('\n');
  const a = norm(anchor);
  if (!a) return { kind: 'no-anchor' };
  const bodies = lines.map((l) => {
    const m = MARKER.exec(l.replace(/\r$/, ''))!;
    return norm(m[3]);
  });
  let hits = bodies.flatMap((b, i) => (b === a ? [i] : []));
  if (hits.length === 0) hits = bodies.flatMap((b, i) => (b && words(b, a) ? [i] : []));
  if (hits.length === 0) return { kind: 'no-anchor' };
  if (hits.length > 1) return { kind: 'many-anchors', lines: hits.map((i) => lines[i].replace(/\r$/, '').trim()) };
  const i = hits[0];
  const crlf = draft.includes('\r\n');
  const m = MARKER.exec(lines[i].replace(/\r$/, ''))!;
  const marker = m[2] ? (/^\d/.test(m[2]) ? '' : m[2].replace(/\[[xX]\]/, '[ ]')) : '';
  const line = `${m[1]}${marker}${text}`;
  const out = lines.slice();
  if (i === lines.length - 1) {
    if (crlf) out[i] += '\r';
    out.splice(i + 1, 0, line);
  } else {
    out.splice(i + 1, 0, crlf ? `${line}\r` : line);
  }
  return { kind: 'inserted', draft: out.join('\n'), line };
}

export type NoteInsertResult =
  | { kind: 'inserted'; note: string; text: string; anchor: string }
  | { kind: 'no-note'; note: string }
  | { kind: 'many-notes'; names: string[] }
  | { kind: 'no-anchor'; note: string; anchor: string }
  | { kind: 'many-anchors'; note: string; anchor: string; lines: string[] }
  | { kind: 'failed'; message: string };

const list = (items: string[]) => {
  const said = items.slice(0, 3).map((s) => `"${s}"`);
  const more = items.length > 3 ? `, and ${items.length - 3} more` : '';
  return said.length <= 1 ? said.join('') + more : `${said.slice(0, -1).join(', ')} and ${said[said.length - 1]}${more}`;
};

/** What Kevo says about the outcome. Never claims a change that was not saved. */
export function formatNoteInsertReply(r: NoteInsertResult): string {
  switch (r.kind) {
    case 'inserted':
      return `Added "${r.text}" after "${r.anchor}" in your ${r.note} note, sir.`;
    case 'no-note':
      return `I could not find a note called "${r.note}", sir. Nothing was changed.`;
    case 'many-notes':
      return `More than one note matches: ${list(r.names)}. Say the full note name, sir. Nothing was changed.`;
    case 'no-anchor':
      return `I could not find a line with "${r.anchor}" in your ${r.note} note, sir. Nothing was changed.`;
    case 'many-anchors':
      return `"${r.anchor}" is in more than one line of your ${r.note} note: ${list(r.lines)}. Say the full line, sir. Nothing was changed.`;
    case 'failed':
      return `I could not save the note: ${r.message}`;
  }
}
