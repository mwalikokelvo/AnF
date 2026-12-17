// In-memory, same-window now-playing surface. The music hub publishes on
// its existing paint path (push, AGENTS.md rule 4 — no polling, no
// storage, nothing leaves the window); the island subscribes.
import type { NowPlaying } from './notch-core';

export interface PlayerControls { previous(): void; toggle(): void; next(): void }

let track: NowPlaying | null = null;
let controls: PlayerControls | undefined;
const listeners = new Set<() => void>();

export function publishNowPlaying(next: NowPlaying | null, player: PlayerControls): void {
  controls = player;
  const changed = JSON.stringify([next?.title, next?.artist, next?.playing]) !==
    JSON.stringify([track?.title, track?.artist, track?.playing]);
  const moved = Math.abs((next?.positionSec ?? 0) - (track?.positionSec ?? 0)) >= 0.5;
  track = next;
  if (changed || moved) for (const fn of listeners) fn();
}

export const readNowPlaying = (): NowPlaying | null => track;
export const readPlayerControls = (): PlayerControls | undefined => controls;

export function onNowPlaying(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
