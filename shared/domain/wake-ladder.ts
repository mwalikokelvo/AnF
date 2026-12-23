// Wake ladder — pure, deterministic core.
//
// Two jobs, no I/O, no model, no clock of its own (callers pass times in):
// 1. Back-time a morning: from a first commitment, prep and travel minutes
//    the caller actually supplied, derive leave-by and latest wake, and say
//    plainly when an input is missing instead of inventing one.
// 2. Escalate a wake alarm so it never ends in silence: gentle, then a
//    spoken briefing, then firm, then a repeating loud stage that only a
//    real response stops. Snoozes are capped; past the cap the ladder
//    climbs instead of snoozing again.
//
// All arithmetic is epoch milliseconds, so daylight-saving and timezone
// wall-clock shifts cannot move a derived time. Formatting for speech or
// screen is the caller's job; this core returns numbers and one honest
// summary line built only from supplied facts.

export type WakePlanState = 'ok' | 'tight' | 'late' | 'unknown' | 'invalid';

export interface WakePlanInput {
  /** Planned wake time, epoch ms. */
  wakeAt: number;
  /** First commitment start, epoch ms. Absent means leave-by is unknown. */
  firstCommitmentAt?: number;
  /** Minutes to get ready after waking. Absent means unknown, never guessed. */
  prepMinutes?: number;
  /** Minutes of travel to the commitment. Absent means unknown. */
  travelMinutes?: number;
  /** Extra safety margin before the commitment. Default 0. */
  bufferMinutes?: number;
  /** Slack at or below this many minutes counts as tight. Default 10. */
  tightSlackMinutes?: number;
}

export interface WakePlan {
  state: WakePlanState;
  /** Epoch ms to leave by, or null when it cannot be derived honestly. */
  leaveBy: number | null;
  /** Latest wake that still fits prep + travel + buffer, or null. */
  latestWake: number | null;
  /** Minutes between planned wake and latest wake; negative means late. */
  slackMinutes: number | null;
  /** Inputs that were missing, by name. Empty when the plan is complete. */
  missing: string[];
  /** One line, built only from supplied facts. Safe to speak as-is. */
  summary: string;
}

const MINUTE_MS = 60_000;

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function validMinutes(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0;
}

export function planWake(input: WakePlanInput): WakePlan {
  const missing: string[] = [];
  if (!isFiniteNumber(input?.wakeAt)) missing.push('wake time');
  if (!isFiniteNumber(input?.firstCommitmentAt)) missing.push('first commitment');
  if (!validMinutes(input?.prepMinutes)) missing.push('prep minutes');
  if (!validMinutes(input?.travelMinutes)) missing.push('travel minutes');
  const buffer = input?.bufferMinutes === undefined ? 0 : input.bufferMinutes;
  const tightSlack =
    input?.tightSlackMinutes === undefined ? 10 : input.tightSlackMinutes;
  if (!validMinutes(buffer) || !validMinutes(tightSlack)) {
    return {
      state: 'invalid',
      leaveBy: null,
      latestWake: null,
      slackMinutes: null,
      missing,
      summary: 'Wake plan is invalid: buffer and tight-slack minutes must be zero or more.',
    };
  }
  if (missing.length > 0) {
    return {
      state: 'unknown',
      leaveBy: null,
      latestWake: null,
      slackMinutes: null,
      missing,
      summary: `Wake plan incomplete: missing ${missing.join(', ')}. No leave-by time invented.`,
    };
  }
  const commitment = input.firstCommitmentAt as number;
  const prep = input.prepMinutes as number;
  const travel = input.travelMinutes as number;
  const leaveBy = commitment - (travel + buffer) * MINUTE_MS;
  const latestWake = leaveBy - prep * MINUTE_MS;
  const slackExact = (latestWake - input.wakeAt) / MINUTE_MS;
  const slackMinutes = Math.round(slackExact);
  const state: WakePlanState =
    slackExact < 0 ? 'late' : slackExact <= tightSlack ? 'tight' : 'ok';
  const summary =
    state === 'late'
      ? `Planned wake is ${Math.max(1, -slackMinutes)} minutes past the latest wake that fits prep and travel.`
      : state === 'tight'
        ? `Wake plan is tight: ${slackMinutes} minutes of slack before prep and travel.`
        : `Wake plan fits with ${slackMinutes} minutes of slack.`;
  return { state, leaveBy, latestWake, slackMinutes, missing, summary };
}

export type WakeStage = 'gentle' | 'briefing' | 'firm' | 'loud-repeat' | 'done';

export interface WakeEscalationInput {
  stage: WakeStage;
  /** True only when the user actually responded (spoke, tapped awake). */
  responded: boolean;
  /** Snoozes already taken this morning. */
  snoozes?: number;
  /** Snooze cap before the ladder climbs instead. Default 2. */
  maxSnoozes?: number;
  /** True when the user asked to snooze at the current stage. */
  snoozeRequested?: boolean;
}

export interface WakeEscalation {
  stage: WakeStage;
  /** Minutes to wait at the returned stage before escalating again; null when done. */
  nextInMinutes: number | null;
  /** True when a snooze request was refused because the cap was hit. */
  snoozeRefused: boolean;
  /** One line explaining the move, safe to speak or log. */
  reason: string;
}

const STAGE_ORDER: WakeStage[] = ['gentle', 'briefing', 'firm', 'loud-repeat'];
const STAGE_DELAY_MINUTES: Record<string, number> = {
  gentle: 3,
  briefing: 4,
  firm: 3,
  'loud-repeat': 5,
};

export function nextWakeStage(input: WakeEscalationInput): WakeEscalation {
  if (input?.stage === 'done' && !input?.snoozeRequested) {
    return {
      stage: 'done',
      nextInMinutes: null,
      snoozeRefused: false,
      reason: 'Wake ladder already done; it does not restart.',
    };
  }
  if (input?.responded && !input?.snoozeRequested) {
    return {
      stage: 'done',
      nextInMinutes: null,
      snoozeRefused: false,
      reason: 'Response received; wake ladder stops.',
    };
  }
  const current: WakeStage = STAGE_ORDER.includes(input?.stage)
    ? input.stage
    : 'gentle';
  const snoozes = validMinutes(input?.snoozes) ? Math.floor(input.snoozes as number) : 0;
  const maxSnoozes =
    input?.maxSnoozes === undefined
      ? 2
      : validMinutes(input.maxSnoozes)
        ? Math.floor(input.maxSnoozes)
        : 2;
  if (input?.snoozeRequested && snoozes < maxSnoozes && current !== 'loud-repeat') {
    return {
      stage: current,
      nextInMinutes: 9,
      snoozeRefused: false,
      reason: `Snooze ${snoozes + 1} of ${maxSnoozes}; same stage repeats in 9 minutes.`,
    };
  }
  const snoozeRefused = Boolean(input?.snoozeRequested);
  const index = STAGE_ORDER.indexOf(current);
  const next = STAGE_ORDER[Math.min(index + 1, STAGE_ORDER.length - 1)];
  return {
    stage: next,
    nextInMinutes: STAGE_DELAY_MINUTES[next],
    snoozeRefused,
    reason: snoozeRefused
      ? current === 'loud-repeat'
        ? 'No snooze at the loud stage; it repeats until a response.'
        : 'Snooze cap reached; ladder climbs instead of snoozing again.'
      : next === 'loud-repeat' && current === 'loud-repeat'
        ? 'No response yet; loud stage repeats. The alarm does not end in silence.'
        : `No response at ${current}; climbing to ${next}.`,
  };
}
