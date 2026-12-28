/**
 * Device mesh presence & transport health (original code).
 *
 * Pattern learned from studying mesh-network device lists in general:
 * a registry of known nodes, last-heard presence, a small telemetry
 * snapshot per heartbeat (battery, signal, hops), watcher thresholds
 * (stale, low battery, weak signal), and a health receipt. No code,
 * protocol, or wire format is copied from any mesh project.
 *
 * Honesty boundary: AnF probes nothing here. A heartbeat is recorded
 * only when the user (or a future real transport adapter) reports one,
 * with the time it was heard. Unknown telemetry stays unknown — it is
 * never filled in with a plausible number.
 */

export const MESH_LIMITS =
  'Local only. AnF does not probe any radio, network, or device from this panel: ' +
  'presence comes only from heartbeats you record (or a real transport reports later). ' +
  'Missing battery/signal stays "unknown", never guessed. Queued messages stay on this device until you export a bundle and carry it yourself — AnF sends nothing over any radio or network from this panel, and a queued message is not a delivered one until its ack is recorded.';

export const MAX_NODES = 32;
export type NodeKind = 'phone' | 'laptop' | 'tablet' | 'partner' | 'relay' | 'other';
export type Transport = 'loopback' | 'lan' | 'relay' | 'tunnel' | 'bluetooth' | 'manual';
export type Presence = 'fresh' | 'recent' | 'stale' | 'lost' | 'never';

export interface Telemetry {
  batteryPct?: number; // 0-100
  signalDbm?: number; // -140..0
  hops?: number; // 0..16, transport hops the heartbeat travelled
  uptimeMin?: number;
}

export interface MeshNode {
  id: string;
  name: string;
  kind: NodeKind;
  transport: Transport;
  addedAt: number;
  lastHeardAt: number | null;
  heartbeats: number;
  telemetry: Telemetry;
}

export type MessageStatus = 'queued' | 'sent' | 'acked' | 'expired' | 'dropped';
export interface MeshMessage {
  id: string; to: string; body: string; createdAt: number; expiresAt: number;
  hopLimit: number; hops: number; status: MessageStatus; attempts: number; ackedAt?: number;
}
export interface MeshState { nodes: MeshNode[]; seq: number; messages: MeshMessage[] }
export const initialMesh = (): MeshState => ({ nodes: [], seq: 0, messages: [] });
export const MAX_MESSAGES = 200;
export const MAX_BODY = 1000;

const KINDS: NodeKind[] = ['phone', 'laptop', 'tablet', 'partner', 'relay', 'other'];
const TRANSPORTS: Transport[] = ['loopback', 'lan', 'relay', 'tunnel', 'bluetooth', 'manual'];
const SECRETISH = /(sk-[a-z0-9]|ghp_|github_pat_|xox[baprs]-|bearer\s|api[_-]?key|password|secret|token\s*[:=])/i;

export type Result = { ok: boolean; reason: string; state: MeshState };

export function addNode(
  state: MeshState,
  input: { name: string; kind: string; transport: string },
  now: number,
): Result {
  const name = input.name.trim().slice(0, 48);
  if (!name) return { ok: false, reason: 'Give the device a name first.', state };
  if (SECRETISH.test(name)) return { ok: false, reason: 'That name looks like a credential — use a plain device name.', state };
  if (!KINDS.includes(input.kind as NodeKind)) return { ok: false, reason: `Kind must be one of: ${KINDS.join(', ')}.`, state };
  if (!TRANSPORTS.includes(input.transport as Transport)) return { ok: false, reason: `Transport must be one of: ${TRANSPORTS.join(', ')}.`, state };
  if (state.nodes.length >= MAX_NODES) return { ok: false, reason: `Device list is capped at ${MAX_NODES}; remove one first.`, state };
  if (state.nodes.some((n) => n.name.toLowerCase() === name.toLowerCase())) {
    return { ok: false, reason: `"${name}" is already on the list.`, state };
  }
  const seq = state.seq + 1;
  const node: MeshNode = {
    id: `node-${seq}`, name, kind: input.kind as NodeKind,
    transport: input.transport as Transport, addedAt: now,
    lastHeardAt: null, heartbeats: 0, telemetry: {},
  };
  return { ok: true, reason: `${name} added — never heard yet; record a heartbeat when it checks in.`, state: { ...state, nodes: [...state.nodes, node], seq } };
}

export function removeNode(state: MeshState, id: string): Result {
  const node = state.nodes.find((n) => n.id === id);
  if (!node) return { ok: false, reason: 'That device is not on the list.', state };
  return { ok: true, reason: `${node.name} removed.`, state: { ...state, nodes: state.nodes.filter((n) => n.id !== id) } };
}

