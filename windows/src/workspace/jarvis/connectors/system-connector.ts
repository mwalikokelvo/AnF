/**
 * Kevo system status connector — real measurements or nothing.
 *
 * What this replaced (Dec 17, 2026): network throughput from a random
 * number generator ("synthetic data that moves realistically"), processor
 * load guessed by spinning a loop for 10 ms, "memory" that was the
 * JavaScript heap with a hardcoded 64/512 MB fallback, and a process count
 * that was really the core count. The memory figure then fed the morning
 * briefing under its real-data-only setting, so a briefing that promised
 * verified local data spoke an invented number.
 *
 * Now the only source is the native Rust `system_stats` command (sampled
 * processor use, real memory, real volumes), plus the Web Battery API and
 * AnF's own audio/session state. Anything the platform does not expose is
 * `undefined` here and "not available" where it is shown — never 0 dressed
 * as a measurement, never a fallback figure. There is no network throughput
 * and no temperature: neither is measured, so neither is claimed. Memory
 * and processor pressure is the honest signal on a small laptop, and it is
 * the one that decides whether the local model pages.
 */
import type { NativeDiskInfo, NativeSystemStats } from '../../../core/bridge';

export type { NativeDiskInfo, NativeSystemStats };

export interface SystemTelemetry {
  /** Sampled processor use, 0-100. Undefined when not measured. */
  cpuLoadPct?: number;
  memoryUsedMb?: number;
  memoryTotalMb?: number;
  memoryAvailableMb?: number;
  memoryUsedPct?: number;
  /** Real volumes the OS reported with a size; empty when none were. */
  disks: NativeDiskInfo[];
  batteryPct: number | null;
  isCharging: boolean | null;
  /** Only when a player actually reported it; undefined = never measured. */
  audioEngineStatus?: 'idle' | 'playing' | 'processing';
  activeProcesses?: number;
  /** Propose-only pressure verdict, when memory or processor is tight. */
  pressure?: string;
  uptimeSeconds: number;
  timestamp: number;
}

/** Injectable native source, so tests supply real-shaped stats or none. */
export type SystemStatsProvider = () => Promise<NativeSystemStats | null>;

/**
 * The native stats, or null outside the desktop app. The bridge is imported
 * only after the Tauri check, so a plain browser and the Node tests never
 * load Tauri code just to be told there is nothing to measure.
 */
