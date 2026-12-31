/**
 * Battery / system status by voice: "how much battery?", "battery level",
 * "system status", "how much free space".
 *
 * Local only: in the desktop app the native Rust stats (sampled processor
 * use, real memory free, the real system volume), the Web Battery API and
 * AnF's own session uptime. In a plain browser, where none of that is
 * exposed, it says so and falls back to the labelled approximations
 * (`navigator.storage.estimate()`, `navigator.deviceMemory`). Anything the
 * platform does not expose is reported as not available — never invented,
 * and no temperature is claimed: none is trustworthy on the target laptop.
 * Tight memory gets a propose-only verdict; Kevo never closes the user's
 * apps to make room for itself.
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
import {
  fetchNativeSystemStats, mainDisk, systemPressureVerdict, type NativeSystemStats,
} from '../connectors/system-connector';

/** Injectable platform surface, so tests can supply real-shaped fakes. */
export interface SystemEnv {
  /** Resolves to { level 0..1, charging }, or null when there is no battery API. */
  getBattery?: () => Promise<{ level: number; charging: boolean } | null>;
  /** Resolves to { quota, usage } in bytes, or null when unavailable. */
  storageEstimate?: () => Promise<{ quota?: number; usage?: number } | null>;
  /** `navigator.deviceMemory`: approximate RAM in GB, or undefined. */
  deviceMemory?: number;
  /** Native host stats, or null where the platform exposes none. */
  systemStats?: () => Promise<NativeSystemStats | null>;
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
    systemStats: fetchNativeSystemStats,
    sessionStartedAtMs: sessionStartedAt,
    nowMs: () => Date.now(),
  };
}

/** "how much battery?", "how much battery do I have left?", "what's the battery level", "battery". */
export function isBatteryRequest(lower: string): boolean {
  const said = bareRequest(lower);
  return /^(?:(?:what(?:'s| is) )?(?:the |my )?battery(?: level| status| percent)?|how much battery(?: (?:is left|do i have(?: left)?|have i got(?: left)?))?|battery(?: percent)?)$/.test(said);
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

/** "C:" from `C:\\`, "the main disk" for `/`, the mount point otherwise. */
function diskName(mountPoint: string): string {
  if (mountPoint === '/') return 'the main disk';
  const drive = /^([a-z]):[\\/]?$/i.exec(mountPoint);
  return drive ? `${drive[1].toUpperCase()}:` : mountPoint;
}

/**
 * The measured lines, or the honest absence of each. A partial reading stays
 * partial: memory without a processor sample says the processor is not
 * available rather than quietly dropping it, so silence is never mistaken
 * for "fine".
 */
function nativeStatusLines(stats: NativeSystemStats): string[] {
  const lines: string[] = [];
  const total = stats.memoryTotalBytes;
  const available = stats.memoryAvailableBytes;
  if (Number.isFinite(total) && total > 0 && Number.isFinite(available) && available >= 0 && available <= total) {
    lines.push(`${formatGb(available)} of memory free, out of ${formatGb(total)}.`);
  } else {
    lines.push('Memory use is not available.');
  }
  const cpu = stats.cpuUsagePercent;
  lines.push(typeof cpu === 'number' && Number.isFinite(cpu) && cpu >= 0 && cpu <= 100
    ? `Processor ${Math.round(cpu)} percent busy.`
    : 'Processor use is not available.');
  const disk = mainDisk(stats);
  lines.push(disk
    ? `${formatGb(disk.availableBytes)} free on ${diskName(disk.mountPoint)}.`
    : 'Disk space is not available.');
  const pressure = systemPressureVerdict(stats);
  if (pressure) lines.push(pressure);
  return lines;
}

/**
 * Full status: battery, then measured memory/processor/disk with a
 * propose-only pressure verdict, then session uptime. Where no native
 * measurement exists it says exactly that and only then adds the labelled
 * browser approximations — the two are never mixed, because "storage free
 * for AnF" beside a real volume reads as a second, contradicting disk.
 */
export async function getSystemStatus(env: SystemEnv = defaultEnv()): Promise<string> {
  const parts: string[] = [];
  parts.push(await getBatteryStatus(env));
  let stats: NativeSystemStats | null = null;
  try {
    stats = (await env.systemStats?.()) ?? null;
  } catch {
    stats = null;
  }
  if (stats) {
    parts.push(...nativeStatusLines(stats));
  } else {
    parts.push('Real memory, processor and disk use are not available here.');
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
  }
  if (typeof env.sessionStartedAtMs === 'number' && env.nowMs) {
    parts.push(`AnF has been open for ${formatUptime(env.nowMs() - env.sessionStartedAtMs)}.`);
  }
  return parts.join(' ');
}
