// DOM presence pill for the ambient island core. Mounted once from the app
// entry; feeds itself from real in-app signals only (now-playing store and
// `anf:ambient` CustomEvents other surfaces dispatch). Nothing is invented:
// no calendar/weather value is shown unless a surface supplies it.
import { AMBIENT_MODULES, AmbientIslandCore, type AmbientModule, type AmbientState } from './ambient-island';
import { onNowPlaying, readNowPlaying, readPlayerControls } from './now-playing';
import './ambient-island.css';

const STORE_KEY = 'anf-ambient-modules';
const LABELS: Record<AmbientModule, string> = {
  clock: 'Clock', notifications: 'Notifications', music: 'Music',
  downloads: 'Downloads', calendar: 'Next up', mic: 'Microphone', away: 'Away mode',
};

function loadEnabled(): Partial<Record<AmbientModule, boolean>> {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) ?? '{}') as Record<string, unknown>;
    const out: Partial<Record<AmbientModule, boolean>> = {};
    for (const m of AMBIENT_MODULES) if (typeof raw[m] === 'boolean') out[m] = raw[m] as boolean;
    return out;
  } catch { return {}; }
}

export interface AmbientIslandHandle { core: AmbientIslandCore; element: HTMLElement; destroy(): void }

export function mountAmbientIsland(parent: HTMLElement = document.body): AmbientIslandHandle {
  const root = document.createElement('div');
  root.className = 'anf-ambient';
  root.innerHTML = `
    <div class="anf-ambient-away" data-away hidden>
      <div class="anf-ambient-away-clock" data-away-clock></div>
      <div class="anf-ambient-away-next" data-away-next></div>
      <p>Away — move or press a key and everything is exactly as you left it.</p>
    </div>
    <div class="anf-ambient-pill" data-pill role="status" aria-live="polite">
      <button type="button" class="anf-ambient-face" data-face aria-expanded="false" aria-label="AnF presence">
        <span class="anf-ambient-dot" aria-hidden="true"></span>
        <span data-face-text>AnF</span>
        <span class="anf-ambient-ring" data-ring hidden aria-hidden="true"></span>
      </button>
      <div class="anf-ambient-panel" data-panel hidden>
        <div data-live></div>
        <div class="anf-ambient-switches" data-switches></div>
        <p class="anf-ambient-receipt" data-receipt></p>
      </div>
    </div>`;
  parent.appendChild(root);
  const el = <T extends HTMLElement = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;

  let core: AmbientIslandCore;
  let switchesBuilt = false;
  let lastLiveHtml = '';
  const paint = (s: AmbientState) => {
    // Honest DOM-write count: every mutation below goes through these
    // helpers and is counted only when it actually changes the DOM.
    let writes = 0;
    const write = (fn: () => void) => { writes++; fn(); };
    const setText = (sel: string, text: string) => {
      const node = el(sel);
      if (node.textContent !== text) write(() => { node.textContent = text; });
    };
    const setHidden = (sel: string, hidden: boolean) => {
      const node = el(sel);
      if (node.hidden !== hidden) write(() => { node.hidden = hidden; });
    };
    const setClass = (sel: string, cls: string, on: boolean) => {
      const node = el(sel);
      if (node.classList.contains(cls) !== on) write(() => node.classList.toggle(cls, on));
    };
    const now = new Date();
    const clock = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const download = s.live.find((i) => i.kind === 'download');
    const face = s.current ? s.current.title
      : s.live[0]?.label
      ?? (s.enabled.clock ? clock : 'AnF');
    setText('[data-face-text]', face);
    setClass('[data-pill]', 'is-live', Boolean(s.current || s.live.length));
    setClass('[data-pill]', 'is-rest', !s.current && !s.live.length && !s.expanded);
    const ringHidden = !(download && typeof download.progress === 'number');
    setHidden('[data-ring]', ringHidden);
    if (!ringHidden) {
      const pct = String(Math.round((download!.progress ?? 0) * 100));
      const ring = el('[data-ring]');
      if (ring.style.getPropertyValue('--p') !== pct) write(() => ring.style.setProperty('--p', pct));
    }
    const faceBtn = el('[data-face]');
    if (faceBtn.getAttribute('aria-expanded') !== String(s.expanded)) {
      write(() => faceBtn.setAttribute('aria-expanded', String(s.expanded)));
    }
    setHidden('[data-panel]', !s.expanded);
    const liveHtml = s.current
      ? `<strong>${escapeHtml(s.current.title)}</strong>${s.current.body ? `<p>${escapeHtml(s.current.body)}</p>` : ''}${s.queued ? `<p>${s.queued} more waiting their turn</p>` : ''}<button type="button" data-dismiss>Done</button>`
      : s.live.map((i) => `<p>${escapeHtml(i.label)}</p>`).join('') || '<p>Nothing live right now.</p>';
    if (liveHtml !== lastLiveHtml) { // churn guard: rewrite only on real change
      lastLiveHtml = liveHtml;
      write(() => { el('[data-live]').innerHTML = liveHtml; });
      root.querySelector<HTMLButtonElement>('[data-dismiss]')
        ?.addEventListener('click', () => core.dismissCurrent());
    }
    if (!switchesBuilt) {
      switchesBuilt = true;
      write(() => {
        el('[data-switches]').innerHTML = AMBIENT_MODULES.map((m) =>
          `<label><input type="checkbox" data-module="${m}"> ${LABELS[m]}</label>`).join('');
      });
      for (const box of root.querySelectorAll<HTMLInputElement>('[data-module]')) {
        box.addEventListener('change', () => {
          core.setModule(box.dataset.module as AmbientModule, box.checked);
          try { localStorage.setItem(STORE_KEY, JSON.stringify(core.state().enabled)); } catch { /* private mode */ }
          syncListeners();
        });
      }
    }
    for (const box of root.querySelectorAll<HTMLInputElement>('[data-module]')) {
      const on = s.enabled[box.dataset.module as AmbientModule];
      if (box.checked !== on) write(() => { box.checked = on; });
    }
    const r = core.receipt();
    setText('[data-receipt]',
      `Cost receipt: ${r.totalActiveTimers} timer(s), ${r.totalRenders} render(s), ${r.paints} paint(s)/${r.domWrites} DOM write(s), idle rearms ${r.idleRearms}/${r.inputEvents} input(s). Off modules run nothing — no timer, their listeners detached (the pill's own tap handler stays). Sources: agent/integration notices, in-app downloads, bookings next-up, mic state, now playing.`);
    setHidden('[data-away]', !s.away);
    setText('[data-away-clock]', clock);
    const next = s.live.find((i) => i.kind === 'calendar');
    setText('[data-away-next]', next ? next.label : '');
    core.recordPaint(writes);
  };
  core = new AmbientIslandCore(undefined, paint, { initiallyEnabled: loadEnabled() });

  // Every feed exists only while its module is on: off = listener detached,
  // subscription dropped, timer cleared in the core. syncListeners is the
  // single place that attaches/detaches, called on every switch change.
  let unsubMusic: (() => void) | null = null;
  let ambientAttached = false;
  let inputAttached = false;
  let unlistenTauri: (() => void) | null = null;

  const onAmbient = (e: Event) => handleSignal((e as CustomEvent).detail);
  const handleSignal = (d: Record<string, unknown> | undefined) => {
    if (!d || typeof d.kind !== 'string') return;
    if (d.kind === 'notification' && typeof d.title === 'string') {
      core.notify({ title: d.title, body: typeof d.body === 'string' ? d.body : undefined, id: typeof d.id === 'string' ? d.id : undefined });
    } else if ((d.kind === 'download' || d.kind === 'calendar' || d.kind === 'mic') && typeof d.label === 'string') {
      core.setLive({ kind: d.kind, label: d.label, progress: typeof d.progress === 'number' ? Math.min(1, Math.max(0, d.progress)) : undefined });
    } else if (d.kind === 'clear' && typeof d.of === 'string') {
      core.setLive(null, d.of as 'download' | 'calendar' | 'mic' | 'music');
    }
  };
  // First input out of away mode is consumed: it wakes the pill, nothing else.
  const onInput = (e: Event) => {
    if (core.noteInput() && (e.type === 'keydown' || e.type === 'pointerdown')) {
      e.preventDefault();
      e.stopPropagation();
    }
  };
  const INPUT_TYPES = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart'] as const;

  const syncListeners = () => {
    if (core.isEnabled('music') && !unsubMusic) {
      const push = () => {
        const t = readNowPlaying();
        core.setLive(t ? { kind: 'music', label: `♪ ${t.title}${t.artist ? ` — ${t.artist}` : ''}` } : null, 'music');
      };
      unsubMusic = onNowPlaying(push);
      push();
    } else if (!core.isEnabled('music') && unsubMusic) {
      unsubMusic(); unsubMusic = null;
    }
    const wantAmbient = (['notifications', 'downloads', 'calendar', 'mic'] as AmbientModule[])
      .some((m) => core.isEnabled(m));
    if (wantAmbient && !ambientAttached) {
      ambientAttached = true;
      window.addEventListener('anf:ambient', onAmbient);
      if ((globalThis as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__) {
        void import('@tauri-apps/api/event')
          .then(({ listen }) => listen<Record<string, unknown>>('anf-ambient', (e) => handleSignal(e.payload)))
          .then((un) => { if (ambientAttached) unlistenTauri = un; else un(); })
          .catch(() => { /* same-window events still work */ });
      }
    } else if (!wantAmbient && ambientAttached) {
      ambientAttached = false;
      window.removeEventListener('anf:ambient', onAmbient);
      unlistenTauri?.(); unlistenTauri = null;
    }
    const wantInput = core.isEnabled('away');
    if (wantInput && !inputAttached) {
      inputAttached = true;
      for (const t of INPUT_TYPES) window.addEventListener(t, onInput, { passive: false, capture: true });
    } else if (!wantInput && inputAttached) {
      inputAttached = false;
      for (const t of INPUT_TYPES) window.removeEventListener(t, onInput, { capture: true });
    }
  };
  syncListeners();
  paint(core.state());

  el('[data-face]').addEventListener('click', () => core.setExpanded(!core.state().expanded));
  root.addEventListener('dblclick', () => readPlayerControls()?.toggle());

  return {
    core, element: root,
    destroy() {
      if (ambientAttached) window.removeEventListener('anf:ambient', onAmbient);
      unlistenTauri?.();
      if (inputAttached) for (const t of INPUT_TYPES) window.removeEventListener(t, onInput, { capture: true });
      unsubMusic?.();
      core.destroy();
      root.remove();
    },
  };
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
