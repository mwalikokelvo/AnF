/**
 * AnF stage: the orb that shows what AnF is doing, the last exchange, and a log of what really happened.
 * DOM + CSS only. Every animation is CSS, so nothing runs while the view is hidden.
 * Colours come from the workspace tokens (anf-design.css), so it follows the light, dark and theme-pack looks.
 */

import { formatAnFRunStatus, isAnFRunRunning, anfRunStatus } from './anf-run-status';

export type AnFState = 'off' | 'idle' | 'listening' | 'thinking' | 'speaking';

export interface JarvisHudOptions {
  /** Max lines kept in the activity list. Default 40. */
  maxLogLines?: number;
}

const STATE_LABEL: Record<AnFState, string> = {
  off: 'Microphone off',
  idle: 'Say “AnF”',
  listening: 'Listening',
  thinking: 'Thinking',
  speaking: 'Speaking',
};

/** What the orb should show. Speaking wins over thinking, which wins over listening. */
export function anfState(s: { micOn: boolean; awake: boolean; thinking: boolean; speaking: boolean }): AnFState {
  if (s.speaking) return 'speaking';
  if (s.thinking) return 'thinking';
  if (!s.micOn) return 'off';
  return s.awake ? 'listening' : 'idle';
}

/** Tells Rust each change of AnF's state, for the float HUD (`anf://state`): once per change, never a repeat. */
export function anfHudReporter(invoke: (cmd: 'anf_hud_set', args: { state: AnFState }) => Promise<unknown>): (state: AnFState) => void {
  let sent: AnFState | undefined;
  return (state) => {
    if (state === sent) return;
    sent = state;
    invoke('anf_hud_set', { state }).catch(() => {}); // no Tauri (browser fixture): the orb still works
  };
}

