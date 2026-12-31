/**
 * Voice "is apple a palindrome" or "check if racecar is a palindrome".
 * Local only, case-insensitive, letters only.
 */

export function parsePalindromeRequest(lower: string): string | null {
  const said = lower.replace(/[.!?]+$/, '').trim().replace(/^kevo[\s,]+/, '');
  const m = /^(?:is|check if|is the word)\s+([a-z]+)\s+(?:a )?palindrome$/.exec(said);
  return m ? m[1] : null;
}

export function isPalindrome(word: string): boolean {
  const clean = word.toLowerCase().replace(/[^a-z]/g, '');
  return clean === clean.split('').reverse().join('');
}

export function spokenPalindrome(word: string): string {
  const yes = isPalindrome(word);
  return yes ? `Yes, ${word} is a palindrome.` : `No, ${word} is not a palindrome.`;
}
