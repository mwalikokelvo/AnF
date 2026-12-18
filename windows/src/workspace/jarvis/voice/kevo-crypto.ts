/**
 * Kevo crypto price lookup via the free CoinGecko public API (no key).
 * Canonical pick for audit row 15 (the grok/kevo-discovery-features family),
 * rebuilt on the repo's node:test runner with the shared onlineGet timeout.
 * The other two copies (grok/kevo-air-crypto-localrecs-20261201,
 * grok/kevo-weather-news-crypto) call fetch directly with no timeout, so
 * they were not used. A price is never invented: an unknown coin, an empty
 * answer or an unreachable service all say so plainly.
 */

import { FINANCIAL_PRICE_BOUNDARY, onlineGet, priceTimeLine, type LookupFetch } from './kevo-online';

const COINGECKO = 'https://api.coingecko.com/api/v3/simple/price';

const KNOWN: Record<string, string> = {
  bitcoin: 'bitcoin', btc: 'bitcoin',
  ethereum: 'ethereum', eth: 'ethereum',
  solana: 'solana', sol: 'solana',
  cardano: 'cardano', ada: 'cardano',
  dogecoin: 'dogecoin', doge: 'dogecoin',
  ripple: 'ripple', xrp: 'ripple',
};

export interface CryptoResult {
  ok: boolean;
  speech: string;
}

export function normalizeCoin(raw: string): string | null {
  const key = raw.toLowerCase().replace(/[^a-z0-9]/g, '');
  return KNOWN[key] || null;
}

export async function getCryptoPrice(coin: string, fetchFn?: LookupFetch, timeoutMs = 8000, nowMs = Date.now()): Promise<CryptoResult> {
  const id = normalizeCoin(coin);
  if (!id) return { ok: false, speech: `I do not recognise "${coin}" as a major cryptocurrency, sir. Try Bitcoin, Ethereum or Solana.` };
  try {
    const url = `${COINGECKO}?ids=${id}&vs_currencies=usd&include_24hr_change=true&include_last_updated_at=true`;
    const res = await onlineGet(url, 'CoinGecko', fetchFn, undefined, timeoutMs);
    if (!res.ok) return { ok: false, speech: `The price service answered ${res.status}, sir.` };
    const data = (await res.json()) as Record<string, { usd?: number; usd_24h_change?: number; last_updated_at?: number }>;
    const info = data[id];
    // Finite and above zero, or it is not a price: -5 and 0 used to be read out as one.
    if (typeof info?.usd !== 'number' || !Number.isFinite(info.usd) || info.usd <= 0) return { ok: false, speech: `No price data for ${id} right now, sir.` };
    // A price above zero cannot have fallen 100% or more: an impossible change is left out.
    const change = typeof info.usd_24h_change === 'number' && Number.isFinite(info.usd_24h_change) && info.usd_24h_change > -100
      ? ` (${info.usd_24h_change > 0 ? '+' : ''}${info.usd_24h_change.toFixed(1)}% in 24h)`
      : '';
    return {
      ok: true,
      speech: `${id.charAt(0).toUpperCase() + id.slice(1)} is currently $${info.usd.toLocaleString(undefined, { maximumFractionDigits: 2 })}${change}, sir. ${priceTimeLine('CoinGecko', info.last_updated_at, nowMs)} ${FINANCIAL_PRICE_BOUNDARY}`,
    };
  } catch {
    return { ok: false, speech: 'The price service did not answer. Check the internet connection, sir.' };
  }
}

const COINS = 'bitcoin|btc|ethereum|eth|solana|sol|cardano|ada|dogecoin|doge|ripple|xrp';

/** "crypto price of Bitcoin", "what's the price of ethereum", "how much is bitcoin", "bitcoin price". */
export function isCryptoRequest(lower: string): string | null {
  const m = new RegExp(`\\b(?:price|value|cost) of (?:the )?(${COINS})\\b`, 'i').exec(lower)
    || new RegExp(`\\b(?:what'?s|what is) the (?:price|value|cost) of (?:the )?(${COINS})\\b`, 'i').exec(lower)
    || new RegExp(`\\b(?:how much is|what'?s|whats) (?:the )?(${COINS})\\b`, 'i').exec(lower)
    || new RegExp(`\\b(${COINS}) (?:price|value)\\b`, 'i').exec(lower);
  return m ? m[1] : null;
}