function injectHudStyles(): void {
  if (document.getElementById('jarvis-hud-styles')) return;
  const style = document.createElement('style');
  style.id = 'jarvis-hud-styles';
  style.textContent = `
    .jarvis-hud {
      --anf: var(--accent, #a3e5cd);
      display: grid;
      grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
      gap: 12px;
      min-width: 0;
    }
    @container (max-width: 760px) { .jarvis-hud { grid-template-columns: minmax(0, 1fr); } }
    .jarvis-panel {
      background: var(--surface, #182a2d);
      border: 1px solid var(--line, #385052);
      border-radius: var(--radius, 16px);
      padding: 16px;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .jarvis-panel-title { margin: 0; font-size: 13px; font-weight: 600; color: var(--muted, #b0c4bd); }

    /* ── Stage */
    .anf-stage {
      align-items: center;
      text-align: center;
      padding: 28px 16px 20px;
      background:
        radial-gradient(120% 90% at 50% 0%, color-mix(in srgb, var(--anf) 14%, transparent), transparent 70%),
        var(--surface, #182a2d);
    }
    .anf-orb {
      position: relative;
      width: 168px; height: 168px;
      display: grid; place-items: center;
      flex: none;
    }
    .anf-ring, .anf-arc, .anf-core { position: absolute; border-radius: 50%; }
    .anf-ring { inset: 22px; border: 2px solid var(--anf); opacity: 0; }
    .anf-arc {
      inset: 8px; opacity: 0;
      background: conic-gradient(from 0deg, transparent 0 62%, var(--anf) 96%, transparent 100%);
      -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 4px), #000 calc(100% - 3px));
      mask: radial-gradient(farthest-side, transparent calc(100% - 4px), #000 calc(100% - 3px));
      transition: opacity .3s;
    }
    .anf-core {
      inset: 30px;
      background: radial-gradient(circle at 35% 28%, color-mix(in srgb, var(--anf) 55%, #fff), var(--anf) 46%, color-mix(in srgb, var(--anf) 55%, #000) 100%);
      box-shadow: 0 0 0 1px color-mix(in srgb, var(--anf) 40%, transparent), 0 10px 36px color-mix(in srgb, var(--anf) 36%, transparent);
      display: flex; align-items: center; justify-content: center; gap: 5px;
      animation: anf-breathe 5.5s ease-in-out infinite;
      transition: filter .4s, box-shadow .4s;
    }
    .anf-bar {
      width: 6px; height: 6px; border-radius: 3px;
      background: var(--accent-ink, #10392e);
    }
    .anf-state { margin: 6px 0 0; font-size: 20px; font-weight: 600; color: var(--ink, #edf4ef); }
    .anf-badge {
      margin: 4px 0 0;
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.02em;
      padding: 3px 10px;
      border-radius: 999px;
      background: color-mix(in srgb, var(--anf) 15%, transparent);
      color: var(--anf);
      border: 1px solid color-mix(in srgb, var(--anf) 35%, transparent);
      display: inline-flex;
      align-items: center;
      gap: 4px;
      max-width: fit-content;
    }
    /* Live run status: measured facts only, static text (no animation to
       reduce), tabular figures so the seconds do not jitter the line. */
    .anf-run-status { margin: 2px 0 0; font-size: 13px; line-height: 1.45; color: var(--muted, #b0c4bd); font-variant-numeric: tabular-nums; max-width: 46ch; overflow-wrap: anywhere; }
    .anf-run-status[data-phase=error] { color: var(--danger, #e5a3a3); font-weight: 600; }
    .anf-heard, .anf-reply { margin: 0; max-width: 46ch; overflow-wrap: anywhere; }
    /* A long answer stays readable without pushing the controls off the screen */
    .anf-reply { max-height: 7.3em; overflow-y: auto; }
    .anf-heard { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .anf-heard { font-size: 13px; color: var(--muted, #b0c4bd); min-height: 1.4em; }
    .anf-reply { font-size: 15px; line-height: 1.45; color: var(--ink, #edf4ef); min-height: 1.45em; }
    .anf-reply.fresh, .anf-heard.fresh { animation: anf-line-in .35s cubic-bezier(.16,1,.3,1); }

    /* Off: a quiet orb */
    .jarvis-hud[data-state=off] .anf-core { filter: saturate(.25) brightness(.8); animation: none; box-shadow: none; }
    /* Listening: rings travel outwards, bars stir */
    .jarvis-hud[data-state=listening] .anf-ring { animation: anf-ripple 1.9s cubic-bezier(.2,.6,.3,1) infinite; }
    .jarvis-hud[data-state=listening] .anf-ring:nth-child(2) { animation-delay: .63s; }
    .jarvis-hud[data-state=listening] .anf-ring:nth-child(3) { animation-delay: 1.26s; }
    .jarvis-hud[data-state=listening] .anf-bar { animation: anf-bar 1.1s ease-in-out infinite; --peak: 16px; }
    /* Thinking: an arc circles the orb */
    .jarvis-hud[data-state=thinking] .anf-arc { opacity: 1; animation: anf-spin 1.05s linear infinite; }
    .jarvis-hud[data-state=thinking] .anf-core { animation: anf-breathe 1.6s ease-in-out infinite; }
    /* Speaking: the bars become a voice */
    .jarvis-hud[data-state=speaking] .anf-bar { animation: anf-bar .52s ease-in-out infinite; --peak: 44px; }
    .jarvis-hud[data-state=speaking] .anf-core { animation: anf-speak 1.04s ease-in-out infinite; }
    .jarvis-hud .anf-bar:nth-child(1) { animation-delay: -.40s; }
    .jarvis-hud .anf-bar:nth-child(2) { animation-delay: -.15s; }
    .jarvis-hud .anf-bar:nth-child(3) { animation-delay: -.30s; }
    .jarvis-hud .anf-bar:nth-child(4) { animation-delay: -.05s; }
    .jarvis-hud .anf-bar:nth-child(5) { animation-delay: -.22s; }

    @keyframes anf-breathe { 0%,100% { transform: scale(1); } 50% { transform: scale(1.045); } }
    @keyframes anf-speak { 0%,100% { transform: scale(1); } 50% { transform: scale(1.03); box-shadow: 0 0 0 1px color-mix(in srgb, var(--anf) 40%, transparent), 0 10px 56px color-mix(in srgb, var(--anf) 60%, transparent); } }
    @keyframes anf-ripple { 0% { transform: scale(.72); opacity: .7; } 100% { transform: scale(1.36); opacity: 0; } }
    @keyframes anf-spin { to { transform: rotate(360deg); } }
    @keyframes anf-bar { 0%,100% { height: 6px; } 50% { height: var(--peak, 16px); } }
    @keyframes anf-line-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
    /* Opening the view: the orb arrives, then the rest follows */
    @keyframes anf-arrive { from { opacity: 0; transform: scale(.82); } to { opacity: 1; transform: none; } }
    @keyframes anf-follow { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
    .anf-orb { animation: anf-arrive .7s cubic-bezier(.16,1,.3,1) both; }
    .anf-state { animation: anf-follow .5s .18s cubic-bezier(.16,1,.3,1) both; }
    .anf-activity { animation: anf-follow .5s .28s cubic-bezier(.16,1,.3,1) both; }

    /* ── Activity */
    /* The list fills the panel beside the orb and scrolls inside it, so there is one scrollbar, not two */
    .anf-activity { min-height: 220px; }
    .anf-log { list-style: none; margin: 0; padding: 0; overflow-y: auto; flex: 1 1 0; min-height: 0; display: flex; flex-direction: column; gap: 6px; }
    .anf-log li { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 10px; font-size: 13px; line-height: 1.4; color: var(--ink, #edf4ef); animation: anf-line-in .3s cubic-bezier(.16,1,.3,1); }
    .anf-log time { color: var(--muted, #b0c4bd); font-variant-numeric: tabular-nums; }
    .anf-log span { overflow-wrap: anywhere; }
    .anf-log-empty { margin: 0; font-size: 13px; color: var(--muted, #b0c4bd); }

    @media (prefers-reduced-motion: reduce) {
      .jarvis-hud *, .jarvis-hud *::before { animation: none !important; transition: none !important; }
      .jarvis-hud[data-state=listening] .anf-ring:first-child { opacity: .6; transform: scale(1.12); }
      .jarvis-hud[data-state=thinking] .anf-arc { opacity: 1; }
      .jarvis-hud[data-state=speaking] .anf-bar:nth-child(odd) { height: 30px; }
      .jarvis-hud[data-state=speaking] .anf-bar:nth-child(even) { height: 18px; }
    }
  `;
  document.head.appendChild(style);
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function createJarvisHud(options?: JarvisHudOptions): {
  root: HTMLElement;
  setState: (state: AnFState) => void;
  setHeard: (text: string) => void;
  setReply: (text: string) => void;
  setBadge: (text: string) => void;
  pulseMessage: (msg: string) => void;
  setWakeActive: (active: boolean) => void;
  destroy: () => void;
} {
  const maxLogLines = options?.maxLogLines ?? 40;
  injectHudStyles();

  const root = el('div', 'jarvis-hud');
  root.dataset.state = 'off';

  // ── Stage: the orb, what it is doing, and the last exchange
  const stage = el('section', 'jarvis-panel anf-stage');
  stage.setAttribute('aria-label', 'AnF');
  const orb = el('div', 'anf-orb');
  orb.setAttribute('aria-hidden', 'true');
  const core = el('div', 'anf-core');
  for (let i = 0; i < 5; i++) core.appendChild(el('span', 'anf-bar'));
  orb.append(el('span', 'anf-ring'), el('span', 'anf-ring'), el('span', 'anf-ring'), el('span', 'anf-arc'), core);
  const stateEl = el('p', 'anf-state', STATE_LABEL.off);
  stateEl.setAttribute('role', 'status');
  const badgeEl = el('span', 'anf-badge');
  badgeEl.hidden = true;
  // Not a live region: a screen reader must not hear the seconds tick.
  const runEl = el('p', 'anf-run-status');
  runEl.hidden = true;
  const heardEl = el('p', 'anf-heard');
  const replyEl = el('p', 'anf-reply', 'Turn the microphone on and say “AnF”, or type what you need.');
  replyEl.setAttribute('aria-live', 'polite');
  stage.append(orb, stateEl, runEl, badgeEl, heardEl, replyEl);

  // The one timer: redraw the elapsed seconds once a second, only while a
  // request runs and the view is visible. It checks no backend state —
  // the run itself pushes every fact (anf-run-status.ts) — so a hidden
  // or resting HUD costs nothing.
  let runTimer: ReturnType<typeof setInterval> | null = null;
  function drawRun(): void {
    const status = anfRunStatus.get();
    const line = formatAnFRunStatus(status, Date.now());
    runEl.textContent = line;
    runEl.hidden = !line;
    runEl.dataset.phase = status.phase;
    // Hidden means the window is hidden OR another workspace view is
    // showing (showView sets panel.hidden; document.hidden stays false).
    let panelHidden = false;
    for (let n: HTMLElement | null = root; n; n = n.parentElement ?? null) if (n.hidden) { panelHidden = true; break; }
    const ticking = isAnFRunRunning(status) && !document.hidden && !panelHidden;
    if (ticking && !runTimer) runTimer = setInterval(drawRun, 1000);
    if (!ticking && runTimer) { clearInterval(runTimer); runTimer = null; }
  }
  const offRun = anfRunStatus.subscribe(drawRun);
  document.addEventListener('visibilitychange', drawRun);
  document.addEventListener('anf-view-changed', drawRun); // stop on leaving AnF, restart on return

  // ── Activity: what AnF heard and did, newest first
  const activity = el('section', 'jarvis-panel anf-activity');
  activity.setAttribute('aria-label', 'AnF activity');
  const emptyEl = el('p', 'anf-log-empty', 'What AnF hears and does will be listed here.');
  const logEl = el('ol', 'anf-log');
  activity.append(el('h3', 'jarvis-panel-title', 'Activity'), emptyEl, logEl);

  root.append(stage, activity);

  function replay(node: HTMLElement): void {
    node.classList.remove('fresh');
    void node.offsetWidth; // restart the entrance animation
    node.classList.add('fresh');
  }

  function setState(state: AnFState): void {
    if (root.dataset.state === state) return;
    root.dataset.state = state;
    stateEl.textContent = STATE_LABEL[state];
  }

  function setHeard(text: string): void {
    heardEl.textContent = text ? `“${text}”` : '';
    if (text) replay(heardEl);
  }

  function setReply(text: string): void {
    replyEl.textContent = text;
    replay(replyEl);
  }

  function setBadge(text: string): void {
    const trimmed = text.trim();
    badgeEl.textContent = trimmed;
    badgeEl.hidden = !trimmed;
    if (trimmed) replay(badgeEl);
  }

  /** Adds a line to the activity list. */
  function pulseMessage(msg: string): void {
    if (!msg) return;
    emptyEl.hidden = true;
    const item = document.createElement('li');
    const time = document.createElement('time');
    time.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const text = document.createElement('span');
    text.textContent = msg;
    item.append(time, text);
    logEl.prepend(item);
    logEl.scrollTop = 0; // newest first: show it, even after the owner scrolled down to older lines
    while (logEl.children.length > maxLogLines) logEl.lastElementChild!.remove();
  }

  let wakeTimer: ReturnType<typeof setTimeout> | null = null;
  function setWakeActive(active: boolean): void {
    root.classList.toggle('wake-active', active);
    // Hearing its name: one pop (not a CSS class, so the arrival animation is not replayed afterwards)
    if (active && orb.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      orb.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.12)', offset: 0.4 }, { transform: 'scale(1)' }], { duration: 500, easing: 'cubic-bezier(.2,1.6,.4,1)' });
    }
    if (wakeTimer) clearTimeout(wakeTimer);
    wakeTimer = active ? setTimeout(() => root.classList.remove('wake-active'), 600) : null;
  }

  function destroy(): void {
    if (wakeTimer) clearTimeout(wakeTimer);
    if (runTimer) clearInterval(runTimer);
    offRun();
    document.removeEventListener('visibilitychange', drawRun);
    document.removeEventListener('anf-view-changed', drawRun);
    root.remove();
  }

  return { root, setState, setHeard, setReply, setBadge, pulseMessage, setWakeActive, destroy };
}
