/**
 * Kevo Calculator: safe basic arithmetic for "what is 15 percent of 200", "calculate 2 plus 2".
 * Offline, no eval of arbitrary code.
 */

import { bareRequest } from './kevo-fun';

export function parseCalcRequest(lower: string): string | null {
  const said = bareRequest(lower);
  const m = /^(?:what(?:'s| is) |whats |calculate |compute |how much is )(.+?)\??$/.exec(said);
  return m ? m[1].trim() : null;
}

function safeEval(expr: string): number | null {
  // Very restricted: numbers, + - * / % ( ) and percent word.
  const cleaned = expr
    .replace(/percent of/gi, '* 0.01 *')
    .replace(/percent/gi, '* 0.01')
    .replace(/plus/gi, '+')
    .replace(/minus/gi, '-')
    .replace(/times|multiplied by/gi, '*')
    .replace(/divided by|over/gi, '/')
    .replace(/[^0-9+\-*/().%\s]/g, '');
  if (!/^[0-9+\-*/().%\s]+$/.test(cleaned)) return null;
  try {
    // Use Function with limited scope — still careful
    const fn = new Function(`"use strict"; return (${cleaned});`);
    const result = fn();
    return typeof result === 'number' && isFinite(result) ? result : null;
  } catch {
    return null;
  }
}

export function calculate(expr: string): string | null {
  const result = safeEval(expr);
  if (result === null) return null;
  const rounded = Math.round(result * 1000) / 1000;
  return `${expr} is ${rounded}.`;
}
