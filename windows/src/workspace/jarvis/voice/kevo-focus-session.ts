/**
 * Voice-driven focus / Pomodoro sessions for Kevo.
 * Inspired by Alexa routines and Gemini Tasks: start, status, extend, cancel.
 * Fully offline. From Grok research branch 2026-12.
 */

function bareRequest(lower: string): string {
  return lower
    .replace(/[.!?]+$/, '')
    .trim()
    .replace(/^kevo[\s,]+/, '')
    .replace(/^(?:(?:can|could|would|will) you(?: please)?|please)[\s,]+/, '')
    .replace(/[\s,]+(?:please|kevo|for me)$/, '');
}

export type FocusSession = {
  minutes: number;
  startedAt: number;
  endsAt: number;
  label: string;
};

let active: FocusSession | null = null;
const DEFAULT_MINUTES = 25;

/** "start a focus session", "pomodoro 45 minutes", "focus for 20 minutes". */
export function parseFocusStart(lower: string): { minutes: number; label: string } | null {
  const said = bareRequest(lower);
  const m =
    /^(?:start |begin )?(?:a |an )?(?:focus(?: session)?|pomodoro(?: session)?)(?: for)?(?: (\d{1,3})(?: ?minutes?)?)?$/.exec(said) ||
    /^(?:focus|pomodoro) for (\d{1,3})(?: ?minutes?)?$/.exec(said);
  if (!m) return null;
  const minutes = m[1] ? Math.min(180, Math.max(1, Number(m[1]))) : DEFAULT_MINUTES;
  return { minutes, label: minutes === 25 ? 'pomodoro' : 'focus' };
}

export function isFocusStatusRequest(lower: string): boolean {
  const said = bareRequest(lower);
  return /^(?:(?:how much |how long )?(?:focus|pomodoro)(?: time| session)? (?:left|remaining)|(?:focus|pomodoro) status|is (?:my )?(?:focus|pomodoro)(?: session)? (?:still )?(?:running|active)|time left on (?:focus|pomodoro))$/.test(said);
}

export function isFocusCancelRequest(lower: string): boolean {
  const said = bareRequest(lower);
  return /^(?:(?:cancel|stop|end|quit) (?:the |my )?(?:focus|pomodoro)(?: session)?)$/.test(said);
}

export function parseFocusExtend(lower: string): number | null {
  const said = bareRequest(lower);
  const m =
    /^(?:extend|add)(?: (?:the |my )?(?:focus|pomodoro)(?: session)?)?(?: by)? (\d{1,3})(?: ?minutes?)?$/.exec(said) ||
    /^(?:add|extend) (\d{1,3})(?: ?minutes?)?(?: to (?:the |my )?(?:focus|pomodoro))?$/.exec(said);
  if (!m) return null;
  return Math.min(60, Math.max(1, Number(m[1])));
}

export function startFocusSession(minutes: number, label = 'focus', now = Date.now()): FocusSession {
  active = { minutes, startedAt: now, endsAt: now + minutes * 60_000, label };
  return active;
}

export function getFocusSession(now = Date.now()): FocusSession | null {
  if (!active) return null;
  if (now >= active.endsAt) {
    active = null;
    return null;
  }
  return active;
}

export function cancelFocusSession(): boolean {
  if (!active) return false;
  active = null;
  return true;
}

export function extendFocusSession(extraMinutes: number, now = Date.now()): FocusSession | null {
  const session = getFocusSession(now);
  if (!session) return null;
  session.endsAt += extraMinutes * 60_000;
  session.minutes += extraMinutes;
  active = session;
  return session;
}

export function formatFocusStatus(session: FocusSession | null, now = Date.now()): string {
  if (!session) return 'No focus session is running, sir.';
  const leftMin = Math.ceil(Math.max(0, session.endsAt - now) / 60_000);
  if (leftMin <= 0) return 'Your focus session just ended, sir.';
  return `Focus session running: about ${leftMin} minute${leftMin === 1 ? '' : 's'} left of ${session.minutes}, sir.`;
}

export function formatFocusStarted(session: FocusSession): string {
  return `Focus session started for ${session.minutes} minutes, sir. I will keep time.`;
}

export function _resetFocusSessionForTests(): void {
  active = null;
}
