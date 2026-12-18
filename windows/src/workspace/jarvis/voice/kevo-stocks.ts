/**
 * Kevo stock quotes via the Yahoo Finance chart API (no key).
 * Canonical pick for audit row 16 was grok/kevo-spotify-news-stocks, but its
 * Stooq CSV endpoint is dead: /q/l/ answers 404 and /q/d/l/ sits behind a
 * JavaScript proof-of-work challenge (verified live from the sandbox,
 * 2026-12-08). Yahoo's no-key chart endpoint answers live instead (AAPL and
 * MSFT verified; an unknown ticker returns a clean "Not Found" error), so
 * the pick was reworked onto it with the shared onlineGet timeout. A quote
 * is never invented: an unknown ticker, an empty answer or an unreachable
 * service all say so plainly.
 */

import { FINANCIAL_PRICE_BOUNDARY, onlineGet, priceTimeLine, type LookupFetch } from './kevo-online';

const YAHOO = 'https://query1.finance.yahoo.com/v8/finance/chart';

export interface StockResult {
  ok: boolean;
  speech: string;
  symbol?: string;
  price?: number;
}

/** Tickers are 1-5 letters with an optional .X suffix (AAPL, MSFT, BRK.B); anything else is not a ticker. */
export function normalizeTicker(raw: string): string | null {
  const clean = raw.trim().toUpperCase().replace(/[^A-Z.]/g, '');
  return /^[A-Z]{1,5}(\.[A-Z]{1,2})?$/.test(clean) ? clean : null;
}

export async function getStockQuote(symbol: string, fetchFn?: LookupFetch, timeoutMs = 8000, nowMs = Date.now()): Promise<StockResult> {
  const ticker = normalizeTicker(symbol);
  if (!ticker) return { ok: false, speech: `I could not find a ticker for "${symbol}", sir. Try a symbol like AAPL or MSFT.` };
  try {
    const url = `${YAHOO}/${encodeURIComponent(ticker)}?range=1d&interval=1d`;
    const res = await onlineGet(url, 'the quote service', fetchFn, undefined, timeoutMs);
    if (!res.ok) return { ok: false, speech: `The quote service answered ${res.status}, sir.` };
    const data = (await res.json()) as {
      chart?: {
        result?: Array<{ meta?: { symbol?: string; regularMarketPrice?: number; regularMarketChangePercent?: number; regularMarketTime?: number; currency?: string } }> | null;
        error?: { code?: string; description?: string };
      };
    };
    const meta = data.chart?.result?.[0]?.meta;
    // Finite and above zero, or it is not a quote: 0 used to be read out as one.
    if (!meta || typeof meta.regularMarketPrice !== 'number' || !Number.isFinite(meta.regularMarketPrice) || meta.regularMarketPrice <= 0) {
      return { ok: false, speech: `I could not find a quote for ${ticker}, sir. Check the ticker symbol.` };
    }
    const price = meta.regularMarketPrice;
    // A price above zero cannot have fallen 100% or more: an impossible change is left out.
    const change = typeof meta.regularMarketChangePercent === 'number' && Number.isFinite(meta.regularMarketChangePercent) && meta.regularMarketChangePercent > -100
      ? ` (${meta.regularMarketChangePercent > 0 ? '+' : ''}${meta.regularMarketChangePercent.toFixed(2)}% today)`
      : '';
    const currency = meta.currency && meta.currency !== 'USD' ? ` ${meta.currency}` : '';
    return {
      ok: true,
      symbol: ticker,
      price,
      speech: `${ticker} is trading at $${price.toLocaleString(undefined, { maximumFractionDigits: 2 })}${currency}${change}, sir. ${priceTimeLine('Yahoo Finance', meta.regularMarketTime, nowMs)} ${FINANCIAL_PRICE_BOUNDARY}`,
    };
  } catch {
    return { ok: false, speech: 'The quote service did not answer. Check the internet connection, sir.' };
  }
}

/** "stock price of AAPL", "what's the stock price of MSFT", "AAPL stock price", "how much is AAPL stock". */
export function parseStockRequest(lower: string): string | null {
  const m = /\bstock (?:price|quote|value) of (?:the )?([a-z][a-z0-9.]{0,9})\b/i.exec(lower)
    || /\b(?:what'?s|what is) the stock (?:price|quote|value) of (?:the )?([a-z][a-z0-9.]{0,9})\b/i.exec(lower)
    || /\b([a-z][a-z0-9.]{0,9}) stock (?:price|quote|value)\b/i.exec(lower)
    || /\bhow much is ([a-z][a-z0-9.]{0,9}) stock\b/i.exec(lower);
  return m ? m[1] : null;
}
