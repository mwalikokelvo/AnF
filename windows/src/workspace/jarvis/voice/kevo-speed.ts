/**
 * Kevo: Music Hub playback speed by voice.
 * "play at 1.5x", "set the speed to 1.25", "slow down", "speed up", "normal speed",
 * "what speed is this playing at".
 *
 * Parsing, the step arithmetic and replies only. The Music Hub owns the speed
 * (the same `prefs.speed` its Speed select and chips change), so voice and the
 * hub never disagree. Only the hub's own speeds are allowed: 0.75x to 2x.
 */

import { bareRequest } from './kevo-fun';

/** The speeds the Music Hub's Speed select offers. */
export const PLAYBACK_SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;

export type SpeedRequest =
  | { kind: 'set'; speed: number }
  | { kind: 'unsupported'; asked: string }
  | { kind: 'step'; direction: 1 | -1 }
  | { kind: 'normal' }
  | { kind: 'status' };

const WORDS: Record<string, number> = {
  'three quarters': 0.75, 'three quarters of': 0.75,
  one: 1, 'one and a quarter': 1.25, 'one point two five': 1.25,
  'one and a half': 1.5, 'one point five': 1.5,
  'one and three quarters': 1.75, 'one point seven five': 1.75,
  two: 2, 'double': 2,
};

const NUMBER = '(?:\\d+(?:\\.\\d+)?|three quarters(?: of)?|one and a quarter|one point two five|one and a half|one point five|one and three quarters|one point seven five|one|two|double)';
const TIMES = '(?:\\s*(?:x|×)|\\s+times)?';

function toSpeed(raw: string): number | null {
  const t = raw.trim();
  if (t in WORDS) return WORDS[t];
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

function setOrUnsupported(raw: string): SpeedRequest {
  const n = toSpeed(raw);
  if (n !== null && (PLAYBACK_SPEEDS as readonly number[]).includes(n)) return { kind: 'set', speed: n };
  return { kind: 'unsupported', asked: raw.trim() };
}

/** Parses a playback-speed request, or null when the words are not one. */
export function parseSpeedRequest(lower: string): SpeedRequest | null {
  const said = bareRequest(lower.toLowerCase().replace(/[‘’]/g, "'").replace(/(\d),(\d)/g, '$1.$2'));
  if (!said) return null;

  if (/^(?:what(?:'s| is) (?:the |my )?(?:playback |playing )?speed(?: (?:is|of) (?:this|it|the (?:music|song|track|playback)))?|what speed is (?:this|it|the (?:music|song|track))(?: playing)?(?: at)?|how fast is (?:this|it|the (?:music|song|track)) playing)$/.test(said)) {
    return { kind: 'status' };
  }

  if (/^(?:(?:play )?(?:at )?(?:normal|regular|default) speed|(?:back to|reset(?: to)?|restore) (?:the )?(?:normal |regular |default )?speed|reset (?:the )?(?:playback )?speed)$/.test(said)) {
    return { kind: 'normal' };
  }

  if (/^(?:slow(?: it| this| the (?:music|song|track|playback|audio|book))? down|play (?:it |this )?(?:a bit |a little |more )?slower|slower|make it slower|decrease (?:the )?(?:playback )?speed)$/.test(said)) {
    return { kind: 'step', direction: -1 };
  }
  if (/^(?:speed(?: it| this| the (?:music|song|track|playback|audio|book))? up|play (?:it |this )?(?:a bit |a little |more )?faster|faster|make it faster|increase (?:the )?(?:playback )?speed)$/.test(said)) {
    return { kind: 'step', direction: 1 };
  }

  const set = new RegExp(`^(?:play (?:it |this )?(?:at|on)|set (?:the |my )?(?:playback |playing )?speed (?:to|at)|change (?:the )?(?:playback )?speed to|(?:playback |playing )?speed(?: to)?|make it) (${NUMBER})${TIMES}(?: speed)?$`).exec(said)
    || new RegExp(`^(${NUMBER})(?:\\s*(?:x|×)|\\s+times)(?: speed)?$`).exec(said);
  if (set) return setOrUnsupported(set[1]);

  return null;
}

/** The next hub speed up or down from `current`; stays at the end when there is no further step. */
export function stepSpeed(current: number, direction: 1 | -1): number {
  const speeds = PLAYBACK_SPEEDS as readonly number[];
  let i = speeds.indexOf(current);
  if (i < 0) {
    // A speed between the steps (should not happen): move to the nearest step in that direction.
    i = direction > 0 ? speeds.findIndex((s) => s > current) - 1 : speeds.filter((s) => s < current).length;
    if (direction > 0 && i < -1) i = speeds.length - 1;
  }
  const next = Math.min(speeds.length - 1, Math.max(0, i + direction));
  return speeds[next];
}

/** "1.5" -> "1.5 times", "1" -> "normal speed". */
export function speedWords(speed: number): string {
  return speed === 1 ? 'normal speed' : `${speed} times speed`;
}

export function formatSpeedReply(req: SpeedRequest, before: number, after: number): string {
  if (req.kind === 'status') return after === 1 ? 'Playing at normal speed, sir.' : `Playing at ${after} times speed, sir.`;
  if (req.kind === 'unsupported') return `The Music Hub plays from 0.75 to 2 times speed, sir: 0.75, 1, 1.25, 1.5, 1.75 or 2.`;
  if (req.kind === 'step' && before === after) {
    return req.direction > 0 ? `Already at the fastest speed, 2 times, sir.` : `Already at the slowest speed, 0.75 times, sir.`;
  }
  if (before === after) return after === 1 ? 'Already playing at normal speed, sir.' : `Already playing at ${after} times speed, sir.`;
  return after === 1 ? 'Back to normal speed, sir.' : `Playing at ${after} times speed, sir.`;
}
