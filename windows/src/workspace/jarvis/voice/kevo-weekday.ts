/**
 * Kevo is-weekday: "is it a weekday", "is today a work day".
 * Monday–Friday is weekday. Local clock only.
 */

import { bareRequest } from './kevo-fun';

export function parseWeekdayRequest(lower: string): boolean {
  const said = bareRequest(lower);
  return /^(?:is it a weekday|is today a weekday|is it a work day)(?: today| now)?$/.test(said);
}

export function isWeekday(now: Date = new Date()): boolean {
  const day = now.getDay();
  return day >= 1 && day <= 5;
}

export function answerWeekday(now: Date = new Date()): string {
  return isWeekday(now) ? 'Yes, it is a weekday.' : 'No, it is the weekend.';
}
