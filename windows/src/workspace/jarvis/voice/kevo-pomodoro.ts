/**
 * Kevo Pomodoro voice wiring: spoken control for the Pomodoro engine
 * (`windows/src/workspace/pomodoro.ts`) already used by the dashboard.
 * The engine is the real one — this module only owns the voice phrasing
 * and a single shared session, so the dashboard timer and the voice timer
 * are the same timer. No duplicate engine (the `grok/*` branches each
 * shipped their own simpler one).
 *
 * Phrases: "start a pomodoro", "start a pomodoro for 25 minutes",
 * "start a 10 minute focus", "focus for 25 minutes", "take a break",
 * "pomodoro status", "extend my pomodoro by 5 minutes",
 * "pause / resume / cancel the pomodoro".
 */

import { PomodoroSession, type PomodoroMode } from '../../pomodoro';
import { bareRequest } from './kevo-fun';

export type PomodoroVoiceRequest =
  | { action: 'start'; minutes: number; label?: string; mode: PomodoroMode }
  | { action: 'status' }
  | { action: 'extend'; minutes: number }
  | { action: 'cancel' }
  | { action: 'pause' }
  | { action: 'resume' };

export const DEFAULT_POMODORO_MINUTES = 25;
const MAX_POMODORO_MINUTES = 240;

let session: PomodoroSession | null = null;
let onComplete: ((message: string) => void) | null = null;
let announcedKey = '';
// Mode of the interval that was running before the latest engine
// notification. completeSession() switches `mode` to the NEXT interval
// before notifying, so the completed status must name this mode, not
// the current one. Updated on every non-completed notification (the
// subscribe callback also fires immediately with the starting mode,
// and ticks keep it current until the interval completes).
let lastRunningMode: PomodoroMode = 'focus';

function modeLabel(mode: PomodoroMode): string {
  return mode === 'focus' ? 'focus' : mode === 'short-break' ? 'short break' : 'long break';
}

function formatRemaining(remainingSeconds: number): string {
  if (remainingSeconds < 60) {
    return `${remainingSeconds} second${remainingSeconds === 1 ? '' : 's'}`;
  }
  const minutes = Math.ceil(remainingSeconds / 60);
  return `about ${minutes} minute${minutes === 1 ? '' : 's'}`;
}

/**
 * Parses a spoken Pomodoro request. Null for anything else — in
 * particular "set a timer for 25 minutes" is not a Pomodoro request and
 * must keep reaching the generic countdown timer.
 */
