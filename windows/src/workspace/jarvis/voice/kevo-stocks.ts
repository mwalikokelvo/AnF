/**
 * Simple stock quote lookup for Kevo using a free public endpoint.
 * Inspired by financial skills in voice assistants. Uses stooq.com free CSV (no key).
 * https://stooq.com/q/l/?s=aapl.us&f=sd2t2ohlcv&h&e=csv
 */

export interface StockQuote {
  symbol: string;
  price?: number;
  change?: string;
  ok: boolean;
}

export async function getStockQuote(symbol: string): Promise<StockQuote> {
  const clean = symbol.trim().toUpperCase().replace(/[^A-Z.]/g, '');
  if (!clean) return { symbol, ok: false };
  try {
    const url = `https://stooq.com/q/l/?s=${clean}.us&f=sd2t2ohlcv&h&e=csv`;
    const res = await fetch(url);
    if (!res.ok) return { symbol: clean, ok: false };
    const text = await res.text();
    const lines = text.trim().split('\n');
    if (lines.length < 2) return { symbol: clean, ok: false };
    const cols = lines[1].split(',');
    const price = parseFloat(cols[6]); // close
    return { symbol: clean, price: isNaN(price) ? undefined : price, ok: true };
  } catch {
    return { symbol: clean, ok: false };
  }
}

export function formatStock(quote: StockQuote): string {
  if (!quote.ok || quote.price === undefined) return `I could not get a quote for ${quote.symbol}.`;
  return `${quote.symbol} is trading at ${quote.price.toFixed(2)} dollars.`;
}
