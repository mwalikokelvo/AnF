/**
 * Multi-action chaining for Kevo.
 * Parses utterances with "and", "then", or commas into sequential simple actions.
 * Inspired by Alexa+ multi-step natural language (no proprietary code).
 * Executes only safe, instant commands; stops on first failure.
 */

export type ChainStep = {
  raw: string;
  actionHint: string;
};

/** Split a request into ordered steps. */
export function parseChain(utterance: string): ChainStep[] {
  const text = utterance.trim();
  if (!text) return [];
  // Split on " and ", " then ", ", then ", " and then "
  const parts = text
    .split(/\s+(?:and then|then|and)\s+|\s*,\s+then\s+/i)
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.map((raw) => ({
    raw,
    actionHint: inferHint(raw),
  }));
}

function inferHint(raw: string): string {
  const lower = raw.toLowerCase();
  if (lower.includes('timer') || lower.includes('remind')) return 'timer';
  if (lower.includes('note') || lower.includes('remember')) return 'note';
  if (lower.includes('play') || lower.includes('music')) return 'music';
  if (lower.includes('weather')) return 'weather';
  if (lower.includes('news')) return 'news';
  if (lower.includes('shopping') || lower.includes('list')) return 'shopping';
  return 'generic';
}

export function formatChainPlan(steps: ChainStep[]): string {
  if (steps.length < 2) return '';
  return `I'll do ${steps.length} things in order: ${steps.map((s, i) => `${i + 1}. ${s.raw}`).join('; ')}.`;
}