function validTelemetry(t: Telemetry): string | null {
  if (t.batteryPct !== undefined && (!Number.isFinite(t.batteryPct) || t.batteryPct < 0 || t.batteryPct > 100)) return 'Battery must be 0–100%.';
  if (t.signalDbm !== undefined && (!Number.isFinite(t.signalDbm) || t.signalDbm < -140 || t.signalDbm > 0)) return 'Signal must be -140 to 0 dBm.';
  if (t.hops !== undefined && (!Number.isInteger(t.hops) || t.hops < 0 || t.hops > 16)) return 'Hops must be a whole number 0–16.';
  if (t.uptimeMin !== undefined && (!Number.isFinite(t.uptimeMin) || t.uptimeMin < 0)) return 'Uptime cannot be negative.';
  return null;
}

/** Record one heartbeat. A heartbeat older than the last one heard is a
 *  replay/stale report and is refused, never rewinding presence. */
export function recordHeartbeat(state: MeshState, id: string, at: number, telemetry: Telemetry = {}): Result {
  const node = state.nodes.find((n) => n.id === id);
  if (!node) return { ok: false, reason: 'Pick a device on the list first.', state };
  if (!Number.isFinite(at)) return { ok: false, reason: 'Heartbeat needs a real time.', state };
  const bad = validTelemetry(telemetry);
  if (bad) return { ok: false, reason: bad, state };
  if (node.lastHeardAt !== null && at < node.lastHeardAt) {
    return { ok: false, reason: `Refused: that heartbeat is older than the last one heard from ${node.name} — presence never rewinds.`, state };
  }
  const clean: Telemetry = {};
  for (const k of ['batteryPct', 'signalDbm', 'hops', 'uptimeMin'] as const) {
    if (telemetry[k] !== undefined) clean[k] = telemetry[k];
  }
  const updated: MeshNode = { ...node, lastHeardAt: at, heartbeats: node.heartbeats + 1, telemetry: clean };
  return {
    ok: true,
    reason: `Heartbeat recorded for ${node.name} (${updated.heartbeats} total).`,
    state: { ...state, nodes: state.nodes.map((n) => (n.id === id ? updated : n)) },
  };
}

export function presenceOf(node: MeshNode, now: number): Presence {
  if (node.lastHeardAt === null) return 'never';
  const ageMin = (now - node.lastHeardAt) / 60000;
  if (ageMin <= 5) return 'fresh';
  if (ageMin <= 30) return 'recent';
  if (ageMin <= 24 * 60) return 'stale';
  return 'lost';
}

export interface WatcherThresholds { staleAfterMin: number; lowBatteryPct: number; weakSignalDbm: number; maxHops: number }
export const DEFAULT_THRESHOLDS: WatcherThresholds = { staleAfterMin: 60, lowBatteryPct: 20, weakSignalDbm: -85, maxHops: 3 };

export interface MeshAlert { node: string; severity: 'high' | 'medium' | 'low'; message: string }

/** Watcher pass: deterministic, ranked, only over recorded data. */
export function watcherAlerts(state: MeshState, now: number, t: WatcherThresholds = DEFAULT_THRESHOLDS): MeshAlert[] {
  const alerts: MeshAlert[] = [];
  for (const n of state.nodes) {
    const p = presenceOf(n, now);
    if (p === 'never') alerts.push({ node: n.name, severity: 'medium', message: `${n.name}: never heard since it was added.` });
    else if (p === 'lost') alerts.push({ node: n.name, severity: 'high', message: `${n.name}: not heard for over a day (lost).` });
    else if (n.lastHeardAt !== null && (now - n.lastHeardAt) / 60000 > t.staleAfterMin) {
      alerts.push({ node: n.name, severity: 'medium', message: `${n.name}: stale — last heard ${Math.round((now - n.lastHeardAt) / 60000)} min ago (watcher limit ${t.staleAfterMin} min).` });
    }
    const tel = n.telemetry;
    if (tel.batteryPct !== undefined && tel.batteryPct <= t.lowBatteryPct) {
      alerts.push({ node: n.name, severity: tel.batteryPct <= 10 ? 'high' : 'medium', message: `${n.name}: battery ${tel.batteryPct}% (watcher limit ${t.lowBatteryPct}%).` });
    }
    if (tel.signalDbm !== undefined && tel.signalDbm <= t.weakSignalDbm) {
      alerts.push({ node: n.name, severity: 'low', message: `${n.name}: weak signal ${tel.signalDbm} dBm (watcher limit ${t.weakSignalDbm} dBm).` });
    }
    if (tel.hops !== undefined && tel.hops > t.maxHops) {
      alerts.push({ node: n.name, severity: 'low', message: `${n.name}: heartbeat travelled ${tel.hops} hops (watcher limit ${t.maxHops}) — a shorter path would be sturdier.` });
    }
  }
  const rank = { high: 0, medium: 1, low: 2 } as const;
  return alerts.sort((a, b) => rank[a.severity] - rank[b.severity] || a.node.localeCompare(b.node));
}

