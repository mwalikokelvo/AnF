// Notch additions inside the EXISTING music island (the dock): greeting and
// clock row, an Ask panel, and a More panel (vinyl/cassette visual, honest
// weather, device glance). The dock keeps its own shell, ambience, transport,
// mini/pinned states, queue, lyrics and full player — nothing here duplicates
// a control the dock already has, and there is no second island.
import { AUTO_MINIMIZE_MS, greeting, privacyLabel, submitAsk } from './notch-core';
import { readNowPlaying } from './now-playing';
import { askTier } from '../core/ai-tiers-client';
import { Bridge, IS_TAURI } from '../core/bridge';
import { DEFAULT_TIER_CONFIG, endpointAllowed, type TierConfig } from '../../../shared/domain/ai-tiers';

/** Same validated, non-secret config Settings writes; defaults are local-only. */
function loadTierConfig(): TierConfig {
  const base: TierConfig = { ...DEFAULT_TIER_CONFIG, providers: [], acknowledged: { A: false, B: false } };
  try {
    const raw = JSON.parse(localStorage.getItem('ai-tiers') ?? '{}');
    if (typeof raw.cloudEnabled === 'boolean') base.cloudEnabled = raw.cloudEnabled;
    if (typeof raw.endpoint === 'string' && endpointAllowed(raw.endpoint)) base.endpoint = raw.endpoint;
    if (Array.isArray(raw.providers)) base.providers = [...new Set<string>(raw.providers.filter((x: unknown): x is string => typeof x === 'string'))];
    if (raw.acknowledged) base.acknowledged = { A: raw.acknowledged.A === true, B: raw.acknowledged.B === true };
  } catch { /* local-only defaults */ }
  return base;
}

/**
 * Local brain only: kevo_ask goes straight to the on-device engine (never
 * the provider-dependent chat_send), answer-only, no tools, so a private
 * island ask cannot leave the device or act on anything.
 */
async function localAnswer(prompt: string): Promise<string> {
  if (!IS_TAURI) throw new Error('local Kevo is not wired on this surface yet; nothing was sent anywhere.');
  const { invoke } = await import('@tauri-apps/api/core');
  const reply = await invoke<{ text?: string | null } | string>('kevo_ask', {
    id: Date.now(), query: prompt, history: [], model: 'balanced',
    system: 'You are Kevo, answering on this device. Answer the question plainly and briefly. You have no tools here: never claim to have sent, deleted, bought, released or changed anything.',
  });
  const text = typeof reply === 'string' ? reply : reply.text ?? '';
  if (!text.trim()) throw new Error('the local brain returned no answer. Try asking another way.');
  return text.trim();
}

