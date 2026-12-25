/**
 * Battery / system status by voice: "how much battery?", "battery level",
 * "system status", "how much free space".
 *
 * Local only: in the desktop app the native Rust stats (sampled processor
 * use, real memory free, the real system volume), a one-shot Windows battery
 * snapshot, the Web Battery API on other platforms and AnF's own session uptime. In a plain browser, where none of that is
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
import type { NativeBatteryStatus } from '../../../core/bridge';
import { bareRequest } from './kevo-fun';
import {
  fetchNativeSystemStats, mainDisk, systemPressureVerdict, type NativeSystemStats,
} from '../connectors/system-connector';

interface WebBatteryReading { level: number; charging: boolean; chargingTime?: number; dischargingTime?: number }

/** Injectable platform surface, so tests can supply real-shaped fakes. */
export interface SystemEnv {
  /** Native Windows power snapshot; null only on an unsupported platform. */
  nativeBattery?: () => Promise<NativeBatteryStatus | null>;
  /** Web Battery API, where genuinely exposed by the platform. */
  getBattery?: () => Promise<WebBatteryReading | null>;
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
    nativeBattery: typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
      ? async () => (await import('../../../core/bridge')).Bridge.batteryStatus() : undefined,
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
  return /^(?:(?:what(?:'s| is) )?(?:the |my )?battery(?: level| status| percentage| life| time remaining)?|how much battery(?: (?:is left|do i have(?: left)?|have i got(?: left)?))?|how much (?:battery (?:life|time)|time on (?:the |my )?battery)(?: (?:is left|is remaining|do i have(?: left)?|have i got(?: left)?))?|how long (?:will|does|can) (?:the |my |this )?battery (?:last|keep going)|how long (?:is left|do i have left) on (?:the |my )?battery|how much time (?:is left|do i have left) on (?:the |my )?battery|(?:is|are) (?:the |my |this )?(?:battery|laptop|computer|pc) (?:charging|plugged in|on battery|on battery power)|am i (?:on battery(?: power)?|plugged in)|how (?:long|much time) (?:until|till) (?:the |my )?battery (?:is |gets )?(?:fully charged|full)|battery remaining time)$/.test(said);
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

const validPercent = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100;
const validTime = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 0xffffffff;
const timePhrase = (seconds: number) => seconds < 60 ? 'less than a minute' : `about ${formatUptime(seconds * 1000)}`;

/** Windows answers distinguish AC power, charging, and discharging. */
function nativeBatterySpeech(bat: NativeBatteryStatus): string {
  if (bat.batteryPresent === false) return 'Windows reports no system battery.';
  const level = validPercent(bat.levelPercent) ? `Battery is at ${Math.round(bat.levelPercent)} percent` : 'Battery level is not available';
  if (bat.onAc === false && bat.charging === true) return `${level}; Windows reports inconsistent power and charging status. No reliable time estimate is available.`;
  if (bat.onAc === true && bat.charging === false && bat.levelPercent === 100) return `${level}; plugged in, not charging. The battery is full.`;
  const power = bat.onAc === true
    ? bat.charging === true ? 'plugged in and charging' : bat.charging === false ? 'plugged in, not charging' : 'plugged in; charging status is unknown'
    : bat.onAc === false ? 'on battery power' : bat.charging === true ? 'charging; power source is unknown' : 'power source is unknown';
  if (bat.onAc === false && bat.charging !== true) {
    const estimate = bat.remainingSeconds === 0 && bat.levelPercent === 0 && bat.batteryPresent === true ? 'Windows estimates less than a minute remaining.' : validTime(bat.remainingSeconds) ? `Windows estimates ${timePhrase(bat.remainingSeconds)} remaining.` : 'Windows does not have a remaining battery time estimate.';
    return `${level}; ${power}. ${estimate}`;
  }
  return `${level}; ${power}. ${bat.charging === true ? 'Windows does not provide time to full charge in this snapshot.' : 'Windows does not have a remaining battery time estimate on AC or when the power source is unknown.'}`;
}

/** Web values can be unavailable or ambiguous: 100%, charging, zero charge
 * time and infinite discharge time are also the API's defaults without a battery. */
function webBatterySpeech(bat: WebBatteryReading): string {
  if (typeof bat.level !== 'number' || !validPercent(bat.level * 100) || typeof bat.charging !== 'boolean') return 'Battery status is not available on this device.';
  const level = Math.round(bat.level * 100);
  if (bat.charging && bat.level === 1 && !validTime(bat.chargingTime)) {
    return 'The browser reports 100 percent, but cannot distinguish a full battery from unavailable battery information.';
  }
  const prefix = `Battery is at ${level} percent and ${bat.charging ? 'charging' : 'not charging'}.`;
  const seconds = bat.charging ? bat.chargingTime : bat.dischargingTime;
  if (validTime(seconds)) return `${prefix} The browser estimates ${timePhrase(seconds)} ${bat.charging ? 'until fully charged' : 'remaining'}.`;
  return `${prefix} The browser does not have a ${bat.charging ? 'time to full charge' : 'remaining battery time'} estimate.`;
}

/** Single native read on Windows, otherwise the actual browser API. Native
 * failure is not hidden behind a WebView's potentially synthetic defaults. */
export async function getBatteryStatus(env: SystemEnv = defaultEnv()): Promise<string> {
  try {
    if (env.nativeBattery) {
      const native = await env.nativeBattery();
      if (native) return nativeBatterySpeech(native);
    }
    if (!env.getBattery) return 'Battery status is not available on this device.';
    const bat = await env.getBattery();
    return bat ? webBatterySpeech(bat) : 'Battery status is not available on this device.';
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