export function parsePomodoroRequest(lower: string): PomodoroVoiceRequest | null {
  const said = bareRequest(lower).toLowerCase();

  const cancelMatch = /^(?:cancel|stop|clear|end)(?: the| my)? (?:pomodoro|focus timer|focus)$/.exec(said);
  if (cancelMatch) return { action: 'cancel' };

  const pauseMatch = /^pause(?: the| my)? (?:pomodoro|focus timer|focus)$/.exec(said);
  if (pauseMatch) return { action: 'pause' };

  const resumeMatch = /^(?:resume|continue|unpause)(?: the| my)? (?:pomodoro|focus timer|focus)$/.exec(said);
  if (resumeMatch) return { action: 'resume' };

  if (
    /^(?:pomodoro|focus timer|focus)(?: status)?$/.test(said)
    || /^(?:what(?:'s| is)|how much time(?: is)? left on|how long(?: is)? left on)(?: the| my)? (?:pomodoro|focus timer)$/.test(said)
    || /^how long (?:is )?left (?:on|in)(?: the| my)? (?:pomodoro|focus timer)$/.test(said)
    || /^how much focus time(?: is)? left$/.test(said)
  ) {
    return { action: 'status' };
  }

  const extendMatch =
    /^extend(?: the| my)? (?:pomodoro|focus timer|focus)(?: by)? (\d+) (?:minutes?|mins?)$/.exec(said)
    || /^add (\d+) (?:minutes?|mins?) to(?: the| my)? (?:pomodoro|focus timer|focus)$/.exec(said);
  if (extendMatch) {
    const minutes = parseInt(extendMatch[1], 10);
    if (Number.isFinite(minutes) && minutes > 0) return { action: 'extend', minutes };
    return null;
  }

  const breakMatch = /^(?:start|take)(?: a)? (short break|long break|break)(?: for (\d+) (?:minutes?|mins?))?$/.exec(said);
  if (breakMatch) {
    const mode: PomodoroMode = breakMatch[1] === 'long break' ? 'long-break' : 'short-break';
    const minutes = breakMatch[2] ? parseInt(breakMatch[2], 10) : mode === 'long-break' ? 15 : 5;
    return { action: 'start', minutes, mode };
  }

  // "start a 25 minute Pomodoro for reading" names the length first and the
  // label after "for"; "start a pomodoro for 25 minutes for reading" does
  // both with "for". Either way the label is what the focus is on.
  const amount = String.raw`(\d+|five|ten|fifteen|twenty|twenty five|thirty|forty five|fifty|sixty)`;
  const startMatch =
    new RegExp(String.raw`^(?:start|begin|set)(?: a| an)? (?:pomodoro|focus(?: timer)?)(?: for ${amount} (?:minutes?|mins?))?(?: (?:to|for) (.+))?$`).exec(said)
    || new RegExp(String.raw`^(?:start|begin)(?: a)? ${amount}[ -]?minute (?:pomodoro|focus(?: timer)?)(?: (?:to|for) (.+))?$`).exec(said)
    || new RegExp(String.raw`^focus for ${amount} (?:minutes?|mins?)(?: (?:to|for) (.+))?$`).exec(said)
    || new RegExp(String.raw`^pomodoro(?: for ${amount} (?:minutes?|mins?))?(?: (?:to|for) (.+))?$`).exec(said);
  if (startMatch) {
    const words: Record<string, number> = {
      five: 5, ten: 10, fifteen: 15, twenty: 20, 'twenty five': 25,
      thirty: 30, 'forty five': 45, fifty: 50, sixty: 60,
    };
    const minutes = startMatch[1]
      ? /^\d+$/.test(startMatch[1]) ? parseInt(startMatch[1], 10) : words[startMatch[1]]
      : DEFAULT_POMODORO_MINUTES;
    const label = startMatch[2]?.trim() || undefined;
    // Out-of-range lengths still parse: the engine caps above
    // MAX_POMODORO_MINUTES (and says so) and asks for a length at zero.
    // Returning null here sent "start a pomodoro for 300 minutes" to the
    // open-app branch, which tried to launch an app of that name.
    if (!Number.isFinite(minutes)) return null;
    return { action: 'start', minutes, label, mode: 'focus' };
  }

  return null;
}

function listenForCompletion(next: PomodoroSession): void {
  announcedKey = '';
  next.subscribe((status) => {
    if (status.state !== 'completed') {
      lastRunningMode = status.mode;
      return;
    }
    const key = `${status.mode}:${status.completedFocusCount}`;
    if (key === announcedKey) return;
    announcedKey = key;
    if (!onComplete) return;
    if (status.mode === 'short-break' || status.mode === 'long-break') {
      const breakMinutes = Math.round(status.total / 60);
      onComplete(`Focus complete, sir. Time for a ${breakMinutes}-minute break.`);
    } else {
      onComplete('Break over, sir. Ready to focus?');
    }
  });
}

/**
 * Starts a Pomodoro (or break) on the shared session. Returns the spoken
 * reply. `onDone` is called once when the interval completes, so Kevo
 * can announce it; pass the dispatcher's `announce`.
 */
export function startPomodoroVoice(
  minutes = DEFAULT_POMODORO_MINUTES,
  label?: string,
  mode: PomodoroMode = 'focus',
  onDone?: (message: string) => void,
): string {
  if (!Number.isFinite(minutes) || minutes <= 0) {
    return 'Please pick a length in minutes for the pomodoro, sir.';
  }
  if (session && session.getStatus().state === 'running') {
    return 'A pomodoro is already running, sir. Say pomodoro status to check it, or cancel it first.';
  }
  const capped = Math.min(minutes, MAX_POMODORO_MINUTES);
  const config =
    mode === 'focus'
      ? { focusMinutes: capped }
      : mode === 'short-break'
        ? { shortBreakMinutes: capped }
        : { longBreakMinutes: capped };
  session = new PomodoroSession(config);
  if (onDone) onComplete = onDone;
  listenForCompletion(session);
  session.setMode(mode, label);
  session.start();
  const cappedNote = capped !== minutes ? ` (capped at ${MAX_POMODORO_MINUTES} minutes)` : '';
  const labelNote = label ? ` to ${label}` : '';
  return mode === 'focus'
    ? `Pomodoro started: ${capped} minutes of focus${labelNote}, sir.${cappedNote}`
    : `${mode === 'long-break' ? 'Long' : 'Short'} break started: ${capped} minutes, sir.${cappedNote}`;
}

export function getPomodoroVoiceStatus(): string {
  if (!session) return 'No pomodoro is running, sir.';
  const status = session.getStatus();
  if (status.state === 'idle') return 'No pomodoro is running, sir.';
  const left = formatRemaining(status.remaining);
  const done = status.completedFocusCount > 0
    ? ` ${status.completedFocusCount} focus session${status.completedFocusCount === 1 ? '' : 's'} completed so far.`
    : '';
  if (status.state === 'paused') return `${modeLabel(status.mode)} timer paused with ${left} left, sir.${done}`;
  if (status.state === 'completed') return `${modeLabel(lastRunningMode)} finished, sir.${done}`;
  return `${modeLabel(status.mode)} timer has ${left} left, sir.${done}`;
}

export function extendPomodoroVoice(minutes: number): string {
  if (!session || !session.extend(minutes)) {
    return 'No pomodoro is running to extend, sir.';
  }
  const status = session.getStatus();
  return `Added ${minutes} minutes, sir. ${formatRemaining(status.remaining)} left on the ${modeLabel(status.mode)} timer.`;
}

export function pausePomodoroVoice(): string {
  if (!session) return 'No pomodoro is running, sir.';
  const status = session.getStatus();
  if (status.state !== 'running') return 'The pomodoro is not running right now, sir.';
  session.pause();
  return `Pomodoro paused with ${formatRemaining(status.remaining)} left, sir.`;
}

export function resumePomodoroVoice(): string {
  if (!session) return 'No pomodoro is running, sir.';
  const status = session.getStatus();
  if (status.state !== 'paused') return 'The pomodoro is not paused, sir.';
  session.start();
  return `Pomodoro resumed, sir. ${formatRemaining(status.remaining)} left.`;
}

export function cancelPomodoroVoice(): string {
  if (!session) return 'No pomodoro is running, sir.';
  const status = session.getStatus();
  if (status.state === 'idle') return 'No pomodoro is running, sir.';
  session.pause();
  session.reset();
  return 'Pomodoro cancelled, sir.';
}
