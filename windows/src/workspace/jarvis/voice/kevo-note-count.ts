/**
 * Spoken note count: "how many notes do I have", "note count".
 * Uses the context getVaultNoteCount or notes.length. Local only.
 */

export function isNoteCountRequest(lower: string): boolean {
  const said = lower.replace(/[.!?]+$/, '').trim();
  return /^(?:how many notes(?: do i have)?|note count|what(?:'s| is) my note count)$/.test(said);
}

export function noteCountReply(count: number | null): string {
  if (count === null) return 'I could not read the note count.';
  if (count === 0) return 'You have no notes yet.';
  return `You have ${count} note${count === 1 ? '' : 's'}.`;
}
