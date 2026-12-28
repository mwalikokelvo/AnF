// Live-loop settings core: the small settings surface no slice owned —
// overlay colours settable by command, cursor speed, guide-me vs
// do-it-for-me mode, Esc-twice stop detection, and distinct
// mute / stop / minimize session semantics. Pure and local; the
// voice, screen and executor surfaces consume these values.

export type CursorSpeed = 'slow' | 'normal' | 'fast';
export type LiveMode = 'guide' | 'do';
export type SessionState = 'idle' | 'live' | 'muted' | 'minimized';

export interface LiveSettings {
  overlayBg: string;
  overlayText: string;
  cursorSpeed: CursorSpeed;
  mode: LiveMode;
}

export const DEFAULT_SETTINGS: LiveSettings = {
  overlayBg: '#123524',
  overlayText: '#f5eeda',
  cursorSpeed: 'normal',
  mode: 'guide',
};

export const CURSOR_PX_PER_SEC: Record<CursorSpeed, number> = {
  slow: 240,
  normal: 720,
  fast: 1800,
};

export const NAMED_COLORS: Record<string, string> = {
  black: '#111111',
  white: '#ffffff',
  red: '#d7263d',
  green: '#1d7a4f',
  'dark green': '#123524',
  blue: '#2456c8',
  gold: '#c9a227',
  cream: '#f5eeda',
  purple: '#6b3fa0',
  orange: '#e07b24',
};

function luminance(hex: string): number {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return 0;
  const n = parseInt(m[1], 16);
  const chan = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * chan((n >> 16) & 255) + 0.7152 * chan((n >> 8) & 255) + 0.0722 * chan(n & 255);
}

/** WCAG contrast ratio between two #rrggbb colours, 1..21. */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

export function overlayWarning(s: LiveSettings): string | null {
  const ratio = contrastRatio(s.overlayBg, s.overlayText);
  return ratio < 3
    ? `Overlay text may be hard to read (contrast ${ratio.toFixed(1)}:1, aim for 3:1 or more).`
    : null;
}

function findColor(text: string): string | null {
  // Longest names first so "dark green" wins over "green".
  for (const name of Object.keys(NAMED_COLORS).sort((a, b) => b.length - a.length)) {
    if (new RegExp(`\\b${name}\\b`).test(text)) return NAMED_COLORS[name];
  }
  const hex = /#([0-9a-f]{6})\b/.exec(text);
  return hex ? `#${hex[1].toLowerCase()}` : null;
}

/**
 * Apply a spoken/typed settings command, e.g. "make the overlay text
 * red", "background dark green", "cursor faster", "guide me",
 * "do it for me". Unrecognized commands change nothing and say so.
 */
export function applySettingsCommand(
  settings: LiveSettings, command: string,
): {settings: LiveSettings; changes: string[]; error?: string} {
  const text = command.toLowerCase().trim();
  if (!text) return {settings, changes: [], error: 'Say or type a settings command first.'};
  const next = {...settings};
  const changes: string[] = [];

  if (/\b(guide me|guide mode|show me|teach me)\b/.test(text)) {
    next.mode = 'guide';
    changes.push('Mode: guide me (point and explain, do not act).');
  } else if (/\b(do it for me|do mode|just do it|carry it out)\b/.test(text)) {
    next.mode = 'do';
    changes.push('Mode: do it for me (act, with pauses before anything outward).');
  }

  if (/\b(cursor|mouse)\b/.test(text) || /\b(faster|slower)\b/.test(text)) {
    if (/\b(slow|slower)\b/.test(text)) next.cursorSpeed = 'slow';
    else if (/\b(fast|faster|quick)\b/.test(text)) next.cursorSpeed = 'fast';
    else if (/\b(normal|medium)\b/.test(text)) next.cursorSpeed = 'normal';
    if (next.cursorSpeed !== settings.cursorSpeed) {
      changes.push(`Cursor speed: ${next.cursorSpeed} (${CURSOR_PX_PER_SEC[next.cursorSpeed]} px/s).`);
    }
  }

  const color = findColor(text);
  if (color && /\b(text|words|letters|font)\b/.test(text)) {
    next.overlayText = color;
    changes.push(`Overlay text colour: ${color}.`);
  } else if (color && /\b(background|overlay|box|behind)\b/.test(text)) {
    next.overlayBg = color;
    changes.push(`Overlay background colour: ${color}.`);
  }

  if (!changes.length) {
    return {
      settings, changes,
      error: 'Not recognized. Try “overlay text red”, “background dark green”, “cursor faster”, “guide me”, or “do it for me”.',
    };
  }
  const warning = overlayWarning(next);
  if (warning) changes.push(warning);
  return {settings: next, changes};
}

/** Esc-twice: two presses within the window trigger an immediate stop. */
export interface EscState { lastPressMs: number | null }
export const ESC_WINDOW_MS = 600;

export function escPress(
  state: EscState, nowMs: number,
): {state: EscState; triggered: boolean} {
  if (state.lastPressMs !== null && nowMs - state.lastPressMs <= ESC_WINDOW_MS && nowMs >= state.lastPressMs) {
    return {state: {lastPressMs: null}, triggered: true};
  }
  return {state: {lastPressMs: nowMs}, triggered: false};
}

