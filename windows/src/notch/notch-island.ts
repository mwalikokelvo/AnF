// Always&Forever notch island — original UI. Deep green, cream and gold;
// a seed-and-horizon mark, not any other app's shape, assets or code.
// Host injects every live source; missing data is said plainly, never faked.
import {
  AUTO_MINIMIZE_MS, NotchMachine, currentLyric, greeting, privacyLabel, submitAsk,
  type AskDeps, type NowPlaying, type Sensitivity,
} from './notch-core';

export interface NotchDeps extends AskDeps {
  nowPlaying(): NowPlaying | null;
  /** Read at render time: the music hub registers controls when it boots. */
  controls?: () => { previous(): void; toggle(): void; next(): void } | undefined;
  /** Push subscription for music changes (no polling). */
  onMusic?: (fn: () => void) => () => void;
  /** Existing weather service result, or null when not set up / offline. */
  weather(): Promise<{ temperature: number; condition: string; location: string } | null>;
  /** Only what the platform really exposes, read once on expand. */
  system(): Promise<{ batteryPct?: number; charging?: boolean; ramGbApprox?: number; cpuPct?: number }>;
  /** Optional on-device dictation; absent means type-only, said plainly. */
  dictate?: () => Promise<string>;
  now?: () => Date;
}

const CSS = `
.anf-notch{--ink:#f7f2e2;--gold:#e3b83b;--deep:#0e2c1e;--line:#3d6b52;
 font:14px/1.45 system-ui,sans-serif;color:var(--ink);background:linear-gradient(160deg,#16402c,var(--deep) 70%);
 border:1px solid var(--line);border-top:none;border-radius:0 0 26px 26px;
 margin:0 auto;padding:8px 14px 10px;box-sizing:border-box;max-width:560px;box-shadow:0 14px 34px rgba(0,0,0,.35);
 transition:max-width .35s ease,padding .35s ease}
.anf-notch[data-state=hidden]{max-width:max-content;padding:4px 8px}.anf-notch[data-state=idle]{max-width:460px}.anf-notch[data-state=lyric]{max-width:440px}
.anf-notch button{font:inherit;color:var(--ink);background:#1b4a34;border:1px solid var(--line);
 border-radius:999px;padding:4px 11px;min-height:30px;cursor:pointer}
.anf-notch button:focus-visible,.anf-notch input:focus-visible{outline:3px solid var(--gold);outline-offset:2px}
.anf-notch button:disabled{opacity:.45;cursor:not-allowed}
.anf-notch .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.anf-notch .head{flex-wrap:nowrap}.anf-notch .greet{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.anf-notch button{width:auto;white-space:nowrap}
.anf-notch .mark{width:14px;height:14px;border-radius:50% 50% 50% 4px;background:var(--gold);flex:none}
.anf-notch .clock{font-size:17px;white-space:nowrap;font-weight:650;letter-spacing:.02em}
.anf-notch .muted{color:#cfe0d2}.anf-notch .lyric{font-size:16px;font-weight:600}
.anf-notch .disc{width:96px;height:96px;border-radius:50%;flex:none;
 background:repeating-radial-gradient(circle,#101410 0 3px,#1d241d 3px 5px)}
.anf-notch .disc i{display:block;width:34px;height:34px;margin:31px;border-radius:50%;background:var(--gold)}
.anf-notch .tape{width:150px;height:96px;border-radius:12px;background:#e8dfc8;color:#173b2a;padding:10px;flex:none}
.anf-notch .tape i{display:inline-block;width:30px;height:30px;border-radius:50%;border:6px solid #173b2a;margin:8px 12px 0}
.anf-notch input[type=text]{flex:1;min-width:160px;font:inherit;color:#10241a;background:#f7f2e2;
 border:2px solid var(--gold);border-radius:999px;padding:8px 14px}
.anf-notch .cards{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px}
.anf-notch .card{border:1px solid var(--line);border-radius:16px;padding:10px 12px}
@media(max-width:560px){.anf-notch .greet{display:none}.anf-notch{max-width:calc(100vw - 16px)!important;border-radius:0 0 20px 20px}
 .anf-notch .cards{grid-template-columns:1fr}}
@media(prefers-reduced-motion:reduce){.anf-notch{transition:none}}
`;

