/**
 * Battery / system status by voice: "how much battery?", "battery level",
 * "system status", "how much free space".
 *
 * Local only: the Web Battery API, `navigator.storage.estimate()`,
 * `navigator.deviceMemory`, and AnF's own session uptime. Anything the
 * platform does not expose is reported as not available — never invented.
 *
 * Canonical pick: `grok/kevo-news-battery-pomodoro` (its `kevo-battery.ts`
 * used the real Web Battery API). The `kevo-system-status.ts` from
 * `grok/kevo-clipboard-playlist-status` was NOT used: it answered from a
 * hardcoded mock (78% battery, 42.5 GB free), which would have been invented
 * data. Storage here is the origin's remaining quota from
 * `navigator.storage.estimate()` — reported as storage for AnF, not whole-disk
 * free space, because the browser exposes nothing else.
 */
import { bareRequest } from './kevo-fun';

/** Injectable platform surface, so tests can supply real-shaped fakes. */
export interface SystemEnv {
  /** Resolves to { level 0..1, charging }, or null when there is no battery API. */
  getBattery?: () => Promise<{ level: number; charging: boolean } | null>;
  /** Resolves to { quota, usage } in bytes, or null when unavailable. */
  storageEstimate?: () => Promise<{ quota?: number; usage?: number } | null>;
  /** `navigator.deviceMemory`: approximate RAM in GB, or undefined. */
  deviceMemory?: number;
  /** Milliseconds the app session started; used for the honest session-uptime line. */
  sessionStartedAtMs?: number;
  nowMs?: () => number;
}

/** When the module loaded — the start of this AnF session. */
const sessionStartedAt = Date.now();

function defaultEnv(): SystemEnv {
  const nav = typeof navigator !== 'undefined' ? (navigator as unknown as Record<string, any>) : undefined;
  return {
    getBattery: typeof nav?.getBattery === 'function' ? () => nav.getBattery() : undefined,
    storageEstimate: typeof nav?.storage?.estimate === 'function' ? () => nav.storage.estimate() : undefined,
    deviceMemory: typeof nav?.deviceMemory === 'number' ? nav.deviceMemory : undefined,
    sessionStartedAtMs: sessionStartedAt,
    nowMs: () => Date.now(),
  };
}

/** "how much battery?", "how much battery do I have left?", "what's the battery level", "battery". */
export function isBatteryRequest(lower: string): boolean {
  const said = bareRequest(lower);
  return /^(?:(?:what(?:'s| is) )?(?:the |my )?battery(?: level| status)?|how much battery(?: (?:is left|do i have(?: left)?|have i got(?: left)?))?|battery)$/.test(said);
}

/**
 * "system status", "how much free space", "how much memory do I have",
 * "how is the system doing overall - storage, memory, uptime?". The trailing
 * list may only name status parts, so "how is the system doing in the exam"
 * stays a question for the AI.
 */
export function isSystemStatusRequest(lower: string): boolean {
  const said = bareRequest(lower);
  const parts = String.raw`(?:storage|memory|uptime|battery|disk)(?:\s*,\s*(?:storage|memory|uptime|battery|disk))*(?:\s+and\s+(?:storage|memory|uptime|battery|disk))?`;
  return new RegExp(
    String.raw`^(?:system status|how(?:'s| is) (?:the |my )?(?:system|computer)(?: doing)?(?: overall)?(?:\s*[-,]\s*${parts})?|how much (?:free )?(?:space|storage)(?: (?:is|do i have) (?:free|left))?|how much memory (?:do i have|is (?:free|left))|what(?:'s| is) (?:the |my )?system status)$`,
  ).test(said);
}

/** "2 hours 15 minutes", "45 minutes", "30 seconds". */
export function formatUptime(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return `${hours} hour${hours === 1 ? '' : 's'}${minutes > 0 ? ` ${minutes} minute${minutes === 1 ? '' : 's'}` : ''}`;
  if (minutes > 0) return `${minutes} minute${minutes === 1 ? '' : 's'}`;
  return `${seconds} second${seconds === 1 ? '' : 's'}`;
}

/** Bytes as gigabytes with one decimal, e.g. "4.2 gigabytes". */
export function formatGb(bytes: number): string {
  return `${(bytes / 1_000_000_000).toFixed(1)} gigabytes`;
}

/** Battery level + charging state, or an honest "not available". */
export async function getBatteryStatus(env: SystemEnv = defaultEnv()): Promise<string> {
  if (!env.getBattery) return 'Battery status is not available on this device.';
  try {
    const bat = await env.getBattery();
    if (!bat || typeof bat.level !== 'number') return 'Battery status is not available on this device.';
    const level = Math.round(bat.level * 100);
    return `Battery is at ${level} percent and ${bat.charging ? 'charging' : 'not charging'}.`;
  } catch {
    return 'I could not read the battery status.';
  }
}

/**
 * Full status: battery, storage free for AnF, approximate memory, session
 * uptime. Each part is included only when the platform really exposes it;
 * battery always gets a line (available or not), so a status answer never
 * silently omits it.
 */
export async function getSystemStatus(env: SystemEnv = defaultEnv()): Promise<string> {
  const parts: string[] = [];
  parts.push(await getBatteryStatus(env));
  try {
    const est = await env.storageEstimate?.();
    if (est && typeof est.quota === 'number' && typeof est.usage === 'number' && est.quota > est.usage) {
      parts.push(`About ${formatGb(est.quota - est.usage)} of storage free for AnF.`);
    }
  } catch {
    // Storage estimate failing is not an error to speak: the line is just omitted.
  }
  if (typeof env.deviceMemory === 'number' && env.deviceMemory > 0) {
    parts.push(`About ${env.deviceMemory} gigabytes of memory.`);
  }
  if (typeof env.sessionStartedAtMs === 'number' && env.nowMs) {
    parts.push(`AnF has been open for ${formatUptime(env.nowMs() - env.sessionStartedAtMs)}.`);
  }
  return parts.join(' ');
}
