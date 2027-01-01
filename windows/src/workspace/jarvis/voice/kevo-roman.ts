/**
 * Voice "what is XIV in numbers" or "convert XII to arabic" converts Roman to integer.
 * Local only. Supports I to MMMM.
 */

const ROMAN: Record<string, number> = {
  I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000,
};

export function isRomanRequest(lower: string): string | null {
  const said = lower.replace(/[.!?]+$/, '').trim().replace(/^kevo[\s,]+/, '');
  const m = /^(?:what is|convert|roman)\s+([ivxlcdm]+)\s+(?:in numbers|to arabic|to number)?$/i.exec(said);
  return m ? m[1].toUpperCase() : null;
}

export function romanToInt(roman: string): number | null {
  if (!/^[IVXLCDM]+$/.test(roman)) return null;
  let total = 0;
  let prev = 0;
  for (let i = roman.length - 1; i >= 0; i--) {
    const val = ROMAN[roman[i]];
    if (!val) return null;
    if (val < prev) total -= val;
    else total += val;
    prev = val;
  }
  return total > 0 && total < 5000 ? total : null;
}

export function spokenRoman(roman: string): string {
  const n = romanToInt(roman);
  return n !== null ? `${roman} is ${n}.` : `I do not recognise ${roman} as a Roman numeral.`;
}
