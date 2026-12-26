/**
 * Self-host starter (pure core). Three well-known open-source services
 * a person can run on hardware they own instead of renting the same
 * job from a cloud subscription: photo backup, network-wide DNS
 * filtering, and file sync/share. AnF installs nothing, connects to
 * nothing, and stores no server address or credential — it is a
 * planning checklist with the honest costs named, ticked by the user
 * after each step is done outside AnF. Ticks stay in this install.
 *
 * Honesty rules baked into the copy:
 * - "Free" means no subscription for the software; hardware, drives,
 *   electricity, and the user's time are real costs.
 * - A home server is not a backup. Irreplaceable data still needs a
 *   separate copy (the 3-2-1 idea), wherever it lives.
 * - DNS filtering blocks names on its lists only; it cannot remove
 *   ads served from the same domain as the content.
 * - Anything reachable from the internet needs updates, strong
 *   sign-in, and HTTPS; a LAN-only start avoids that whole class.
 */
export type HostStatus = 'pending' | 'done' | 'skipped';

export interface HostService {
  id: string;
  name: string;
  replaces: string;
  does: string;
  beforeYouStart: string;
  limit: string;
}

export const SELF_HOST_LIMITS =
  'Planning checklist only — AnF installs nothing, connects to no ' +
  'server, and stores no address or password. The software below is ' +
  'free to run; the hardware, drives, power, backups, and your time ' +
  'are not. Ticks are stored only in this install.';

export const HOST_SERVICES: readonly HostService[] = [
  {
    id: 'photos',
    name: 'Immich — photos on your own server',
    replaces: 'Replaces: a paid photo-cloud plan (for example Google Photos / iCloud storage tiers).',
    does: 'Run Immich (immich-app/immich) on a computer you own; its phone app backs up chosen albums to that server, with timeline, albums, search, and sharing links from your own hardware.',
    beforeYouStart: 'Before you start: it is the heaviest of the three (the project asks for several GB of RAM and a real database), and phone backup only happens while the server is reachable. Keep the cloud copy until a restore from your server has actually worked.',
    limit: 'Limit: your server is not a backup. If that one drive dies, the photos die with it unless a separate copy exists elsewhere (3-2-1: three copies, two kinds of media, one off-site).',
  },
  {
    id: 'dns',
    name: 'Pi-hole — ads and trackers filtered for the whole network',
    replaces: 'Replaces: per-device ad blockers, and covers devices that cannot run one (smart TVs, consoles).',
    does: 'Run Pi-hole (pi-hole/pi-hole) on any small always-on Linux box; point the router DHCP DNS setting at it and every device on the network gets DNS-level filtering with no app installed.',
    beforeYouStart: 'Before you start: it needs a fixed address on your network (static IP or DHCP reservation) and must be the only DNS server handed out, or devices will quietly bypass it. If it goes down, name lookups for the whole house go with it — know how to undo the router change.',
    limit: 'Limit: it only blocks domain names on its lists. Ads served from the same domain as the video or page, and apps using their own encrypted DNS or a VPN, pass straight through.',
  },
  {
    id: 'files',
    name: 'Nextcloud — files, calendar, contacts, notes on your server',
    replaces: 'Replaces: a paid drive plan (for example Google Drive / iCloud Drive) plus separate calendar and contacts hosting.',
    does: 'Run Nextcloud (nextcloud/server) on your own machine; desktop and phone clients sync chosen folders, share links come from your server, and calendar/contacts/notes apps keep that data at home too.',
    beforeYouStart: 'Before you start: decide LAN-only or reachable from outside. Outside access means a domain name, HTTPS certificates, updates, and strong sign-in are now your job, every month. LAN-only plus a VPN you control avoids most of that.',
    limit: 'Limit: sync is not backup — a deletion or ransomware on one device syncs everywhere. Version history helps; a separate backup copy is still required.',
  },
];

export type HostState = Record<string, HostStatus>;

export function initialHostState(): HostState {
  return Object.fromEntries(HOST_SERVICES.map((s) => [s.id, 'pending' as HostStatus]));
}

/** Unknown ids and unknown statuses are dropped, never trusted. */
export function sanitizeHostState(raw: unknown): HostState {
  const state = initialHostState();
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const service of HOST_SERVICES) {
      const value = (raw as Record<string, unknown>)[service.id];
      if (value === 'done' || value === 'skipped' || value === 'pending') {
        state[service.id] = value;
      }
    }
  }
  return state;
}

export function setHostStatus(
  state: HostState,
  id: string,
  status: HostStatus,
): { ok: boolean; state: HostState; reason: string } {
  const service = HOST_SERVICES.find((s) => s.id === id);
  if (!service) return { ok: false, state, reason: `Unknown service: ${id}` };
  if (status !== 'done' && status !== 'skipped' && status !== 'pending') {
    return { ok: false, state, reason: `Unknown status: ${String(status)}` };
  }
  return {
    ok: true,
    state: { ...sanitizeHostState(state), [id]: status },
    reason: `${service.name}: ${status}.`,
  };
}

export function hostProgress(state: HostState): {
  done: number;
  skipped: number;
  pending: number;
  total: number;
  next: HostService | null;
} {
  const clean = sanitizeHostState(state);
  const done = HOST_SERVICES.filter((s) => clean[s.id] === 'done').length;
  const skipped = HOST_SERVICES.filter((s) => clean[s.id] === 'skipped').length;
  const next = HOST_SERVICES.find((s) => clean[s.id] === 'pending') ?? null;
  return { done, skipped, pending: HOST_SERVICES.length - done - skipped, total: HOST_SERVICES.length, next };
}

export function hostReceipt(state: HostState, date: string): string {
  const clean = sanitizeHostState(state);
  const p = hostProgress(clean);
  const lines = [
    `## Self-host starter — ${date}`,
    '',
    SELF_HOST_LIMITS,
    '',
    `Done: ${p.done}/${p.total} · skipped: ${p.skipped} · pending: ${p.pending}`,
    '',
  ];
  for (const service of HOST_SERVICES) {
    const mark = clean[service.id] === 'done' ? '[x]' : clean[service.id] === 'skipped' ? '[-]' : '[ ]';
    lines.push(`- ${mark} ${service.name} (${clean[service.id]})`);
    lines.push(`  ${service.replaces}`);
    lines.push(`  ${service.limit}`);
  }
  lines.push('');
  lines.push(
    p.next
      ? `Next pending service: ${p.next.name}.`
      : 'No pending services. Re-check updates and backups monthly — a home server is a pet, not a subscription.',
  );
  lines.push('Nothing was installed or connected by AnF; each tick records a step the user did themselves.');
  return lines.join('\n');
}
