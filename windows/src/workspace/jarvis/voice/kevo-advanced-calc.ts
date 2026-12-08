/**
 * Advanced calculator by voice: BMI, simple interest, square root, tip.
 * "bmi for 70 kg and 175 cm", "simple interest on 1000 at 5 percent for
 * 3 years", "square root of 16", "tip on 50 dollars at 20 percent".
 *
 * Pure local computation, no network. Plain percent-of and basic arithmetic
 * already live in `solveArithmetic` (jarvis-voice-agent.ts) and are
 * deliberately NOT repeated here — this module only adds the forms the
 * dispatcher does not have.
 *
 * Canonical picks: `grok/kevo-news-holidays-calc` (`kevo-advanced-calc.ts`,
 * BMI / simple interest / square root — its percent-of copy dropped, and BMI
 * now reports its category) plus `grok/kevo-weather-news-and-more`
 * (`kevo-tip.ts`, tip math).
 */
import { bareRequest } from './kevo-fun';

export type AdvancedCalcRequest =
  | { kind: 'bmi'; kg: number; cm: number }
  | { kind: 'interest'; principal: number; rate: number; years: number }
  | { kind: 'sqrt'; n: number }
  | { kind: 'tip'; amount: number; percent: number };

/** "70 kilograms and 175 centimetres is a BMI of 22.9, which is a healthy weight." */
export function bmiCategory(bmi: number): string {
  if (bmi < 18.5) return 'underweight';
  if (bmi < 25) return 'a healthy weight';
  if (bmi < 30) return 'overweight';
  return 'obese';
}

/** Tip + total, rounded to cents. Null for nonsense inputs. */
export function calculateTip(amount: number, percent: number): { tip: number; total: number } | null {
  if (!Number.isFinite(amount) || amount <= 0 || !Number.isFinite(percent) || percent < 0 || percent > 100) return null;
  const tip = Math.round(amount * (percent / 100) * 100) / 100;
  const total = Math.round((amount + tip) * 100) / 100;
  return { tip, total };
}

/** Same number style as `solveArithmetic`: at most 4 decimals, no trailing zeros. */
function fmt(value: number): string {
  return Number(value.toFixed(4)).toLocaleString('en-US', { maximumFractionDigits: 4 });
}

const NUM = '(\\d+(?:\\.\\d+)?)';

/**
 * Parses one advanced calculation. Null for anything else — including
 * "15 percent of 200", which `solveArithmetic` already owns.
 */
export function parseAdvancedCalcRequest(lower: string): AdvancedCalcRequest | null {
  const said = bareRequest(lower);
  let m = new RegExp(`^(?:(?:what(?:'s| is)|calculate)(?: my| the)? )?bmi (?:for )?${NUM}\\s*kg (?:and|,) ${NUM}\\s*cm$`).exec(said);
  if (m) return { kind: 'bmi', kg: Number(m[1]), cm: Number(m[2]) };
  m = new RegExp(`^(?:(?:what(?:'s| is)|calculate) (?:the )?)?simple interest on ${NUM} at ${NUM} percent for ${NUM} years?$`).exec(said);
  if (m) return { kind: 'interest', principal: Number(m[1]), rate: Number(m[2]), years: Number(m[3]) };
  m = new RegExp(`^(?:(?:what(?:'s| is)|calculate) (?:the )?)?(?:square root of|sqrt of|sqrt) (-?${NUM})$`).exec(said);
  if (m) return { kind: 'sqrt', n: Number(m[1]) };
  m = new RegExp(`^(?:(?:what(?:'s| is)|calculate)(?: a)? )?${NUM} percent tip on ${NUM}$`).exec(said);
  if (m) return { kind: 'tip', percent: Number(m[1]), amount: Number(m[2]) };
  m = new RegExp(`^(?:(?:what(?:'s| is)(?: the)?|calculate)(?: a)? )?tip on ${NUM}(?: dollars?)? at ${NUM} percent$`).exec(said);
  if (m) return { kind: 'tip', amount: Number(m[1]), percent: Number(m[2]) };
  return null;
}

/** Spoken answer for a parsed request. */
export function solveAdvancedCalc(req: AdvancedCalcRequest): string {
  switch (req.kind) {
    case 'bmi': {
      const metres = req.cm / 100;
      const bmi = req.kg / (metres * metres);
      return `BMI is ${bmi.toFixed(1)}, which is ${bmiCategory(bmi)}.`;
    }
    case 'interest': {
      const interest = (req.principal * req.rate * req.years) / 100;
      return `Simple interest is ${fmt(interest)}, for a total of ${fmt(req.principal + interest)}.`;
    }
    case 'sqrt': {
      if (req.n < 0) return 'I cannot take the square root of a negative number.';
      return `Square root of ${fmt(req.n)} is ${fmt(Math.sqrt(req.n))}.`;
    }
    case 'tip': {
      const result = calculateTip(req.amount, req.percent);
      if (!result) return 'That tip does not work out — check the bill and the percent.';
      return `A ${fmt(req.percent)} percent tip on ${fmt(req.amount)} is ${fmt(result.tip)}. The total is ${fmt(result.total)}.`;
    }
  }
}

/** Parse + solve in one call. Null when the request is not an advanced calculation. */
export function advancedCalc(lower: string): string | null {
  const req = parseAdvancedCalcRequest(lower);
  return req ? solveAdvancedCalc(req) : null;
}
