/**
 * Kevo crypto price lookup using free CoinGecko API.
 * No key for basic endpoints.
 */

export interface CryptoPrice {
  id: string;
  usd: number;
}

export async function getCryptoPrice(coinId: string): Promise<CryptoPrice | null> {
  try {
    const url = `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(coinId)}&vs_currencies=usd`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    const price = data[coinId]?.usd;
    if (typeof price !== 'number') return null;
    return { id: coinId, usd: price };
  } catch {
    return null;
  }
}

export function formatCryptoPrice(result: CryptoPrice | null, displayName?: string): string {
  if (!result) return `I could not get the price for that coin, sir.`;
  const name = displayName || result.id;
  return `${name} is currently $${result.usd.toLocaleString()} USD.`;
}
