/**
 * Offline tip calculator for Kevo.
 * "Calculate a 15 percent tip on 42" or "tip on 50 dollars at 20 percent".
 * Nothing leaves the device.
 */

export function calculateTip(amount: number, percent: number): { tip: number; total: number } | null {
  if (!Number.isFinite(amount) || amount <= 0 || !Number.isFinite(percent) || percent < 0 || percent > 100) return null;
  const tip = Math.round(amount * (percent / 100) * 100) / 100;
  const total = Math.round((amount + tip) * 100) / 100;
  return { tip, total };
}

export function formatTipReply(amount: number, percent: number, result: { tip: number; total: number }): string {
  return `A ${percent} percent tip on ${amount} is ${result.tip}. The total is ${result.total}, sir.`;
}