export function mountNotchIsland(root: HTMLElement, deps: NotchDeps): NotchMachine {
  const machine = new NotchMachine();
  const now = () => (deps.now ? deps.now() : new Date());
  let visual: 'vinyl' | 'cassette' = 'vinyl';
  let parked = '';
  let message = '';
  let weatherText = 'Weather: checking…';
  let systemText = 'System: checking…';
  let lastLyricKey = '';
  let hidden = false;
  let busy = false;
  let lastTouch = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const style = document.createElement('style'); style.textContent = CSS; root.append(style);
  const el = document.createElement('section');
  el.className = 'anf-notch'; el.setAttribute('aria-label', 'Always&Forever island');
  root.append(el);

  const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

  async function refreshGlances(): Promise<void> {
    const w = await deps.weather().catch(() => null);
    weatherText = w ? `${w.location}: ${Math.round(w.temperature)}°, ${w.condition}`
      : 'Weather not set up here yet — no location is guessed.';
    const s = await deps.system().catch(() => ({} as Awaited<ReturnType<NotchDeps['system']>>));
    const parts = [typeof s.cpuPct === 'number' ? `CPU ${Math.round(s.cpuPct)}%` : 'CPU: not exposed here'];
    parts.push(s.ramGbApprox ? `RAM ≈ ${s.ramGbApprox} GB` : 'RAM: not exposed here');
    parts.push(typeof s.batteryPct === 'number' ? `Battery ${Math.round(s.batteryPct)}%${s.charging ? ' (charging)' : ''}` : 'Battery: not exposed here');
    systemText = parts.join(' · ');
    if (machine.state === 'expanded') render();
  }

  function render(): void {
    if (hidden) {
      el.dataset.state = 'hidden';
      el.innerHTML = '<button data-a="show" type="button">Island</button>';
      wire(); return;
    }
    const track = deps.nowPlaying();
    machine.hasMusic = !!track?.playing;
    el.dataset.state = machine.state;
    const lyric = currentLyric(track);
    const time = now().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const head = `<div class="row head"><span class="mark" aria-hidden="true"></span>
      <span class="clock" data-clock>${esc(time)}</span><span class="muted greet">${esc(greeting(now()))}</span>
      <span style="flex:1"></span>
      ${machine.state === 'expanded' || machine.state === 'ask'
        ? '<button data-a="min" type="button">Minimize</button>'
        : '<button data-a="expand" type="button" aria-expanded="false">Open island</button>'}
      <button data-a="ask" type="button">Ask</button>
      <button data-a="hide" type="button" aria-label="Hide island">Hide</button></div>`;

    let body = '';
    if (machine.state === 'idle') {
      body = ''; // slim pill: greeting + clock; expanded says what is (not) playing
    } else if (machine.state === 'lyric') {
      body = lyric.kind === 'line'
        ? `<p class="lyric" data-lyric aria-live="polite">${esc(lyric.text)}</p><p class="muted">${esc(track?.title ?? '')}</p>`
        : `<p role="status">${esc(track?.title ?? 'Music')}</p><p class="muted">${esc(lyric.note)}</p>`;
    } else if (machine.state === 'expanded') {
      const art = visual === 'vinyl'
        ? '<div class="disc" aria-hidden="true"><i></i></div>'
        : '<div class="tape" aria-hidden="true">Always&amp;Forever<br><i></i><i></i></div>';
      body = `<div class="row" style="margin-top:10px">${art}
        <div style="flex:1;min-width:180px"><strong>${esc(track?.title ?? 'Nothing playing')}</strong>
        <div class="muted">${esc(track?.artist ?? '')}</div>
        <p class="${lyric.kind === 'line' ? 'lyric' : 'muted'}" data-lyric aria-live="polite">${esc(lyric.kind === 'line' ? lyric.text : lyric.note)}</p>
        <div class="row">
          <button data-a="prev" type="button" ${deps.controls?.() ? '' : 'disabled'} aria-label="Previous track">Prev</button>
          <button data-a="toggle" type="button" ${deps.controls?.() ? '' : 'disabled'}>${track?.playing ? 'Pause' : 'Play'}</button>
          <button data-a="next" type="button" ${deps.controls?.() ? '' : 'disabled'} aria-label="Next track">Next</button>
          <button data-a="visual" type="button" aria-pressed="${visual === 'cassette'}">${visual === 'vinyl' ? 'Cassette' : 'Vinyl'}</button>
        </div>${deps.controls?.() ? '' : '<p class="muted">Open Music once so the player registers its controls.</p>'}</div></div>
        <div class="cards"><div class="card"><strong>Weather</strong><p class="muted">${esc(weatherText)}</p></div>
        <div class="card"><strong>This device</strong><p class="muted">${esc(systemText)}</p></div></div>`;
    } else {
      body = `<div style="margin-top:10px">
        <label for="anf-notch-q"><strong>Ask Kevo</strong></label>
        <p class="muted" id="anf-notch-priv">${esc(privacyLabel('private', false))}</p>
        <div class="row"><input id="anf-notch-q" type="text" autocomplete="off"
          placeholder="Type a question…" aria-describedby="anf-notch-priv">
        <button data-a="send" type="button">Ask</button>
        <button data-a="talk" type="button" ${deps.dictate ? '' : 'disabled'}>Talk</button></div>
        ${deps.dictate ? '' : '<p class="muted">Dictation is not available here; typing works.</p>'}
        <label class="muted"><input type="checkbox" data-a="cloud"> Use my cloud key if faster (private stays Tier A)</label>
        ${parked ? `<p role="alert">${esc(message)}</p><div class="row">
          <button data-a="confirm" type="button">Confirm on screen</button>
          <button data-a="cancel" type="button">Cancel</button></div>`
        : message ? `<p role="status" aria-live="polite">${esc(message)}</p>` : ''}
        </div>`;
    }
    el.innerHTML = head + body;
    wire(); schedule();
  }

  async function ask(prompt: string, input: 'typed' | 'voice', confirmed = false): Promise<void> {
    if (busy) return;
    busy = true;
    const cloud = el.querySelector<HTMLInputElement>('[data-a="cloud"]')?.checked ?? false;
    let out;
    try {
      out = await submitAsk(prompt,
        { sensitivity: 'private' as Sensitivity, preferCloud: cloud, input, confirmed }, deps);
    } catch (err) {
      // A failed local/cloud ask is said plainly; nothing was done.
      parked = ''; message = `Could not answer: ${String(err).replace(/^Error: /, '')}`;
      busy = false; render(); return;
    }
    busy = false;
    if (out.status === 'parked') { parked = out.prompt; message = out.note; }
    else if (out.status === 'refused') { parked = ''; message = out.note; }
    else {
      parked = '';
      message = `${out.answer.text} — ${out.answer.tier === 'local' ? 'answered on this device' : `Tier ${out.answer.tier} (${out.answer.servedBy})`}. ${out.privacyLabel}`;
    }
    render();
  }

  function wire(): void {
    const on = (name: string, fn: () => void) =>
      el.querySelector<HTMLElement>(`[data-a="${name}"]`)?.addEventListener('click', fn);
    const t = () => { touch(); return lastTouch; };
    on('expand', () => { machine.expand(t()); render(); void refreshGlances(); });
    on('min', () => { machine.minimize(t()); render(); });
    on('ask', () => { machine.openAsk(t()); render(); el.querySelector<HTMLInputElement>('#anf-notch-q')?.focus(); });
    on('prev', () => { deps.controls?.()?.previous(); machine.touch(t()); render(); });
    on('next', () => { deps.controls?.()?.next(); machine.touch(t()); render(); });
    on('toggle', () => { deps.controls?.()?.toggle(); machine.touch(t()); render(); });
    on('visual', () => { visual = visual === 'vinyl' ? 'cassette' : 'vinyl'; machine.touch(t()); render(); });
    on('send', () => void ask(el.querySelector<HTMLInputElement>('#anf-notch-q')?.value ?? '', 'typed'));
    on('talk', () => { if (deps.dictate) void deps.dictate().then((text) => ask(text, 'voice'))
      .catch(() => { message = 'Dictation failed here; typing works.'; render(); }); });
    on('hide', () => { hidden = true; clearTimeout(timer); render(); });
    on('show', () => { hidden = false; touch(); render(); });
    on('confirm', () => void ask(parked, 'typed', true));
    on('cancel', () => { parked = ''; message = 'Cancelled. Nothing was done.'; render(); });
    el.querySelector<HTMLInputElement>('#anf-notch-q')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') void ask((e.target as HTMLInputElement).value, 'typed');
    });
  }

  // Keyboard path: Escape steps back; every control is a real button.
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { machine.escape(Date.now()); render(); schedule(); }
  });
  el.addEventListener('pointermove', () => { if (Date.now() - lastTouch > 1000) touch(); });

  function touch(): void { lastTouch = Date.now(); machine.touch(lastTouch); schedule(); }

  // One timeout, never polling (AGENTS.md rule 4): wake for the
  // auto-minimize deadline while expanded, else for the next clock minute.
  // Hidden or asking = no timer at all, and a render never wipes typed text.
  function schedule(): void {
    clearTimeout(timer);
    if (hidden || machine.state === 'ask') return;
    const wait = machine.state === 'expanded'
      ? Math.max(250, AUTO_MINIMIZE_MS - (Date.now() - lastTouch))
      : 60_000 - (Date.now() % 60_000) + 50;
    timer = setTimeout(() => {
      const before = machine.state;
      machine.tick(Date.now(), !!parked);
      if (machine.state !== before) render();
      else { const c = el.querySelector('[data-clock]'); if (c) c.textContent = now().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }
      schedule();
    }, wait);
  }

  // Music arrives by push from the hub. A lyric change updates only the
  // lyric line, so focus and typed text are never stolen.
  deps.onMusic?.(() => {
    if (hidden) return;
    const track = deps.nowPlaying();
    const before = machine.state;
    if (before === 'idle' || before === 'lyric') machine.musicChanged(!!track?.playing, Date.now());
    else machine.hasMusic = !!track?.playing;
    const lyric = currentLyric(track);
    const key = JSON.stringify([track?.title, lyric]);
    if (machine.state !== before) { lastLyricKey = key; render(); schedule(); return; }
    if (key === lastLyricKey) return;
    lastLyricKey = key;
    const node = el.querySelector('[data-lyric]');
    if (node && (machine.state === 'lyric' || machine.state === 'expanded')) {
      node.textContent = lyric.kind === 'line' ? lyric.text : lyric.note;
      node.className = lyric.kind === 'line' ? 'lyric' : 'muted';
    } else if (machine.state === 'lyric') render();
  });

  render(); schedule();
  return machine;
}
