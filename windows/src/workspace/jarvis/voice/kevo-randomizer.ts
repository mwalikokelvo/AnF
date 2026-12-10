/**
 * Offline coin flip and number picker for Kevo.
 * Matches capabilities found in Google Assistant, Siri, and Alexa.
 * Zero external dependencies.
 */

import { bareRequest } from './kevo-fun';

export type CoinOutcome = 'heads' | 'tails';

export interface CoinFlipResult {
  outcome: CoinOutcome;
  speech: string;
}

export interface NumberPickResult {
  value: number;
  min: number;
  max: number;
  speech: string;
}

/** "flip a coin", "heads or tails", "toss a coin", "flip coin". */
export function isCoinFlipRequest(lower: string): boolean {
  const said = bareRequest(lower).toLowerCase();
  return /^(?:flip (?:a |the )?coin|heads or tails|toss (?:a |the )?coin|coin flip|coin toss)$/.test(said);
}

/** Simulates a coin flip. */
export function flipCoin(random: () => number = Math.random): CoinFlipResult {
  const outcome: CoinOutcome = random() < 0.5 ? 'heads' : 'tails';
  return {
    outcome,
    speech: `I flipped a coin and got ${outcome}, sir.`,
  };
}

/**
 * "pick a number between 1 and 10", "pick a number from 5 to 50", "random number between 1 and 100".
 */
export function parseNumberPickRequest(lower: string): { min: number; max: number } | null {
  const said = bareRequest(lower).toLowerCase();
  const m = /^(?:pick|choose|give me|generate)(?: a)? (?:random )?number (?:between|from) (\d+) (?:and|to) (\d+)$/.exec(said)
    || /^(?:random )?number (?:between|from) (\d+) (?:and|to) (\d+)$/.exec(said);
  if (!m) return null;
  const a = parseInt(m[1], 10);
  const b = parseInt(m[2], 10);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return { min: Math.min(a, b), max: Math.max(a, b) };
}

/** Picks a random integer between min and max inclusive. */
export function pickNumber(min: number, max: number, random: () => number = Math.random): NumberPickResult {
  const low = Math.min(min, max);
  const high = Math.max(min, max);
  const value = Math.floor(random() * (high - low + 1)) + low;
  return {
    value,
    min: low,
    max: high,
    speech: `I picked ${value}.`,
  };
}

export interface DiceRollResult {
  rolls: number[];
  total: number;
  sides: number;
  count: number;
  speech: string;
}

/** "roll a dice", "roll 2 dice", "roll a d20", "roll 3d6", "roll dice". */
export function isDiceRollRequest(lower: string): boolean {
  const said = bareRequest(lower).toLowerCase();
  return /^(?:roll (?:a |the )?(?:dice|die|d\d+|\d+d\d+)|roll \d+ (?:dice|die))$/.test(said);
}

export function parseDiceRollRequest(lower: string): { count: number; sides: number } | null {
  const said = bareRequest(lower).toLowerCase();
  const dnd = /(?:roll )?(?:a )?(\d+)d(\d+)/.exec(said);
  if (dnd) {
    return { count: Math.min(20, Math.max(1, parseInt(dnd[1], 10))), sides: Math.min(100, Math.max(2, parseInt(dnd[2], 10))) };
  }
  const multi = /roll (\d+) (?:dice|die)/.exec(said);
  if (multi) {
    return { count: Math.min(20, Math.max(1, parseInt(multi[1], 10))), sides: 6 };
  }
  if (/roll (?:a |the )?(?:dice|die)/.test(said)) {
    return { count: 1, sides: 6 };
  }
  const singleD = /roll (?:a )?d(\d+)/.exec(said);
  if (singleD) {
    return { count: 1, sides: Math.min(100, Math.max(2, parseInt(singleD[1], 10))) };
  }
  return null;
}

/** Rolls count dice of given sides. */
export function rollDice(count: number, sides: number, random: () => number = Math.random): DiceRollResult {
  const rolls: number[] = [];
  for (let i = 0; i < count; i++) {
    rolls.push(Math.floor(random() * sides) + 1);
  }
  const total = rolls.reduce((a, b) => a + b, 0);
  const speech = count === 1
    ? `I rolled a ${sides}-sided die and got ${rolls[0]}.`
    : `I rolled ${count} ${sides}-sided dice and got ${rolls.join(', ')} for a total of ${total}.`;
  return { rolls, total, sides, count, speech };
}