export async function fetchNativeSystemStats(): Promise<NativeSystemStats | null> {
  if (typeof window === 'undefined' || !('__TAURI_INTERNALS__' in window)) return null;
  try {
    const { Bridge } = await import('../../../core/bridge');
    return await Bridge.systemStats();
  } catch {
    return null;
  }
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
/** A percentage only when it is a real one. */
const percent = (v: unknown): number | undefined => (finite(v) && v >= 0 && v <= 100 ? v : undefined);
/** Bytes only when positive; zero from the OS means "not exposed". */
const bytes = (v: unknown): number | undefined => (finite(v) && v > 0 ? v : undefined);
/** Free space may really be zero — that is the most important reading there is. */
const freeBytes = (v: unknown): number | undefined => (finite(v) && v >= 0 ? v : undefined);
const mb = (v: number | undefined): number | undefined =>
  (v === undefined ? undefined : Math.round(v / 1_048_576));

export const TIGHT_MEMORY_BYTES = 2 * 1024 ** 3;
export const VERY_TIGHT_MEMORY_BYTES = 1024 ** 3;

/**
 * One plain verdict when the machine is under pressure, otherwise undefined.
 * Propose-only by construction: it suggests the user close something and
 * says Kevo will not. Nothing here kills, closes or downsizes anything —
 * the apps open on a small laptop are usually open on purpose, and a
 * companion that closes them to make room for itself has the job backwards.
 */
export function systemPressureVerdict(stats: NativeSystemStats | null | undefined): string | undefined {
  if (!stats) return undefined;
  const available = freeBytes(stats.memoryAvailableBytes);
  const total = bytes(stats.memoryTotalBytes);
  const cpu = percent(stats.cpuUsagePercent);
  const lines: string[] = [];
  if (available !== undefined && total !== undefined && available <= total) {
    if (available < VERY_TIGHT_MEMORY_BYTES) {
      lines.push('Memory is very tight, so the local model may page and answer slowly.');
    } else if (available < TIGHT_MEMORY_BYTES) {
      lines.push('Memory is tight, so the local model has little room.');
    }
  }
  if (cpu !== undefined && cpu >= 90) lines.push('The processor is nearly fully busy.');
  if (lines.length === 0) return undefined;
  lines.push('Closing something you are not using would help; I will not close anything myself.');
  return lines.join(' ');
}

/** Volumes the OS really sized, in its own order. */
export function realDisks(stats: NativeSystemStats | null | undefined): NativeDiskInfo[] {
  if (!Array.isArray(stats?.disks)) return [];
  return stats.disks.filter((d) => d && bytes(d.totalBytes) !== undefined
    && finite(d.availableBytes) && d.availableBytes >= 0 && d.availableBytes <= d.totalBytes
    && typeof d.mountPoint === 'string' && d.mountPoint.length > 0);
}

/**
 * The volume a status line should name: the system volume when the OS lists
 * one (`C:\\` or `/`), otherwise the largest real one. Undefined when no
 * volume was measured.
 */
export function mainDisk(stats: NativeSystemStats | null | undefined): NativeDiskInfo | undefined {
  const disks = realDisks(stats);
  return disks.find((d) => /^c:[\\/]?$/i.test(d.mountPoint) || d.mountPoint === '/')
    ?? [...disks].sort((a, b) => b.totalBytes - a.totalBytes)[0];
}

async function getBatteryInfo(): Promise<{ pct: number | null; charging: boolean | null }> {
  if (typeof navigator === 'undefined' || typeof (navigator as any).getBattery !== 'function') {
    return { pct: null, charging: null };
  }
  try {
    const batt = await (navigator as any).getBattery();
    if (!finite(batt?.level)) return { pct: null, charging: null };
    return { pct: Math.round(batt.level * 100), charging: typeof batt.charging === 'boolean' ? batt.charging : null };
  } catch {
    return { pct: null, charging: null };
  }
}

/**
 * Audio status only from a flag a player actually set. Nothing in
 * production sets it today, so an unset (or unknown) flag is undefined —
 * "idle" here used to be invented, then spoken as "No audio is playing"
 * under a Verified badge even when nothing at all had been measured.
 */
function detectAudioEngineStatus(): SystemTelemetry['audioEngineStatus'] {
  const flag = (globalThis as any).__anfAudioEngineStatus as string | undefined;
  return flag === 'idle' || flag === 'playing' || flag === 'processing' ? flag : undefined;
}

const _startTime = Date.now();

/**
 * A snapshot of what was really measured. A failed or absent native source
 * leaves every host field undefined rather than filling the shape in.
 */
export async function fetchSystemTelemetry(
  provider: SystemStatsProvider = fetchNativeSystemStats,
): Promise<SystemTelemetry> {
  const [stats, battery] = await Promise.all([
    provider().catch(() => null),
    getBatteryInfo(),
  ]);
  const total = bytes(stats?.memoryTotalBytes);
  const used = bytes(stats?.memoryUsedBytes);
  const available = freeBytes(stats?.memoryAvailableBytes);
  const within = (v: number | undefined) =>
    (v !== undefined && total !== undefined && v <= total ? v : undefined);
  return {
    cpuLoadPct: percent(stats?.cpuUsagePercent),
    memoryUsedMb: mb(within(used)),
    memoryTotalMb: mb(total),
    memoryAvailableMb: mb(within(available)),
    memoryUsedPct: total === undefined ? undefined : percent(stats?.memoryUsagePercent),
    disks: realDisks(stats),
    batteryPct: battery.pct,
    isCharging: battery.charging,
    audioEngineStatus: detectAudioEngineStatus(),
    activeProcesses: finite(stats?.processCount) && stats.processCount > 0 ? stats.processCount : undefined,
    pressure: systemPressureVerdict(stats),
    uptimeSeconds: Math.round((Date.now() - _startTime) / 1000),
    timestamp: Date.now(),
  };
}

/** A player reports its real status here; undefined clears it back to unmeasured. */
export function setAudioEngineStatus(status: SystemTelemetry['audioEngineStatus']): void {
  if (status === undefined) delete (globalThis as any).__anfAudioEngineStatus;
  else (globalThis as any).__anfAudioEngineStatus = status;
}

/**
 * Event-gated status updates. Pauses while the document is hidden or the
 * optional visibility target is off-screen — avoids forever polling (Gemini
 * audit). The default is 5 s: a real native sample is not free, and a status
 * line nobody is watching change does not need to change twice a second.
 */
export function startTelemetryPolling(
  onUpdate: (t: SystemTelemetry) => void,
  intervalMs = 5000,
  visibilityTarget?: HTMLElement | null,
): () => void {
  let active = true;
  let visible = typeof document === 'undefined' ? true : !document.hidden;
  let intersecting = true;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let observer: IntersectionObserver | null = null;

  const schedule = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    if (!active || !visible || !intersecting) return;
    timer = setTimeout(tick, intervalMs);
  };

  const tick = async () => {
    if (!active || !visible || !intersecting) return;
    try {
      const t = await fetchSystemTelemetry();
      if (active && visible && intersecting) onUpdate(t);
    } catch {
      /* swallow */
    }
    schedule();
  };

  const onVisibility = () => {
    visible = !document.hidden;
    if (visible) void tick();
    else if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibility);
  }

  if (typeof IntersectionObserver !== 'undefined' && visibilityTarget) {
    observer = new IntersectionObserver(
      (entries) => {
        intersecting = entries.some((e) => e.isIntersecting);
        if (intersecting) void tick();
        else if (timer) {
          clearTimeout(timer);
          timer = null;
        }
      },
      { threshold: 0.05 }
    );
    observer.observe(visibilityTarget);
  }

  void tick();

  return () => {
    active = false;
    if (timer) clearTimeout(timer);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibility);
    }
    observer?.disconnect();
  };
}
