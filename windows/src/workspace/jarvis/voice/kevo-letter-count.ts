/**
 * Voice "how many letters in apple" or "letter count of banana".
 * Local only.
 */

export function parseLetterCountRequest(lower: string): string | null {
  const said = lower.replace(/[.!?]+$/, '').trim().replace(/^kevo[\s,]+/, '');
  const m = /^(?:how many letters (?:are )?(?:in|in the word)|letter count of|how long is the word)\s+([a-z]+)$/.exec(said);
  return m ? m[1] : null;
}

export function letterCount(word: string): number {
  return word.replace(/[^a-zA-Z]/g, '').length;
}

export function spokenLetterCount(word: string): string {
  const n = letterCount(word);
  return `The word ${word} has ${n} letters.`;
}
