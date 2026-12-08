/**
 * Kevo Stopwatch — offline elapsed-time tracker.
 * Moved out of `new-features/` from `grok/kevo-new-capabilities` (audit #20)
 * into the voice dir, unchanged in shape: start, pause, lap, reset, status.
 * Elapsed time is real (`Date.now()` differences, never a fake timer), and
 * `stopStopwatch` is the voice "stop the stopwatch" form of pausing.
 * State is session-local by design, like the sleep timer: a stopwatch
 * measures the current run, it is not a record to persist.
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
  const resuming = state.accumulatedMs > 0;
  state.running = true;
  state.startedAt = Date.now();
  return resuming ? `Stopwatch resumed at ${formatMs(state.accumulatedMs)}.` : 'Stopwatch started.';
}

export function pauseStopwatch(): string {
  if (!state.running) return 'Stopwatch is not running.';
  state.accumulatedMs += Date.now() - (state.startedAt || 0);
  state.running = false;
  state.startedAt = null;
  return `Stopwatch paused at ${formatMs(state.accumulatedMs)}.`;
}

/** Voice "stop": freezes the stopwatch and reports the final elapsed time. */
export function stopStopwatch(): string {
  if (!state.running) return 'Stopwatch is not running.';
  state.accumulatedMs += Date.now() - (state.startedAt || 0);
  state.running = false;
  state.startedAt = null;
  return `Stopwatch stopped at ${formatMs(state.accumulatedMs)}.`;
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
  return `Stopwatch is ${status} at ${formatMs(total)}. ${state.laps.length} ${state.laps.length === 1 ? 'lap' : 'laps'}.`;
}

export function formatMs(ms: number): string {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const remS = s % 60;
  const remMs = ms % 1000;
  return `${m}:${String(remS).padStart(2, '0')}.${String(remMs).padStart(3, '0')}`;
}

export function getStopwatchState(): StopwatchState {
  return { ...state, laps: [...state.laps] };
}
