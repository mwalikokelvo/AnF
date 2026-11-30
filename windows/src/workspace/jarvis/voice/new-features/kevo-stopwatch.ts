/**
 * Kevo Stopwatch — offline countdown-free elapsed time tracker.
 * Matches common voice assistant stopwatch behavior: start, pause, resume, lap, reset, status.
 * No network. Pure local state.
 */

export interface StopwatchState {
  running: boolean;
  startedAt: number | null;
  accumulatedMs: number;
  laps: number[];
}

let state: StopwatchState = {
  running: false,
  startedAt: null,
  accumulatedMs: 0,
  laps: [],
};

export function startStopwatch(): string {
  if (state.running) return 'Stopwatch is already running.';
  state.running = true;
  state.startedAt = Date.now();
  return 'Stopwatch started.';
}

export function pauseStopwatch(): string {
  if (!state.running) return 'Stopwatch is not running.';
  state.accumulatedMs += Date.now() - (state.startedAt || 0);
  state.running = false;
  state.startedAt = null;
  return `Stopwatch paused at ${formatMs(state.accumulatedMs)}.`;
}

export function resetStopwatch(): string {
  state = { running: false, startedAt: null, accumulatedMs: 0, laps: [] };
  return 'Stopwatch reset.';
}

export function lapStopwatch(): string {
  if (!state.running) return 'Start the stopwatch first.';
  const now = Date.now();
  const total = state.accumulatedMs + (now - (state.startedAt || 0));
  state.laps.push(total);
  return `Lap ${state.laps.length}: ${formatMs(total)}.`;
}

export function stopwatchStatus(): string {
  const total = state.running
    ? state.accumulatedMs + (Date.now() - (state.startedAt || 0))
    : state.accumulatedMs;
  const status = state.running ? 'running' : 'paused';
  return `Stopwatch is ${status} at ${formatMs(total)}. ${state.laps.length} laps.`;
}

function formatMs(ms: number): string {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const remS = s % 60;
  const remMs = ms % 1000;
  return `${m}:${String(remS).padStart(2, '0')}.${String(remMs).padStart(3, '0')}`;
}

export function getStopwatchState(): StopwatchState {
  return { ...state, laps: [...state.laps] };
}
