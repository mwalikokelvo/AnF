// JARVIS-class gap surface (original): home/device control, scenes,
// ambient status, personality + continuity.
//
// Already in AnF and NOT rebuilt here: wake word + ears listener,
// hold-to-talk guard, voice routines, conversational/factual memory,
// HUD, system telemetry, morning wake ladder. The Skydive/Codex lane
// owns the live voice loop, screen context, computer-use executor,
// persistent background agent, video/3D/games. This module fills only
// the gaps none of those cover:
// - a local-only home device registry (LAN addresses only; a public
//   address is refused, so control never silently leaves the house),
// - scenes: named bundles of device steps with honest verdicts
//   (locks always need a tap; voice never unlocks),
// - one ambient status line built only from supplied measurements,
// - a personality profile + continuity greeting that persists.
// Pure core, no network. The panel may attempt a user-supplied local
// control URL and receipts the real result; nothing is claimed sent
// unless the device answered.

export type DeviceKind = 'light' | 'plug' | 'lock' | 'thermostat' | 'speaker' | 'other';
export interface HomeDevice {
  id: string; name: string; kind: DeviceKind; room: string;
  /** LAN host or IP the user entered. Public addresses are refused. */
  address: string;
  /** Optional local control URL (http on the LAN). Empty = manual step. */
  controlUrl?: string;
  on?: boolean;
}
export interface SceneStep { deviceId: string; action: 'on' | 'off' | 'lock' | 'unlock' | 'set'; value?: string }
export interface Scene { id: string; name: string; steps: SceneStep[] }
export interface StepVerdict {
  step: SceneStep; deviceName: string;
  verdict: 'run' | 'confirm' | 'manual' | 'blocked'; reason: string;
}

const PRIVATE_V4 = [
  /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/,
  /^192\.168\.\d{1,3}\.\d{1,3}$/,
  /^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/,
  /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/,
];

