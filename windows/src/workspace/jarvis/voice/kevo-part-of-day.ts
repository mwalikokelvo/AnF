/**
 * Kevo part-of-day: "is it morning", "what part of the day is it", "is it afternoon".
 * Uses local system clock. Nothing is sent anywhere.
 */

import { bareRequest } from './kevo-fun';

/**
 * True when the request asks for the current part of the day.
 */
export function parsePartOfDayRequest(lower: string): boolean {
  const said = bareRequest(lower);
  return /^(?:is it |what(?:'s| is) the )?(?:part of the day|morning|afternoon|evening)(?: now| right now)?$/.test(said)
    || /^(?:what part of the day is it)(?: now)?$/.test(said);
}

/**
 * Morning: 5:00–11:59, afternoon: 12:00–17:59, evening: 18:00–4:59.
 */
export function partOfDay(now: Date = new Date()): string {
  const hour = now.getHours();
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 18) return 'afternoon';
  return 'evening';
}

export function answerPartOfDay(now: Date = new Date()): string {
  return `It is ${partOfDay(now)}.`;
}
