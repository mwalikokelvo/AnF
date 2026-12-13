/**
 * Sleep Timer manager for audio/music playback in Kevo.
 * Inspired by Spotify and ElevenReader sleep timer workflows.
 * Supports setting a countdown in minutes, checking remaining time, and cancelling.
 */

import { bareRequest } from './kevo-fun';

export interface SleepTimerState {
  active: boolean;
  durationMinutes: number;
  endsAt: number;
}

let activeTimeout: ReturnType<typeof setTimeout> | null = null;
let currentTimer: SleepTimerState | null = null;

export function setSleepTimer(
  minutes: number,
  onExpire?: () => void
): { ok: boolean; speech: string; timer: SleepTimerState } {
  if (!Number.isFinite(minutes) || minutes <= 0) {
    return {
      ok: false,
      speech: 'Please specify a valid duration in minutes for the sleep timer, sir.',
      timer: { active: false, durationMinutes: 0, endsAt: 0 },
    };
  }

  if (activeTimeout) {
    clearTimeout(activeTimeout);
    activeTimeout = null;
  }

  const durationMinutes = Math.min(minutes, 480); // Cap at 8 hours
  const endsAt = Date.now() + durationMinutes * 60 * 1000;
  currentTimer = {
    active: true,
    durationMinutes,
    endsAt,
  };

  activeTimeout = setTimeout(() => {
    currentTimer = null;
    activeTimeout = null;
    if (onExpire) {
      try {
        onExpire();
      } catch {}
    }
  }, durationMinutes * 60 * 1000);

  const unit = durationMinutes === 1 ? 'minute' : 'minutes';
  return {
    ok: true,
    speech: `Sleep timer set for ${durationMinutes} ${unit}, sir. Playback will stop automatically.`,
    timer: currentTimer,
  };
}

export function getSleepTimer(): { active: boolean; remainingMinutes: number; speech: string } {
  if (!currentTimer || !currentTimer.active) {
    return {
      active: false,
      remainingMinutes: 0,
      speech: 'There is no sleep timer active right now, sir.',
    };
  }

  const remainingMs = Math.max(0, currentTimer.endsAt - Date.now());
  const remainingMinutes = Math.ceil(remainingMs / 60000);
  const unit = remainingMinutes === 1 ? 'minute' : 'minutes';
  return {
    active: true,
    remainingMinutes,
    speech: `Sleep timer has approximately ${remainingMinutes} ${unit} remaining, sir.`,
  };
}

export function cancelSleepTimer(): { ok: boolean; speech: string } {
  if (!currentTimer && !activeTimeout) {
    return {
      ok: true,
      speech: 'No sleep timer was active, sir.',
    };
  }

  if (activeTimeout) {
    clearTimeout(activeTimeout);
    activeTimeout = null;
  }
  currentTimer = null;

  return {
    ok: true,
    speech: 'Sleep timer cancelled, sir.',
  };
}

/**
 * Parses requests like "set a sleep timer for 30 minutes", "stop playing in 15 minutes",
 * "how much time left on sleep timer", "cancel sleep timer".
 */
export function parseSleepTimerRequest(
  lower: string
): { action: 'set' | 'get' | 'cancel'; minutes?: number } | null {
  const said = bareRequest(lower).toLowerCase();

  // Cancel
  if (/^(?:cancel|stop|clear|turn off) (?:the )?sleep timer$/.test(said)) {
    return { action: 'cancel' };
  }

  // Query
  if (
    /^(?:what is the |check (?:the )?|how much time (?:is )?left on (?:the )?)?sleep timer(?: status)?$/.test(said)
    || /^how long until (?:the )?sleep timer(?: ends)?$/.test(said)
  ) {
    return { action: 'get' };
  }

  // Set. A sleep timer stops playback later; it is not a countdown timer
  // (which rings) and not a pause now, so the playback noun is required
  // in both "stop … in N" forms: "stop the music in 30 minutes so I can
  // sleep", "pause playback in half an hour", "set a sleep timer for
  // thirty minutes". A bare "stop in 30 minutes" names nothing to stop,
  // so it falls through instead of pausing playback later.
  const amount = String.raw`(\d+|a|an|one|two|three|four|five|ten|fifteen|twenty|thirty|forty|forty five|fifty|sixty|ninety)`;
  const setMatch = new RegExp(String.raw`^(?:set (?:a |the )?)?sleep timer (?:for |in )?${amount} (minutes?|mins?|hours?|hrs?)$`).exec(said)
    || new RegExp(String.raw`^(?:stop|pause|turn off)(?: the)? (?:music|playback|audio|playing) in ${amount} (minutes?|mins?|hours?|hrs?)(?: so i can (?:sleep|rest))?$`).exec(said)
    || /^(?:stop|pause|turn off)(?: the)? (?:music|playback|audio|playing) in half an hour(?: so i can (?:sleep|rest))?$/.exec(said);
  if (setMatch) {
    const words: Record<string, number> = {
      a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, ten: 10,
      fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'forty five': 45,
      fifty: 50, sixty: 60, ninety: 90,
    };
    const n = setMatch[1] === undefined ? 30 : /^\d+$/.test(setMatch[1]) ? parseInt(setMatch[1], 10) : words[setMatch[1]];
    const mins = setMatch[2]?.startsWith('h') ? n * 60 : n;
    if (Number.isFinite(mins) && mins > 0) {
      return { action: 'set', minutes: mins };
    }
  }

  return null;
}