export interface TransportHealth { transport: Transport; nodes: number; freshOrRecent: number; verdict: 'healthy' | 'degraded' | 'down' | 'unknown' }

export function transportHealth(state: MeshState, now: number): TransportHealth[] {
  return TRANSPORTS.flatMap((transport) => {
    const nodes = state.nodes.filter((n) => n.transport === transport);
    if (!nodes.length) return [];
    const freshOrRecent = nodes.filter((n) => ['fresh', 'recent'].includes(presenceOf(n, now))).length;
    const heard = nodes.filter((n) => n.lastHeardAt !== null).length;
    const verdict: TransportHealth['verdict'] =
      heard === 0 ? 'unknown' : freshOrRecent === nodes.length ? 'healthy' : freshOrRecent > 0 ? 'degraded' : 'down';
    return [{ transport, nodes: nodes.length, freshOrRecent, verdict }];
  });
}

const fmtAge = (node: MeshNode, now: number): string => {
  if (node.lastHeardAt === null) return 'never heard';
  const min = Math.max(0, Math.round((now - node.lastHeardAt) / 60000));
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  if (min < 24 * 60) return `${Math.round(min / 60)} h ago`;
  return `${Math.round(min / (24 * 60))} d ago`;
};

const fmtTelemetry = (t: Telemetry): string => {
  const parts: string[] = [];
  parts.push(t.batteryPct !== undefined ? `battery ${t.batteryPct}%` : 'battery unknown');
  parts.push(t.signalDbm !== undefined ? `signal ${t.signalDbm} dBm` : 'signal unknown');
  if (t.hops !== undefined) parts.push(`${t.hops} hop${t.hops === 1 ? '' : 's'}`);
  if (t.uptimeMin !== undefined) parts.push(`up ${Math.round(t.uptimeMin)} min`);
  return parts.join(' · ');
};

/** Transport-health receipt: presence, telemetry, watcher alerts, and
 *  per-transport verdicts, with the no-probing honesty line first. */
export function meshReceipt(state: MeshState, now: number, t: WatcherThresholds = DEFAULT_THRESHOLDS): string {
  const lines = [
    '## Device mesh — presence & transport health receipt',
    `Checked: ${new Date(now).toISOString()}`,
    'Presence comes only from recorded heartbeats; AnF probed no radio, network, or device for this receipt. Unknown stays unknown.',
    '',
  ];
  if (!state.nodes.length) {
    lines.push('No devices on the list yet. Add one, then record a heartbeat when it checks in.');
    lines.push('', ...queueLines(state, now));
    return lines.join('\n');
  }
  const counts = { fresh: 0, recent: 0, stale: 0, lost: 0, never: 0 } as Record<Presence, number>;
  for (const n of state.nodes) counts[presenceOf(n, now)]++;
  lines.push(`Devices: ${state.nodes.length} · fresh ${counts.fresh} · recent ${counts.recent} · stale ${counts.stale} · lost ${counts.lost} · never heard ${counts.never}`, '');
  for (const n of [...state.nodes].sort((a, b) => a.name.localeCompare(b.name))) {
    lines.push(`- ${n.name} (${n.kind} via ${n.transport}): ${presenceOf(n, now)}, last heard ${fmtAge(n, now)}, ${n.heartbeats} heartbeat${n.heartbeats === 1 ? '' : 's'} — ${fmtTelemetry(n.telemetry)}`);
  }
  lines.push('', 'Transport health:');
  for (const h of transportHealth(state, now)) {
    lines.push(`- ${h.transport}: ${h.verdict} (${h.freshOrRecent}/${h.nodes} fresh or recent)`);
  }
  lines.push('', ...queueLines(state, now));
  const alerts = watcherAlerts(state, now, t);
  lines.push('', alerts.length ? `Watcher alerts (${alerts.length}):` : 'Watcher alerts: none — every recorded value is inside its limit.');
  for (const a of alerts) lines.push(`- [${a.severity}] ${a.message}`);
  return lines.join('\n');
}

/** Store-and-forward queue (original pattern): messages wait locally,
 *  travel only inside a bundle the user exports and carries, dedupe by
 *  id on import, expire by TTL, drop past hop limit, ack by receipt.
 *  Privacy: body + recipient name only — no location, no identifiers
 *  beyond the local node list, credential-shaped bodies refused. */
