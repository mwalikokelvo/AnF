/**
 * Voice "how many words in hello world" reports the word count.
 * Local only.
 */

export function isWordCountRequest(lower: string): string | null {
  const said = lower.replace(/[.!?]+$/, '').trim().replace(/^kevo[\s,]+/, '');
  const m = /^(?:how many words in|word count of|count the words in)\s+(.+)$/.exec(said);
  return m ? m[1].trim() : null;
}

export function spokenWordCount(phrase: string): string {
  const words = phrase.split(/\s+/).filter(Boolean);
  const n = words.length;
  return n === 1 ? 'There is 1 word.' : `There are ${n} words.`;
}
