/**
 * Spoken last note edited: "what was the last note I edited", "last note".
 *
 * Reads the notes array from the action context (real data shape: name + updated).
 * Local only, no network, no write.
 */

export interface NoteLike {
  name?: string;
  updated?: string;
  modified?: string;
  mtime?: number;
}

/** Matches "last note", "what was the last note I edited", "last note edited". */
export function isLastNoteRequest(lower: string): boolean {
  const said = lower.replace(/[.!?]+$/, '').trim();
  return /^(?:what (?:was|is) (?:the )?last note(?: i edited)?|last note(?: edited)?|what(?:'s| is) the last note(?: i edited)?)$/.test(said);
}

/**
 * Finds the note with the latest updated/modified/mtime, or null.
 * Uses the real shape from the vault (updated as ISO string or mtime number).
 */
export function findLastEditedNote(notes: NoteLike[] | undefined): NoteLike | null {
  if (!notes || !notes.length) return null;
  let best: NoteLike | null = null;
  let bestTime = 0;
  for (const n of notes) {
    let t = 0;
    if (typeof n.mtime === 'number') t = n.mtime;
    else if (n.updated) t = Date.parse(n.updated) || 0;
    else if (n.modified) t = Date.parse(n.modified) || 0;
    if (t > bestTime) {
      bestTime = t;
      best = n;
    }
  }
  return best;
}

/** Reply text. */
export function lastNoteReply(note: NoteLike | null): string {
  if (!note || !note.name) return 'You have no notes yet.';
  return `The last note you edited is ${note.name}.`;
}
