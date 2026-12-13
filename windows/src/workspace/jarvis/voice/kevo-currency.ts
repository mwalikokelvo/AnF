/**
 * Kevo currency conversion using free Frankfurter API (https://frankfurter.dev).
 * No API key required. Rates from central banks.
 * Example: convert 100 USD to EUR.
 */

import type { LookupFetch } from './kevo-online';
import { onlineGet } from './kevo-online';

export interface CurrencyConversion {
  amount: number;
  from: string;
  to: string;
  result: number;
  date?: string;
}

const CURRENCY_ALIASES: Record<string, string> = {
  dollars: 'USD',
  dollar: 'USD',
  euros: 'EUR',
  euro: 'EUR',
  pounds: 'GBP',
  pound: 'GBP',
  yen: 'JPY',
  francs: 'CHF',
  franc: 'CHF',
  shillings: 'KES',
  shilling: 'KES',
};

/** "dollars", "usd" or "Kenyan shillings" to an ISO code, or null when it is not a currency word or code. */
export function currencyCode(word: string): string | null {
  const lower = word.toLowerCase().trim().replace(/^(?:us|american|kenyan|british|swiss|japanese)\s+/, '');
  if (Object.hasOwn(CURRENCY_ALIASES, lower)) return CURRENCY_ALIASES[lower];
  return /^[a-z]{3}$/.test(lower) ? lower.toUpperCase() : null;
}

/** Today's rate from Frankfurter times the amount, or null when Frankfurter has no rate for the pair. */
export async function convertCurrency(amount: number, from: string, to: string, fetchFn?: LookupFetch): Promise<CurrencyConversion | null> {
  const res = await onlineGet(`https://api.frankfurter.dev/v2/rate/${from.toLowerCase()}/${to.toLowerCase()}`, 'the currency service', fetchFn);
  if (res.status === 404 || res.status === 422) return null;
  if (!res.ok) throw new Error(`the currency service answered ${res.status}.`);
  const data = (await res.json()) as { rate?: number; base?: string; quote?: string; date?: string };
  if (typeof data.rate !== 'number') return null;
  return {
    amount,
    from: data.base || from,
    to: data.quote || to,
    result: Math.round(amount * data.rate * 100) / 100,
    date: data.date,
  };
}

export function formatConversion(conv: CurrencyConversion): string {
  return `${conv.amount} ${conv.from} is about ${conv.result} ${conv.to}${conv.date ? ` (as of ${conv.date})` : ''}.`;
}

/**
 * A spoken currency conversion, or null: "convert 50 dollars to Kenyan
 * shillings", "how much is 50 dollars in Kenyan shillings", "100 euros in
 * dollars". Both sides must name a currency `currencyCode` knows, so
 * "convert 5 miles to kilometres" (units) and "convert this to pdf" are
 * never taken for money.
 */
export function parseCurrencyRequest(lower: string): { amount: number; from: string; to: string } | null {
  const said = lower
    .replace(/[.!?]+$/, '')
    .trim()
    .replace(/^(?:(?:can|could|would|will) you(?: please)?|please)[\s,]+/, '')
    .replace(/[\s,]+(?:please|for me)$/, '');
  const currency = String.raw`((?:us|american|kenyan|british|swiss|japanese)\s+)?([a-z]{3,})`;
  const m = new RegExp(String.raw`^(?:convert|change|how much is|what is|what's)?\s*(\d+(?:\.\d+)?)\s*${currency}\s+(?:to|in|into)\s+${currency}$`).exec(said);
  if (!m) return null;
  const amount = Number(m[1]);
  // `currencyCode` accepts any three letters (the model tool may name a code
  // Kevo has no alias for); by voice, a bare code must be a real one, so
  // "convert 5 cat to dog" is not money.
  const knownCodes = new Set(['usd', 'eur', 'gbp', 'kes', 'jpy', 'chf', 'cad', 'aud', 'nzd', 'cny', 'inr', 'zar', 'ugx', 'tzs', 'ngn', 'ghs', 'aed', 'sar', 'sek', 'nok', 'dkk', 'pln', 'krw', 'brl', 'mxn']);
  const voiceCode = (prefix: string | undefined, word: string): string | null =>
    Object.hasOwn(CURRENCY_ALIASES, word) || knownCodes.has(word) ? currencyCode(`${prefix ?? ''}${word}`) : null;
  const from = voiceCode(m[2], m[3]);
  const to = voiceCode(m[4], m[5]);
  if (!Number.isFinite(amount) || amount <= 0 || !from || !to || from === to) return null;
  return { amount, from, to };
}