export function islandExtras(): HTMLElement {
  const root = document.createElement('div');
  root.className = 'island-notch';
  root.innerHTML = `
    <div class="island-notch-row">
      <span class="island-notch-mark" aria-hidden="true"></span>
      <span class="island-notch-clock" data-clock></span>
      <span class="island-notch-greet" data-greet></span>
      <span style="flex:1"></span>
      <button type="button" data-a="ask" aria-expanded="false">Ask</button>
      <button type="button" data-a="more" aria-expanded="false">More</button>
    </div>
    <div data-panel="more" hidden>
      <div class="island-notch-row" style="align-items:flex-start;flex-wrap:wrap">
        <div data-visual aria-hidden="true"></div>
        <div style="flex:1;min-width:180px">
          <strong data-track></strong>
          <p class="island-notch-muted" data-weather>Weather not set up here yet — no location is guessed.</p>
          <p class="island-notch-muted" data-system>This device: checking…</p>
          <button type="button" data-a="visual" aria-pressed="false">Cassette</button>
        </div>
      </div>
    </div>
    <div data-panel="ask" hidden>
      <label for="island-notch-q"><strong>Ask Kevo</strong></label>
      <p class="island-notch-muted">${privacyLabel('private', false)}</p>
      <div class="island-notch-row">
        <input id="island-notch-q" type="text" autocomplete="off" aria-label="Ask Kevo" placeholder="Type a question…">
        <button type="button" data-a="send">Ask</button>
      </div>
      <p class="island-notch-muted">Dictation is not available here; typing works.</p>
      <label class="island-notch-muted"><input type="checkbox" data-a="cloud"> Use my cloud key if faster (private stays Tier A)</label>
      <p role="status" aria-live="polite" data-message></p>
      <div class="island-notch-row" data-confirm hidden>
        <button type="button" data-a="confirm">Confirm on screen</button>
        <button type="button" data-a="cancel">Cancel</button>
      </div>
    </div>`;
  const el = <T extends HTMLElement = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  let visual: 'vinyl' | 'cassette' = 'vinyl';
  let parked = '';
  let busy = false;
  let closeTimer: ReturnType<typeof setTimeout> | undefined;
  let clockTimer: ReturnType<typeof setTimeout> | undefined;

  // One minute timeout for the clock, never polling (AGENTS.md rule 4).
  const paintClock = () => {
    const now = new Date();
    el('[data-clock]').textContent = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    el('[data-greet]').textContent = greeting(now);
    clearTimeout(clockTimer);
    clockTimer = setTimeout(paintClock, 60_000 - (Date.now() % 60_000) + 50);
  };
  paintClock();

  const paintVisual = () => {
    el('[data-visual]').innerHTML = visual === 'vinyl'
      ? '<div class="island-notch-disc"><i></i></div>'
      : '<div class="island-notch-tape">Always&amp;Forever<br><i></i><i></i></div>';
    const btn = el<HTMLButtonElement>('[data-a="visual"]');
    btn.textContent = visual === 'vinyl' ? 'Cassette' : 'Vinyl';
    btn.setAttribute('aria-pressed', String(visual === 'cassette'));
    const track = readNowPlaying();
    el('[data-track]').textContent = track ? `${track.title}${track.artist ? ' — ' + track.artist : ''}` : 'Nothing playing';
  };

  async function refreshSystem(): Promise<void> {
    const parts: string[] = [];
    const stats = await Bridge.systemStats().catch(() => null);
    parts.push(typeof stats?.cpuUsagePercent === 'number' ? `CPU ${Math.round(stats.cpuUsagePercent)}%` : 'CPU: not exposed here');
    parts.push(typeof stats?.memoryTotalBytes === 'number' && stats.memoryTotalBytes > 0
      ? `RAM ≈ ${Math.round(stats.memoryTotalBytes / 1024 ** 3)} GB` : 'RAM: not exposed here');
    const nav = navigator as Navigator & { getBattery?: () => Promise<{ level: number; charging: boolean }> };
    const battery = await nav.getBattery?.().catch(() => undefined);
    parts.push(battery ? `Battery ${Math.round(battery.level * 100)}%${battery.charging ? ' (charging)' : ''}` : 'Battery: not exposed here');
    el('[data-system]').textContent = `This device: ${parts.join(' · ')}`;
  }

  function show(panel: 'ask' | 'more' | null): void {
    clearTimeout(closeTimer);
    for (const name of ['ask', 'more'] as const) {
      el(`[data-panel="${name}"]`).hidden = panel !== name;
      el(`[data-a="${name}"]`).setAttribute('aria-expanded', String(panel === name));
    }
    if (panel === 'more') {
      paintVisual(); void refreshSystem();
      // Auto-minimize the glance only; an open ask or parked approval never closes itself.
      closeTimer = setTimeout(() => { if (!parked) show(null); }, AUTO_MINIMIZE_MS);
    }
    if (panel === 'ask') el<HTMLInputElement>('#island-notch-q').focus();
  }
  const toggle = (panel: 'ask' | 'more') => show(el(`[data-panel="${panel}"]`).hidden ? panel : null);
  el('[data-a="ask"]').addEventListener('click', () => toggle('ask'));
  el('[data-a="more"]').addEventListener('click', () => toggle('more'));
  el('[data-a="visual"]').addEventListener('click', () => { visual = visual === 'vinyl' ? 'cassette' : 'vinyl'; paintVisual(); });

  async function ask(prompt: string, confirmed = false): Promise<void> {
    if (busy) return;
    busy = true;
    const cloud = el<HTMLInputElement>('[data-a="cloud"]').checked;
    try {
      const out = await submitAsk(prompt, { sensitivity: 'private', preferCloud: cloud, input: 'typed', confirmed },
        { askTier: (req) => askTier(req, loadTierConfig(), localAnswer) });
      if (out.status === 'parked') { parked = out.prompt; el('[data-message]').textContent = out.note; }
      else if (out.status === 'refused') { parked = ''; el('[data-message]').textContent = out.note; }
      else {
        parked = '';
        el('[data-message]').textContent = `${out.answer.text} — ${out.answer.tier === 'local' ? 'answered on this device' : `Tier ${out.answer.tier} (${out.answer.servedBy})`}. ${out.privacyLabel}`;
      }
    } catch (err) {
      parked = '';
      el('[data-message]').textContent = `Could not answer: ${String(err).replace(/^Error: /, '')}`;
    } finally {
      busy = false;
      el('[data-confirm]').hidden = !parked;
    }
  }
  el('[data-a="send"]').addEventListener('click', () => void ask(el<HTMLInputElement>('#island-notch-q').value));
  el<HTMLInputElement>('#island-notch-q').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') void ask((e.target as HTMLInputElement).value);
  });
  el('[data-a="confirm"]').addEventListener('click', () => void ask(parked, true));
  el('[data-a="cancel"]').addEventListener('click', () => {
    parked = ''; el('[data-confirm]').hidden = true;
    el('[data-message]').textContent = 'Cancelled. Nothing was done.';
  });
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape') show(null); });
  return root;
}