/** True only for loopback, RFC1918 LAN, or .local mDNS names. */
export function isLocalAddress(address: string): boolean {
  const host = address.trim().toLowerCase().replace(/^https?:\/\//, '').split(/[/:]/)[0];
  if (!host) return false;
  if (host === 'localhost' || host.endsWith('.local')) return true;
  if (!PRIVATE_V4.some((re) => re.test(host))) return false;
  return host.split('.').every((o) => Number(o) <= 255);
}

export function validateDevice(d: HomeDevice): string | null {
  if (!d.name.trim()) return 'device needs a name';
  if (!isLocalAddress(d.address))
    return `"${d.address}" is not a local-network address — home control stays in the house, no cloud route is added`;
  if (d.controlUrl) {
    let url: URL;
    try { url = new URL(d.controlUrl); } catch { return 'control URL is not a valid URL'; }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return 'control URL must be http(s)';
    if (url.username || url.password) return 'control URL must not carry credentials';
    if (!isLocalAddress(url.hostname))
      return 'control URL must point at a local-network address';
  }
  return null;
}

/**
 * Plan a scene. Locks: locking may run; unlocking always needs a tap
 * and voice can never unlock. Devices without a control URL are
 * honest manual steps, never pretend-run.
 */
export function planScene(
  scene: Scene, devices: HomeDevice[], source: 'voice' | 'typed' | 'tap',
): StepVerdict[] {
  const byId = new Map(devices.map((d) => [d.id, d]));
  return scene.steps.map((step) => {
    const device = byId.get(step.deviceId);
    if (!device) return { step, deviceName: step.deviceId, verdict: 'blocked' as const,
      reason: 'device not in the registry' };
    const invalid = validateDevice(device);
    if (invalid) return { step, deviceName: device.name, verdict: 'blocked' as const, reason: invalid };
    if (step.action === 'unlock')
      return { step, deviceName: device.name, verdict: 'confirm' as const,
        reason: source === 'voice'
          ? 'voice never unlocks — confirm with a tap'
          : 'unlocking always needs a tap to confirm' };
    if (!device.controlUrl)
      return { step, deviceName: device.name, verdict: 'manual' as const,
        reason: 'no local control URL — manual step, AnF sends nothing' };
    return { step, deviceName: device.name, verdict: 'run' as const,
      reason: 'local control URL on the home network' };
  });
}

/** Preset scenes derived from the actual registry, never invented devices. */
export function presetScenes(devices: HomeDevice[]): Scene[] {
  const switchable = devices.filter((d) => d.kind === 'light' || d.kind === 'plug');
  const locks = devices.filter((d) => d.kind === 'lock');
  const scenes: Scene[] = [];
  if (switchable.length) {
    scenes.push({ id: 'all-off', name: 'All off',
      steps: switchable.map((d) => ({ deviceId: d.id, action: 'off' as const })) });
    scenes.push({ id: 'evening', name: 'Evening lights',
      steps: switchable.filter((d) => d.kind === 'light')
        .map((d) => ({ deviceId: d.id, action: 'on' as const })) });
  }
  if (locks.length)
    scenes.push({ id: 'lock-up', name: 'Lock up',
      steps: locks.map((d) => ({ deviceId: d.id, action: 'lock' as const })) });
  return scenes.filter((s) => s.steps.length > 0);
}

// --- Ambient status: one line, only from supplied facts ---
export interface AmbientInput {
  micOn?: boolean; brain?: 'local' | 'paired-pc' | 'unavailable' | 'unknown';
  batteryPct?: number; nextCommitment?: string; devicesOn?: number; devicesTotal?: number;
}
export function ambientStatus(input: AmbientInput): { line: string; level: 'ok' | 'attention' } {
  const parts: string[] = [];
  let attention = false;
  parts.push(input.micOn === undefined ? 'mic unknown' : input.micOn ? 'mic on — say the wake word or hold F9' : 'mic off');
  if (input.brain === 'local') parts.push('brain on this device');
  else if (input.brain === 'paired-pc') parts.push('brain on paired PC');
  else if (input.brain === 'unavailable') { parts.push('brain unavailable'); attention = true; }
  else parts.push('brain unknown');
  if (input.batteryPct !== undefined) {
    parts.push(`battery ${Math.round(input.batteryPct)}%`);
    if (input.batteryPct <= 20) attention = true;
  }
  if (input.devicesTotal !== undefined && input.devicesTotal > 0)
    parts.push(`${input.devicesOn ?? 0}/${input.devicesTotal} home devices on`);
  if (input.nextCommitment) parts.push(`next: ${input.nextCommitment}`);
  return { line: parts.join(' · '), level: attention ? 'attention' : 'ok' };
}

// --- Personality + continuity ---
export interface Personality {
  addressForm: string; // how Kevo addresses the user, e.g. "sir" or "" for none
  verbosity: 'brief' | 'normal' | 'detailed';
  tone: 'warm' | 'plain' | 'playful';
}
export const DEFAULT_PERSONALITY: Personality = { addressForm: '', verbosity: 'brief', tone: 'plain' };

export function continuityGreeting(
  p: Personality, opts: { hour: number; lastSeenAt?: number; now: number; openThreads?: string[] },
): string {
  const daypart = opts.hour < 5 ? 'Still up' : opts.hour < 12 ? 'Good morning'
    : opts.hour < 18 ? 'Good afternoon' : 'Good evening';
  const address = p.addressForm.trim() ? `, ${p.addressForm.trim()}` : '';
  let line = `${daypart}${address}.`;
  if (opts.lastSeenAt !== undefined) {
    const gapH = (opts.now - opts.lastSeenAt) / 3_600_000;
    if (gapH >= 20) line += ' It has been a day or more since we last talked.';
    else if (gapH >= 4) line += ' Picking up where we left off.';
  }
  const threads = (opts.openThreads ?? []).filter(Boolean).slice(0, p.verbosity === 'brief' ? 1 : 3);
  if (threads.length)
    line += ` Open: ${threads.join('; ')}.`;
  if (p.tone === 'playful' && p.verbosity !== 'brief') line += ' At your service.';
  return line;
}

// --- Persistence (device-local only) ---
export interface HomeStore {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}
const KEY = 'anf.jarvis-home.v1';
export interface HomeState { devices: HomeDevice[]; personality: Personality; lastSeenAt?: number }
const KINDS: DeviceKind[] = ['light', 'plug', 'lock', 'thermostat', 'speaker', 'other'];

export function normalizeHomeState(raw: unknown): HomeState {
  const empty: HomeState = { devices: [], personality: { ...DEFAULT_PERSONALITY } };
  if (!raw || typeof raw !== 'object') return empty;
  const r = raw as Record<string, unknown>;
  const devices: HomeDevice[] = [];
  if (Array.isArray(r.devices)) for (const item of r.devices) {
    if (!item || typeof item !== 'object') continue;
    const d = item as Record<string, unknown>;
    if (typeof d.id !== 'string' || typeof d.name !== 'string' || typeof d.address !== 'string') continue;
    devices.push({ id: d.id, name: d.name,
      kind: KINDS.includes(d.kind as DeviceKind) ? (d.kind as DeviceKind) : 'other',
      room: typeof d.room === 'string' ? d.room : '',
      address: d.address,
      controlUrl: typeof d.controlUrl === 'string' && d.controlUrl ? d.controlUrl : undefined,
      on: typeof d.on === 'boolean' ? d.on : undefined });
  }
  const p = (r.personality && typeof r.personality === 'object')
    ? r.personality as Record<string, unknown> : {};
  return { devices,
    personality: {
      addressForm: typeof p.addressForm === 'string' ? p.addressForm.slice(0, 40) : '',
      verbosity: ['brief', 'normal', 'detailed'].includes(p.verbosity as string)
        ? (p.verbosity as Personality['verbosity']) : 'brief',
      tone: ['warm', 'plain', 'playful'].includes(p.tone as string)
        ? (p.tone as Personality['tone']) : 'plain',
    },
    lastSeenAt: typeof r.lastSeenAt === 'number' ? r.lastSeenAt : undefined };
}

export function loadHomeState(store: HomeStore): HomeState {
  try { return normalizeHomeState(JSON.parse(store.getItem(KEY) ?? 'null')); }
  catch { return normalizeHomeState(null); }
}
export function saveHomeState(store: HomeStore, state: HomeState): void {
  store.setItem(KEY, JSON.stringify(state));
}

export function renderHomeText(state: HomeState): string {
  const lines = ['Home and continuity — on this device only'];
  if (!state.devices.length) lines.push('- No home devices registered yet.');
  for (const d of state.devices)
    lines.push(`- ${d.name} (${d.kind}${d.room ? `, ${d.room}` : ''}) at ${d.address}` +
      `${d.controlUrl ? ' with local control URL' : ' — manual steps only'}`);
  lines.push(`- Personality: address "${state.personality.addressForm || '(none)'}", ` +
    `${state.personality.verbosity}, ${state.personality.tone}.`);
  lines.push('Home control stays on the local network; voice never unlocks.');
  return lines.join('\n');
}