export type SessionAction = 'start' | 'mute' | 'unmute' | 'stop' | 'minimize' | 'restore';

/** Window event the settings panel dispatches and the voice desk
 *  handles. The handler sets `handled` so the panel never claims a
 *  mute/stop happened when the desk is not open. */
export const LIVE_SESSION_EVENT = 'anf-live-session';
export type MicState = 'listening' | 'muted' | 'stopped' | 'off';
export interface LiveSessionEventDetail {
  action: SessionAction;
  handled: boolean;
  /** Actual microphone state reported by the desk after the action. */
  micState?: MicState;
  note?: string;
}

export interface MicListenerLike {
  setMuted(muted: boolean): void;
  keepAwake?: () => void;
  getMuted?: () => boolean;
  getListeningState?: () => boolean;
}

/**
 * Explicit user mute/stop fence. Automatic paths (speech ending, a wake
 * tone finishing, an empty reply) may only reopen the microphone through
 * autoUnmute(), which is a no-op while the user has muted or stopped —
 * including a deferred callback scheduled before the user acted. Only an
 * explicit user resume clears the fence.
 */
export function createUserMicFence(listener: MicListenerLike) {
  let userMuted = false;
  let stopped = false;
  let generation = 0;
  const state = (): MicState => {
    if (stopped) return 'stopped';
    if (userMuted || listener.getMuted?.()) return 'muted';
    return listener.getListeningState?.() ? 'listening' : 'off';
  };
  return {
    state,
    generation: () => generation,
    get userMuted() { return userMuted; },
    get stopped() { return stopped; },
    muteByUser(): MicState {
      userMuted = true; generation++;
      listener.setMuted(true);
      return state();
    },
    stopByUser(): MicState {
      stopped = true; userMuted = true; generation++;
      listener.setMuted(true);
      return state();
    },
    resumeByUser(): MicState {
      userMuted = false; stopped = false; generation++;
      listener.setMuted(false);
      listener.keepAwake?.();
      return state();
    },
    /** System mute (Kevo talking/thinking): never clears the user fence. */
    autoMute(): void { listener.setMuted(true); },
    autoUnmute(sinceGeneration?: number): boolean {
      if (userMuted || stopped) return false;
      if (sinceGeneration !== undefined && sinceGeneration !== generation) return false;
      listener.setMuted(false);
      listener.keepAwake?.();
      return true;
    },
  };
}
export type UserMicFence = ReturnType<typeof createUserMicFence>;

/**
 * Mute, stop and minimize are three different things and stay distinct:
 * mute keeps the session but stops listening, minimize keeps it live
 * in the background, only stop ends it.
 */
export function sessionTransition(
  state: SessionState, action: SessionAction,
): {state: SessionState; note: string} {
  switch (action) {
    case 'start':
      return state === 'idle'
        ? {state: 'live', note: 'Session live and listening.'}
        : {state, note: 'Session is already running.'};
    case 'mute':
      return state === 'live' || state === 'minimized'
        ? {state: 'muted', note: 'Muted: session kept, not listening.'}
        : {state, note: 'Nothing live to mute.'};
    case 'unmute':
      return state === 'muted'
        ? {state: 'live', note: 'Listening again.'}
        : {state, note: 'Not muted.'};
    case 'minimize':
      return state === 'live' || state === 'muted'
        ? {state: 'minimized', note: 'Minimized: session still live in the background.'}
        : {state, note: 'Nothing live to minimize.'};
    case 'restore':
      return state === 'minimized'
        ? {state: 'live', note: 'Session back in view, still live.'}
        : {state, note: 'Not minimized.'};
    case 'stop':
      return state === 'idle'
        ? {state, note: 'Already stopped.'}
        : {state: 'idle', note: 'Stopped: session ended, listening off.'};
  }
}

export interface SettingsStore {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

const SETTINGS_KEY = 'anf-live-settings-v1';
const HEX = /^#[0-9a-f]{6}$/i;

export function saveSettings(store: SettingsStore, s: LiveSettings): void {
  store.setItem(SETTINGS_KEY, JSON.stringify(s));
}

export function loadSettings(store: SettingsStore): LiveSettings {
  try {
    const raw = store.getItem(SETTINGS_KEY);
    if (!raw) return {...DEFAULT_SETTINGS};
    const p = JSON.parse(raw) as Partial<LiveSettings>;
    return {
      overlayBg: typeof p.overlayBg === 'string' && HEX.test(p.overlayBg) ? p.overlayBg : DEFAULT_SETTINGS.overlayBg,
      overlayText: typeof p.overlayText === 'string' && HEX.test(p.overlayText) ? p.overlayText : DEFAULT_SETTINGS.overlayText,
      cursorSpeed: p.cursorSpeed === 'slow' || p.cursorSpeed === 'fast' ? p.cursorSpeed : 'normal',
      mode: p.mode === 'do' ? 'do' : 'guide',
    };
  } catch {
    return {...DEFAULT_SETTINGS};
  }
}
