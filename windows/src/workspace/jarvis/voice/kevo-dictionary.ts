/**
 * Kevo Dictionary: Word definitions via free public Dictionary API.
 * https://dictionaryapi.dev/ - no key, free, documented.
 * Inspired by capabilities in Siri, Google Assistant, Alexa (define words).
 * Does not copy proprietary code; uses public HTTP API.
 */

import { onlineGet, type LookupFetch } from './kevo-online';
import { bareRequest } from './kevo-fun';

export interface DictionaryMeaning {
  partOfSpeech?: string;
  definitions: Array<{ definition: string; example?: string }>;
}

export interface DictionaryEntry {
  word: string;
  phonetic?: string;
  meanings: DictionaryMeaning[];
}

/** The word's entry, or null when the dictionary does not know it. Throws when the service cannot be reached. */
export async function lookupWord(word: string, fetchFn?: LookupFetch): Promise<DictionaryEntry | null> {
  const clean = word.trim().toLowerCase().replace(/[^a-z0-9\s'-]/g, '').trim();
  if (!clean || clean.length > 50) return null;

  const res = await onlineGet(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(clean)}`, 'the dictionary service', fetchFn);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`the dictionary service answered ${res.status}.`);
  const data = (await res.json()) as any;
  if (!Array.isArray(data) || data.length === 0) return null;
  const entry = data[0];
  return {
    word: entry.word || clean,
    phonetic: entry.phonetic,
    meanings: (entry.meanings || []).map((m: any) => ({
      partOfSpeech: m.partOfSpeech,
      definitions: (m.definitions || []).slice(0, 3).map((d: any) => ({
        definition: d.definition || '',
        example: d.example,
      })),
    })),
  };
}

export function formatDefinition(entry: DictionaryEntry): string {
  const parts: string[] = [];
  parts.push(`${entry.word}:`);
  for (const meaning of entry.meanings.slice(0, 2)) {
    if (meaning.partOfSpeech) parts.push(`As a ${meaning.partOfSpeech}:`);
    for (const def of meaning.definitions.slice(0, 2)) {
      parts.push(def.definition);
      if (def.example) parts.push(`For example: ${def.example}`);
    }
  }
  return parts.join(' ').trim();
}

/**
 * A spoken dictionary question, as the word asked about, or null for anything else.
 * "define serendipity", "define the word serendipity", "what does serendipity mean",
 * "what is the definition of serendipity", "meaning of serendipity".
 * Questions about a phrase or an idea ("what does this mean", "what does love mean to you",
 * "define success in business") are left for the AI.
 */
export function parseDefineRequest(lower: string): string | null {
  // A quoted word is still the word: "what does 'acedia' mean?"
  const said = bareRequest(lower.toLowerCase().replace(/[‘’]/g, "'")).replace(/(['"])([a-z][a-z'-]*)\1/g, '$2');
  const word = "[a-z][a-z'-]*";
  const patterns = [
    new RegExp(`^(?:define|definition of|meaning of|what is the meaning of|what's the meaning of)(?: the word)? (${word})$`),
    new RegExp(`^what does (?:the word )?(${word}) mean$`),
    new RegExp(`^what(?: is|'s) the definition of (?:the word )?(${word})$`),
  ];
  for (const [i, re] of patterns.entries()) {
    const m = re.exec(said);
    if (!m || NOT_A_WORD.has(m[1])) continue;
    // "What is the meaning of life?" asks about an idea, not a word: the AI answers it
    // (Kelvin, Dec 13 2026). "define life" and "what does life mean" stay dictionary lookups.
    if (i === 0 && /^(?:meaning of|what is the meaning of|what's the meaning of)\b/.test(said) && MEANING_IDEA.has(m[1])) return null;
    return m[1];
  }
  return null;
}

const NOT_A_WORD = new Set(['this', 'that', 'it', 'these', 'those']);
/** Ideas people ask the meaning of, which get a short friendly answer rather than a dictionary entry. */
const MEANING_IDEA = new Set(['life', 'love', 'happiness', 'death', 'existence', 'everything']);