const fnv = (text: string): string => {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
};

export function enqueueMessage(
  state: MeshState,
  input: { to: string; body: string; hopLimit?: number; ttlMin?: number },
  now: number,
): Result {
  const body = input.body.trim();
  if (!body) return { ok: false, reason: 'Write the message first.', state };
  if (body.length > MAX_BODY) return { ok: false, reason: `Message is capped at ${MAX_BODY} characters for mesh carrying.`, state };
  if (SECRETISH.test(body)) return { ok: false, reason: 'That message looks like it carries a credential — refused; bundles are carried in the open.', state };
  if (input.to !== 'broadcast' && !state.nodes.some((n) => n.id === input.to)) {
    return { ok: false, reason: 'Pick a device on the list (or broadcast) first.', state };
  }
  const hopLimit = input.hopLimit ?? 3;
  if (!Number.isInteger(hopLimit) || hopLimit < 0 || hopLimit > 16) return { ok: false, reason: 'Hop limit must be a whole number 0–16.', state };
  const ttlMin = input.ttlMin ?? 24 * 60;
  if (!Number.isFinite(ttlMin) || ttlMin <= 0 || ttlMin > 30 * 24 * 60) return { ok: false, reason: 'Expiry must be within 30 days.', state };
  const live = expireMessages(state, now).messages.filter((m) => m.status === 'queued' || m.status === 'sent');
  if (live.length >= MAX_MESSAGES) return { ok: false, reason: `Queue is capped at ${MAX_MESSAGES} live messages; ack or let some expire first.`, state };
  const seq = state.seq + 1;
  const msg: MeshMessage = {
    id: `msg-${seq}-${fnv(input.to + '|' + body + '|' + now)}`,
    to: input.to, body, createdAt: now, expiresAt: now + ttlMin * 60000,
    hopLimit, hops: 0, status: 'queued', attempts: 0,
  };
  if (state.messages.some((m) => m.id === msg.id)) {
    return { ok: false, reason: 'Duplicate refused: that exact message is already in the queue.', state };
  }
  return {
    ok: true,
    reason: `Queued for ${input.to === 'broadcast' ? 'broadcast' : state.nodes.find((n) => n.id === input.to)?.name} — stored on this device, not sent. Export a bundle to carry it.`,
    state: { ...state, seq, messages: [...state.messages, msg] },
  };
}

export function expireMessages(state: MeshState, now: number): MeshState {
  let changed = false;
  const messages = state.messages.map((m) => {
    if ((m.status === 'queued' || m.status === 'sent') && now > m.expiresAt) { changed = true; return { ...m, status: 'expired' as MessageStatus }; }
    return m;
  });
  return changed ? { ...state, messages } : state;
}

/** Mark queued messages as handed to a carrier (bundle exported /
 *  relay taken). Sent is not delivered — only an ack proves that. */
export function markSent(state: MeshState, now: number): Result {
  const s = expireMessages(state, now);
  const queued = s.messages.filter((m) => m.status === 'queued');
  if (!queued.length) return { ok: false, reason: 'Nothing queued to hand over.', state: s };
  return {
    ok: true,
    reason: `${queued.length} message${queued.length === 1 ? '' : 's'} marked handed over — awaiting ack, not delivered yet.`,
    state: { ...s, messages: s.messages.map((m) => m.status === 'queued' ? { ...m, status: 'sent' as MessageStatus, attempts: m.attempts + 1 } : m) },
  };
}

export function ackMessage(state: MeshState, id: string, now: number): Result {
  const msg = state.messages.find((m) => m.id === id);
  if (!msg) return { ok: false, reason: 'That message is not in the queue.', state };
  if (msg.status === 'acked') return { ok: false, reason: 'Already acked — duplicate ack ignored.', state };
  if (msg.status === 'expired' || msg.status === 'dropped') return { ok: false, reason: `Cannot ack a ${msg.status} message.`, state };
  return {
    ok: true,
    reason: `Ack recorded for ${id} — delivery proven by receipt, ${msg.attempts} hand-over attempt${msg.attempts === 1 ? '' : 's'}.`,
    state: { ...state, messages: state.messages.map((m) => m.id === id ? { ...m, status: 'acked' as MessageStatus, ackedAt: now } : m) },
  };
}

export interface MeshBundle { kind: 'anf-mesh-bundle'; version: 1; exportedAt: number; messages: MeshMessage[] }

