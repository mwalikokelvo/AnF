/**
 * Voice "reverse the word apple" or "say apple backwards".
 * Local only, letters only.
 */

export function parseReverseWordRequest(lower: string): string | null {
  const said = lower.replace(/[.!?]+$/, '').trim().replace(/^kevo[\s,]+/, '');
  const m = /^(?:reverse(?: the word)?|say(?: the word)?\s+[a-z]+\s+backwards|backwards(?: of| the word)?)\s+([a-z]+)$/.exec(said);
  return m ? m[1] : null;
}

export function reverseWord(word: string): string {
  return word.split('').reverse().join('');
}

export function spokenReverseWord(word: string): string {
  const rev = reverseWord(word);
  return `The reverse of ${word} is ${rev}.`;
}
