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
  downloads: 'Downloads', calendar: 'Next up', away: 'Away mode',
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
  const paint = (s: AmbientState) => {
    const now = new Date();
    const clock = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const download = s.live.find((i) => i.kind === 'download');
    const face = s.current ? s.current.title
      : s.live[0]?.label
      ?? (s.enabled.clock ? clock : 'AnF');
    el('[data-face-text]').textContent = face;
    el('[data-pill]').classList.toggle('is-live', Boolean(s.current || s.live.length));
    el('[data-pill]').classList.toggle('is-rest', !s.current && !s.live.length && !s.expanded);
    const ring = el('[data-ring]');
    ring.hidden = !(download && typeof download.progress === 'number');
    if (!ring.hidden) ring.style.setProperty('--p', String(Math.round((download!.progress ?? 0) * 100)));
    el('[data-face]').setAttribute('aria-expanded', String(s.expanded));
    el('[data-panel]').hidden = !s.expanded;
    el('[data-live]').innerHTML = s.current
      ? `<strong>${escapeHtml(s.current.title)}</strong>${s.current.body ? `<p>${escapeHtml(s.current.body)}</p>` : ''}${s.queued ? `<p>${s.queued} more waiting their turn</p>` : ''}<button type="button" data-dismiss>Done</button>`
      : s.live.map((i) => `<p>${escapeHtml(i.label)}</p>`).join('') || '<p>Nothing live right now.</p>';
    el('[data-switches]').innerHTML = AMBIENT_MODULES.map((m) =>
      `<label><input type="checkbox" data-module="${m}" ${s.enabled[m] ? 'checked' : ''}> ${LABELS[m]}</label>`).join('');
    const r = core.receipt();
    el('[data-receipt]').textContent =
      `Cost receipt: ${r.totalActiveTimers} timer(s) running, ${r.totalRenders} render(s) this session. Off modules run nothing. Budget: ${r.budget}.`;
    el('[data-away]').hidden = !s.away;
    el('[data-away-clock]').textContent = clock;
    const next = s.live.find((i) => i.kind === 'calendar');
    el('[data-away-next]').textContent = next ? next.label : '';
    const dismiss = root.querySelector<HTMLButtonElement>('[data-dismiss]');
    dismiss?.addEventListener('click', () => core.dismissCurrent());
    for (const box of root.querySelectorAll<HTMLInputElement>('[data-module]')) {
      box.addEventListener('change', () => {
        core.setModule(box.dataset.module as AmbientModule, box.checked);
        try { localStorage.setItem(STORE_KEY, JSON.stringify(core.state().enabled)); } catch { /* private mode */ }
        syncMusic();
      });
    }
  };
  core = new AmbientIslandCore(undefined, paint, { initiallyEnabled: loadEnabled() });

  // Music feed exists only while the music module is on (off = unsubscribed).
  let unsubMusic: (() => void) | null = null;
  const syncMusic = () => {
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
  };
  syncMusic();
  paint(core.state());

  el('[data-face]').addEventListener('click', () => core.setExpanded(!core.state().expanded));

  // Other surfaces feed real events; payloads are validated, never trusted raw.
  const onAmbient = (e: Event) => {
    const d = (e as CustomEvent).detail as Record<string, unknown> | undefined;
    if (!d || typeof d.kind !== 'string') return;
    if (d.kind === 'notification' && typeof d.title === 'string') {
      core.notify({ title: d.title, body: typeof d.body === 'string' ? d.body : undefined });
    } else if ((d.kind === 'download' || d.kind === 'calendar' || d.kind === 'mic') && typeof d.label === 'string') {
      core.setLive({ kind: d.kind, label: d.label, progress: typeof d.progress === 'number' ? Math.min(1, Math.max(0, d.progress)) : undefined });
    } else if (d.kind === 'clear' && typeof d.of === 'string') {
      core.setLive(null, d.of as 'download' | 'calendar' | 'mic' | 'music');
    }
  };
  window.addEventListener('anf:ambient', onAmbient);

  // Idle/input: listeners only; the deadline itself is one one-shot timer.
  const onInput = () => core.noteInput();
  for (const t of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart'] as const) {
    window.addEventListener(t, onInput, { passive: true });
  }

  // Expanded music controls ride the real player when a track is live.
  root.addEventListener('dblclick', () => readPlayerControls()?.toggle());

  return {
    core, element: root,
    destroy() {
      window.removeEventListener('anf:ambient', onAmbient);
      for (const t of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart'] as const) window.removeEventListener(t, onInput);
      unsubMusic?.();
      core.destroy();
      root.remove();
    },
  };
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
