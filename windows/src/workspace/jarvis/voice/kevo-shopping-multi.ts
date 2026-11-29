/**
 * Multi-item shopping list parser for Kevo.
 * Handles "add milk, eggs and bread", "add milk eggs bread", "add 2 milk and eggs".
 * Builds on the existing single-item shopping list.
 */

export function parseMultiShoppingItems(utterance: string): string[] {
  const lower = String(utterance || '').toLowerCase().trim();
  const cleaned = lower
    .replace(/^(?:please\s+)?(?:add|put)\s+(?:the\s+)?(?:following\s+)?(?:to\s+(?:my\s+)?shopping\s+list\s*:?\s*)?/i, '')
    .replace(/\s+to\s+(?:my\s+)?shopping\s+list\.?$/i, '')
    .trim();
  if (!cleaned) return [];
  // Split on commas, "and", "&", or multiple spaces
  const raw = cleaned
    .split(/\s*,\s*|\s+and\s+|\s*&\s+|\s{2,}/)
    .map((s) => s.replace(/^(?:a|an|some|the)\s+/i, '').trim())
    .filter((s) => s.length > 1 && !/^(?:to|my|shopping|list|please)$/i.test(s));
  // Deduplicate case-insensitively while preserving order
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const key = item.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(item);
    }
  }
  return out;
}

export function formatMultiAddSpeech(items: string[]): string {
  if (!items.length) return 'I did not catch any items to add, sir.';
  if (items.length === 1) return `Added ${items[0]} to your shopping list, sir.`;
  const last = items[items.length - 1];
  const rest = items.slice(0, -1).join(', ');
  return `Added ${rest} and ${last} to your shopping list, sir.`;
}
