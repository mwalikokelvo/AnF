// Workspace host for the Always&Forever notch island. Its own entry script
// in workspace.html, so the workspace shell and staging work in main.ts are
// untouched. Fixed top-centre; Hide leaves one small reopen chip so the
// island can never permanently cover search or work.
import { mountNotchIsland } from './notch-island';
import { onNowPlaying, readNowPlaying, readPlayerControls } from './now-playing';
import { askTier } from '../core/ai-tiers-client';
import { Bridge, IS_TAURI } from '../core/bridge';
import {
  DEFAULT_TIER_CONFIG, endpointAllowed, type TierConfig,
} from '../../../shared/domain/ai-tiers';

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

const root = document.getElementById('notch-root');
if (root) {
  root.style.cssText = 'position:fixed;top:0;left:50%;transform:translateX(-50%);z-index:180;width:min(560px,100vw);pointer-events:none';
  const inner = document.createElement('div');
  inner.style.pointerEvents = 'auto';
  root.append(inner);
  mountNotchIsland(inner, {
    nowPlaying: readNowPlaying,
    controls: readPlayerControls,
    onMusic: onNowPlaying,
    // No user-chosen place exists in settings yet, and none is guessed:
    // the honest empty state stays until weather location wiring lands.
    weather: async () => null,
    system: async () => {
      const out: { batteryPct?: number; charging?: boolean; ramGbApprox?: number; cpuPct?: number } = {};
      const stats = await Bridge.systemStats().catch(() => null);
      if (stats) {
        if (typeof stats.cpuUsagePercent === 'number') out.cpuPct = stats.cpuUsagePercent;
        if (typeof stats.memoryTotalBytes === 'number' && stats.memoryTotalBytes > 0) {
          out.ramGbApprox = Math.round(stats.memoryTotalBytes / 1024 ** 3);
        }
      }
      const nav = navigator as Navigator & { getBattery?: () => Promise<{ level: number; charging: boolean }> };
      const battery = await nav.getBattery?.().catch(() => undefined);
      if (battery) { out.batteryPct = battery.level * 100; out.charging = battery.charging; }
      return out;
    },
    askTier: (req) => askTier(req, loadTierConfig(), localAnswer),
  });
}
