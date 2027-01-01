/**
 * Voice "how many characters in hello" or "character count of apple".
 * Local only, counts the length of the extracted phrase.
 */

export function parseCharacterCountRequest(lower: string): string | null {
  const said = lower.replace(/[.!?]+$/, '').trim().replace(/^kevo[\s,]+/, '');
  const m = said.match(/^(?:how many characters in |character count of |characters in )(.+)$/);
  return m ? m[1].trim() : null;
}

export function spokenCharacterCount(phrase: string): string {
  const n = phrase.length;
  return n === 0 ? 'There are 0 characters.' : `There are ${n} characters.`;
}