export function exportBundle(state: MeshState, now: number): string {
  const s = expireMessages(state, now);
  const bundle: MeshBundle = {
    kind: 'anf-mesh-bundle', version: 1, exportedAt: now,
    messages: s.messages.filter((m) => m.status === 'queued' || m.status === 'sent'),
  };
  return JSON.stringify(bundle, null, 2);
}

export interface ImportReport { added: number; duplicates: number; expired: number; overHop: number; invalid: number }
export function importBundle(state: MeshState, text: string, now: number): Result & { report: ImportReport } {
  const report: ImportReport = { added: 0, duplicates: 0, expired: 0, overHop: 0, invalid: 0 };
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { return { ok: false, reason: 'That bundle is not valid JSON — nothing imported.', state, report }; }
  const bundle = parsed as Partial<MeshBundle>;
  if (bundle.kind !== 'anf-mesh-bundle' || bundle.version !== 1 || !Array.isArray(bundle.messages)) {
    return { ok: false, reason: 'Not an AnF mesh bundle (kind/version/messages) — nothing imported.', state, report };
  }
  const seen = new Set(state.messages.map((m) => m.id));
  const incoming: MeshMessage[] = [];
  for (const raw of bundle.messages.slice(0, MAX_MESSAGES)) {
    const m = raw as Partial<MeshMessage>;
    const valid = typeof m.id === 'string' && m.id.length <= 64
      && typeof m.to === 'string' && typeof m.body === 'string' && m.body.length > 0 && m.body.length <= MAX_BODY
      && Number.isFinite(m.createdAt) && Number.isFinite(m.expiresAt)
      && Number.isInteger(m.hopLimit) && (m.hopLimit as number) >= 0 && (m.hopLimit as number) <= 16
      && Number.isInteger(m.hops) && (m.hops as number) >= 0
      && !SECRETISH.test(m.body);
    if (!valid) { report.invalid++; continue; }
    if (seen.has(m.id as string)) { report.duplicates++; continue; }
    if (now > (m.expiresAt as number)) { report.expired++; continue; }
    const hops = (m.hops as number) + 1;
    if (hops > (m.hopLimit as number)) { report.overHop++; continue; }
    seen.add(m.id as string);
    incoming.push({
      id: m.id as string, to: m.to as string, body: m.body as string,
      createdAt: m.createdAt as number, expiresAt: m.expiresAt as number,
      hopLimit: m.hopLimit as number, hops, status: 'queued', attempts: 0,
    });
    report.added++;
  }
  return {
    ok: true,
    reason: `Bundle imported: ${report.added} added, ${report.duplicates} duplicate${report.duplicates === 1 ? '' : 's'} skipped, ${report.expired} expired, ${report.overHop} past hop limit, ${report.invalid} invalid.`,
    state: { ...state, messages: [...state.messages, ...incoming] },
    report,
  };
}

/** Validate persisted state from local storage; anything malformed
 *  falls back to empty rather than crashing the dashboard. */
export function parseMeshState(text: string | null): MeshState {
  if (!text) return initialMesh();
  try {
    const raw = JSON.parse(text) as Partial<MeshState>;
    if (!Array.isArray(raw.nodes) || !Number.isFinite(raw.seq)) return initialMesh();
    const nodes = raw.nodes.filter((n) => n && typeof n.id === 'string' && typeof n.name === 'string'
      && KINDS.includes(n.kind) && TRANSPORTS.includes(n.transport)).slice(0, MAX_NODES);
    const messages = Array.isArray(raw.messages)
      ? raw.messages.filter((m) => m && typeof m.id === 'string' && typeof m.body === 'string'
        && ['queued', 'sent', 'acked', 'expired', 'dropped'].includes(m.status)).slice(0, MAX_MESSAGES * 2)
      : [];
    return { nodes, seq: raw.seq as number, messages };
  } catch { return initialMesh(); }
}

export function queueLines(state: MeshState, now: number): string[] {
  const s = expireMessages(state, now);
  const count = (st: MessageStatus) => s.messages.filter((m) => m.status === st).length;
  const lines = [`Store-and-forward queue: ${count('queued')} queued · ${count('sent')} handed over awaiting ack · ${count('acked')} acked · ${count('expired')} expired · ${count('dropped')} dropped.`];
  for (const m of s.messages.filter((x) => x.status === 'queued' || x.status === 'sent')) {
    const to = m.to === 'broadcast' ? 'broadcast' : s.nodes.find((n) => n.id === m.to)?.name ?? m.to;
    lines.push(`- [${m.status}] ${m.id} → ${to}: "${m.body.slice(0, 80)}" (hops ${m.hops}/${m.hopLimit}, expires ${new Date(m.expiresAt).toISOString()})`);
  }
  return lines;
}
