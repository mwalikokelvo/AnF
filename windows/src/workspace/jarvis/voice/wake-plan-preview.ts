import { planWake } from '../../../../../shared/domain/wake-ladder.js';
import { parseTimeOfDay } from './jarvis-schedule';

const PREFIX = /^(?:(?:hey\s+)?kevo[,\s]+)?(?:please\s+)?plan\s+my\s+wake\b/i;
const EXAMPLE = 'Preview only — no alarm set. Type: plan my wake tomorrow at 6 AM for 8 AM, prep 30 minutes, travel 20 minutes, buffer 0 minutes.';

// Require explicit day, clock periods, and all durations. A malformed
// preview stays local instead of falling through to the model.
export function isWakePlanPreview(request: string): boolean {
  return /\bplan\s+my\s+wake\b/i.test(request);
}

function exactClock(value: string): { hours: number; minutes: number } | null {
  if (!/^(?:(?:0?[1-9]|1[0-2])(?::[0-5]\d)?\s*(?:am|pm)|noon|midnight)$/i.test(value)) return null;
  return parseTimeOfDay(value);
}

function onDay(day: Date, clock: { hours: number; minutes: number }): number | null {
  const d = new Date(day);
  d.setHours(clock.hours, clock.minutes, 0, 0);
  const matches = (t: Date) => t.getFullYear() === day.getFullYear() &&
    t.getMonth() === day.getMonth() && t.getDate() === day.getDate() &&
    t.getHours() === clock.hours && t.getMinutes() === clock.minutes;
  if (!matches(d)) return null; // nonexistent local wall-clock time
  // A repeated wall-clock time must not silently choose its first offset.
  for (let delta = -180; delta <= 180; delta++) {
    if (delta && matches(new Date(d.getTime() + delta * 60_000))) return null;
  }
  return d.getTime();
}

function dateAndTime(ms: number): string {
  return new Date(ms).toLocaleString(undefined, {
    weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  });
}

export function previewWakePlan(request: string, now = new Date()): string | null {
  if (!isWakePlanPreview(request)) return null;
  if (!PREFIX.test(request.trim())) return EXAMPLE;
  const body = request.trim().replace(PREFIX, '').trim().replace(/[.!?]+$/, '');
  const match = /^(today|tomorrow) at (.+?) for (.+?),?\s+prep (\d{1,3}) minutes?,?\s+travel (\d{1,3}) minutes?,?\s+buffer (\d{1,3}) minutes?$/i.exec(body);
  if (!match) return EXAMPLE;
  const [, when, wakeText, commitmentText, prep, travel, buffer] = match;
  const wake = exactClock(wakeText.trim());
  const commitment = exactClock(commitmentText.trim());
  if (!wake || !commitment) return EXAMPLE;
  const day = new Date(now);
  if (when.toLowerCase() === 'tomorrow') day.setDate(day.getDate() + 1);
  const wakeAt = onDay(day, wake);
  const firstCommitmentAt = onDay(day, commitment);
  if (wakeAt === null || firstCommitmentAt === null) {
    return 'Preview only — no alarm set. One clock time is ambiguous or unavailable on that date. Choose another time.';
  }
  if (wakeAt <= now.getTime() || firstCommitmentAt <= now.getTime()) {
    return 'Preview only — no alarm set. Both times must be in the future on the stated day.';
  }
  const plan = planWake({ wakeAt, firstCommitmentAt, prepMinutes: Number(prep),
    travelMinutes: Number(travel), bufferMinutes: Number(buffer) });
  if (plan.leaveBy === null || plan.latestWake === null) return EXAMPLE;
  return `Preview only — no alarm set. Leave by ${dateAndTime(plan.leaveBy)}. Latest wake: ${dateAndTime(plan.latestWake)}. ${plan.summary}`;
}
