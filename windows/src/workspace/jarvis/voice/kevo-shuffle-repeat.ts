/**
 * Kevo: voice shuffle / repeat.
 * "shuffle the queue", "turn shuffle off", "repeat this song", "repeat all",
 * "turn repeat off", "is shuffle on".
 *
 * Pure parsing and speech only: the Music Hub owns the real queue and
 * playback state, and these requests call the same shuffle/repeat state
 * changes as the hub's Shuffle and Repeat buttons. Canonical pick for
 * audit row 30: the grok/kevo-spotify-weather-controls family (its volume
 * half already landed as parseVolumeRequest; shuffle/repeat never did).
 *
 * Bare "repeat" is deliberately NOT a repeat request: in the dispatcher it
 * means "say that again".
 */

import { bareRequest } from './kevo-fun';
import type { RepeatMode } from '../../audio-queue';

export type RepeatRequest = RepeatMode | 'cycle';

export type ShuffleRepeatRequest =
  | { kind: 'shuffle'; on?: boolean }
  | { kind: 'repeat'; mode: RepeatRequest }
  | { kind: 'modes' };

/**
 * Parses a shuffle/repeat request, or null. Bare "repeat" / "repeat that"
 * return null on purpose: the dispatcher hears those as "say that again".
 */
export function parseShuffleRepeatRequest(lower: string): ShuffleRepeatRequest | null {
  const said = bareRequest(lower);
  if (!said) return null;

  const modes = /^is (?:shuffle|repeat) (?:on|off|enabled)$/.test(said)
    || /^what(?:'s| is) the (?:shuffle|repeat)(?: mode| setting)?$/.test(said)
    || /^(?:shuffle|repeat) status$/.test(said)
    || /^what are (?:the |my )?(?:shuffle and repeat|repeat and shuffle) (?:settings|modes?)$/.test(said);
  if (modes) return { kind: 'modes' };

  const shuffleOff = /^(?:turn shuffle off|turn off shuffle|shuffle off|disable shuffle|stop shuffling)$/.test(said);
  if (shuffleOff) return { kind: 'shuffle', on: false };
  const shuffleOn = /^(?:turn shuffle on|turn on shuffle|shuffle on|enable shuffle)$/.test(said);
  if (shuffleOn) return { kind: 'shuffle', on: true };
  const shuffle = /^(?:shuffle(?: the)? (?:music|queue|songs?|tracks?|playlist|remaining)?|shuffle|mix (?:up )?(?:the )?(?:music|queue|songs?|tracks?))$/.test(said);
  if (shuffle) return { kind: 'shuffle' };

  const repeatOff = /^(?:repeat off|turn repeat off|turn off repeat|stop repeating|don't repeat|do not repeat|disable repeat)$/.test(said);
  if (repeatOff) return { kind: 'repeat', mode: 'off' };
  const repeatOn = /^(?:turn repeat on|turn on repeat|repeat on|enable repeat)$/.test(said);
  if (repeatOn) return { kind: 'repeat', mode: 'all' };
  const repeatTrack = /^(?:repeat (?:this|the) (?:song|track)|repeat this|play (?:this|the) (?:song|track) (?:on repeat|again))$/.test(said);
  if (repeatTrack) return { kind: 'repeat', mode: 'track' };
  const repeatAll = /^(?:repeat all|repeat everything|repeat (?:the )?(?:whole )?(?:queue|playlist|album)|repeat all (?:songs?|tracks?))$/.test(said);
  if (repeatAll) return { kind: 'repeat', mode: 'all' };

  return null;
}

/** "Shuffle on, sir." / "Shuffle off, sir." */
export function formatShuffleResult(on: boolean): string {
  return on ? 'Shuffle on, sir.' : 'Shuffle off, sir.';
}

/** Spoken reply for the repeat mode that is now in effect. */
export function formatRepeatResult(mode: RepeatMode): string {
  if (mode === 'track') return 'Repeating this song, sir.';
  if (mode === 'all') return 'Repeating all tracks, sir.';
  return 'Repeat off, sir.';
}

/** "Shuffle is on and repeat is set to this song, sir." */
export function formatPlaybackModes(shuffle: boolean, repeat: RepeatMode): string {
  const repeatPart = repeat === 'track' ? 'repeat is set to this song' : repeat === 'all' ? 'repeat is set to all' : 'repeat is off';
  return `Shuffle is ${shuffle ? 'on' : 'off'} and ${repeatPart}, sir.`;
}
