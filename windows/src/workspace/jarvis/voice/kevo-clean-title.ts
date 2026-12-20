/**
 * Clean titles for spoken output: strip emoji and decorative symbols so words stay clear.
 * Stored titles are unchanged; only the spoken form is cleaned.
 */

/** Remove emoji, symbols, and extra punctuation, keeping letters, numbers, spaces and basic punctuation. */
export function cleanSpokenTitle(title: string): string {
  if (!title) return '';
  // Keep letters, numbers and spaces; drop punctuation and symbols.
  let cleaned = title.replace(/[^\p{L}\p{N}\s]/gu, '');
  // Collapse multiple spaces and trim.
  cleaned = cleaned.replace(/\s+/g, ' ').trim();
  // If nothing left but symbols, return empty.
  return cleaned || '';
}
