/**
 * Kevo current minute: "what minute is it", "current minute".
 * Local clock only.
 */

import { bareRequest } from './kevo-fun';

export function parseMinuteRequest(lower: string): boolean {
  const said = bareRequest(lower);
  return /^(?:what minute is it|current minute|what is the minute)(?: now)?$/.test(said);
}

export function currentMinute(now: Date = new Date()): number {
  return now.getMinutes();
}

export function answerMinute(now: Date = new Date()): string {
  return `It is minute ${currentMinute(now)}.`;
}
