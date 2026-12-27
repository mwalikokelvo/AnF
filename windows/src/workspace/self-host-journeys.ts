/**
 * Self-host journeys (pure core). Three jobs people rent from cloud
 * subscriptions, done on hardware they own — as working local
 * journeys in AnF plus honest install guidance for the real services:
 *
 * 1. Photo library (Immich pattern): catalog manifest with dedupe,
 *    albums, timeline, search, storage sizing, 3-2-1 backup check,
 *    restore drill. AnF keeps metadata only in this install.
 * 2. DNS filtering (Pi-hole pattern): block/allow lists with a real
 *    match engine (allow wins, subdomain rules), query tester,
 *    stats, exportable list. AnF filters nothing on the network.
 * 3. File sync (Nextcloud pattern): two-manifest diff with
 *    added/changed/deleted/conflict, conflict choices, share-link
 *    draft (local only, never published), sync-is-not-backup fence.
 *
 * Plus the starter checklist and install planner: hardware tiers,
 * power-cost math, per-service install steps and undo paths.
 *
 * Honesty: software free; hardware, drives, power, backups and time
 * are not. AnF installs nothing, connects to no server, stores no
 * address or password. Installs on the user's machines happen only
 * by the user's own hand. Original code; no code or look copied.
 */
export type HostStatus = 'pending' | 'done' | 'skipped';

export interface HostService {
  id: string;
  name: string;
  replaces: string;
  does: string;
  beforeYouStart: string;
  limit: string;
  installSteps: string[];
  undo: string;
  minRamGb: number;
  idleWatts: number;
}

export const SELF_HOST_LIMITS =
  'Working local journeys plus install guidance — AnF installs ' +
  'nothing, connects to no server, and stores no address or ' +
  'password. The software below is free to run; the hardware, ' +
  'drives, power, backups, and your time are not. Everything you ' +
  'enter stays in this install.';

export const HOST_SERVICES: readonly HostService[] = [
  {
    id: 'photos',
    name: 'Immich — photos on your own server',
    replaces: 'Replaces: a paid photo-cloud plan (for example Google Photos / iCloud storage tiers).',
    does: 'Run Immich (immich-app/immich) on a computer you own; its phone app backs up chosen albums to that server, with timeline, albums, search, and sharing links from your own hardware.',
    beforeYouStart: 'Before you start: it is the heaviest of the three (the project asks for several GB of RAM and a real database), and phone backup only happens while the server is reachable. Keep the cloud copy until a restore from your server has actually worked.',
    limit: 'Limit: your server is not a backup. If that one drive dies, the photos die with it unless a separate copy exists elsewhere (3-2-1: three copies, two kinds of media, one off-site).',
    installSteps: [
      'Pick an always-on machine with several GB of RAM and a drive sized by the photo journey below (library + growth + headroom).',
      'Install Docker on that machine, then follow the Immich project install guide (immich-app/immich) — compose file, upload folder on the big drive, database volume backed up separately.',
      'Create the admin account on your LAN only; point the phone app at the LAN address and enable backup for chosen albums.',
      'Wait for the first full backup, then run a restore drill: download a month of photos to a different device and open them.',
      'Only after the drill passes, decide about the paid cloud tier — and keep a second copy (3-2-1) regardless.',
    ],
    undo: 'Undo: turn off phone backup in the Immich app and stop the containers; your originals on the phone and the uploaded copies on the drive remain ordinary files you can copy off.',
    minRamGb: 4,
    idleWatts: 15,
  },
  {
    id: 'dns',
    name: 'Pi-hole — ads and trackers filtered for the whole network',
    replaces: 'Replaces: per-device ad blockers, and covers devices that cannot run one (smart TVs, consoles).',
    does: 'Run Pi-hole (pi-hole/pi-hole) on any small always-on Linux box; point the router DHCP DNS setting at it and every device on the network gets DNS-level filtering with no app installed.',
    beforeYouStart: 'Before you start: it needs a fixed address on your network (static IP or DHCP reservation) and must be the only DNS server handed out, or devices will quietly bypass it. If it goes down, name lookups for the whole house go with it — know how to undo the router change.',
    limit: 'Limit: it only blocks domain names on its lists. Ads served from the same domain as the video or page, and apps using their own encrypted DNS or a VPN, pass straight through.',
    installSteps: [
      'Pick any small always-on Linux box (a single-board computer is plenty) and give it a fixed address: static IP or a DHCP reservation in the router.',
      'Install Pi-hole (pi-hole/pi-hole) with its installer; set a strong admin password and keep the admin page LAN-only.',
      'In the router, set the DHCP DNS server to the Pi-hole address — the only DNS server handed out, no secondary.',
      'Renew a lease on one device first (reconnect Wi-Fi), confirm filtering in the Pi-hole query log, then let the rest follow.',
      'Add allowlist entries for anything the lists break; export your lists from the DNS journey below as a starting point.',
    ],
    undo: 'Undo: set the router DHCP DNS back to automatic (or your provider resolver) and reconnect devices; nothing on the devices themselves was changed.',
    minRamGb: 1,
    idleWatts: 5,
  },
  {
    id: 'files',
    name: 'Nextcloud — files, calendar, contacts, notes on your server',
    replaces: 'Replaces: a paid drive plan (for example Google Drive / iCloud Drive) plus separate calendar and contacts hosting.',
    does: 'Run Nextcloud (nextcloud/server) on your own machine; desktop and phone clients sync chosen folders, share links come from your server, and calendar/contacts/notes apps keep that data at home too.',
    beforeYouStart: 'Before you start: decide LAN-only or reachable from outside. Outside access means a domain name, HTTPS certificates, updates, and strong sign-in are now your job, every month. LAN-only plus a VPN you control avoids most of that.',
    limit: 'Limit: sync is not backup — a deletion or ransomware on one device syncs everywhere. Version history helps; a separate backup copy is still required.',
    installSteps: [
      'Decide LAN-only or internet-reachable first; LAN-only plus your own VPN avoids domain/HTTPS upkeep.',
      'Install Nextcloud (nextcloud/server) on the always-on machine, data folder on the big drive, database backed up separately.',
      'Create accounts with strong passwords (and two-factor if reachable from outside); enable Calendar, Contacts and Notes if wanted.',
      'Install desktop/phone clients, sync one small folder first, and rehearse the conflict flow in the file journey below before syncing everything.',
      'Turn on version history and a separate backup of the data folder — sync alone will faithfully sync a deletion.',
    ],
    undo: 'Undo: pause the sync clients and stop the server; synced folders remain ordinary local files on each device.',
    minRamGb: 2,
    idleWatts: 12,
  },
];

export type HostState = Record<string, HostStatus>;

export function initialHostState(): HostState {
  return Object.fromEntries(HOST_SERVICES.map((s) => [s.id, 'pending' as HostStatus]));
}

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
  state: HostState, id: string, status: HostStatus,
): { ok: boolean; state: HostState; reason: string } {
  const service = HOST_SERVICES.find((s) => s.id === id);
  if (!service) return { ok: false, state, reason: `Unknown service: ${id}` };
  if (status !== 'done' && status !== 'skipped' && status !== 'pending') {
    return { ok: false, state, reason: `Unknown status: ${String(status)}` };
  }
  return { ok: true, state: { ...sanitizeHostState(state), [id]: status },
    reason: `${service.name}: ${status}.` };
}

export function hostProgress(state: HostState) {
  const clean = sanitizeHostState(state);
  const done = HOST_SERVICES.filter((s) => clean[s.id] === 'done').length;
  const skipped = HOST_SERVICES.filter((s) => clean[s.id] === 'skipped').length;
  const next = HOST_SERVICES.find((s) => clean[s.id] === 'pending') ?? null;
  return { done, skipped, pending: HOST_SERVICES.length - done - skipped,
    total: HOST_SERVICES.length, next };
}

/* ---------------- install planner: honest costs ---------------- */

export interface PowerCost { kwhPerMonth: number; costPerMonth: number; costPerYear: number }

/** Always-on power math. Rate is the user's own $/kWh; no invented tariff. */
export function powerCost(watts: number, ratePerKwh: number): PowerCost {
  if (!(watts >= 0) || !(ratePerKwh >= 0)) throw new Error('watts and rate must be non-negative');
  const kwhPerMonth = (watts * 24 * 30.44) / 1000;
  return { kwhPerMonth, costPerMonth: kwhPerMonth * ratePerKwh,
    costPerYear: kwhPerMonth * ratePerKwh * 12 };
}

export const HARDWARE_TIERS = [
  { id: 'drawer-laptop', name: 'Old laptop already owned', ramGb: 8, idleWatts: 12,
    note: 'Cheapest start: battery rides out short outages. Watch heat, drive health, and lid-close sleep settings.' },
  { id: 'mini-pc', name: 'Small mini-PC', ramGb: 16, idleWatts: 10,
    note: 'Quiet, low idle draw, room for all three services. Budget for the drive separately.' },
  { id: 'single-board', name: 'Single-board computer', ramGb: 4, idleWatts: 5,
    note: 'Fine for Pi-hole and light Nextcloud; Immich is heavy for it and SD cards wear out — use USB SSD storage.' },
  { id: 'nas', name: 'NAS with mirrored drives', ramGb: 8, idleWatts: 25,
    note: 'Drive redundancy built in, highest idle draw. Mirroring is not backup — a deletion mirrors too.' },
] as const;

export function tierFit(tierId: string): { tier: string; fits: string[]; tight: string[] } {
  const tier = HARDWARE_TIERS.find((t) => t.id === tierId);
  if (!tier) throw new Error(`Unknown hardware tier: ${tierId}`);
  const fits: string[] = [], tight: string[] = [];
  for (const s of HOST_SERVICES) {
    (tier.ramGb >= s.minRamGb * 2 ? fits : tight).push(s.id);
  }
  return { tier: tier.name, fits, tight };
}

/* ---------------- photo library journey ---------------- */

export interface PhotoItem {
  name: string; sizeMb: number; date: string; album: string; hash: string;
}

export function parsePhotoManifest(text: string): { items: PhotoItem[]; errors: string[] } {
  const items: PhotoItem[] = [], errors: string[] = [];
  for (const [i, raw] of text.split('\n').entries()) {
    const line = raw.trim();
    if (!line) continue;
    const [name, size, date, album, hash] = line.split(',').map((p) => p?.trim() ?? '');
    const sizeMb = Number(size);
    if (!name || !(sizeMb > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      errors.push(`line ${i + 1}: need name,sizeMB,YYYY-MM-DD[,album[,hash]]`);
      continue;
    }
    items.push({ name, sizeMb, date, album: album || 'Unsorted', hash: hash || '' });
  }
  return { items, errors };
}

/** Duplicates: same hash, or same name+size when no hash was supplied. */
export function dedupePhotos(items: PhotoItem[]): { kept: PhotoItem[]; duplicates: PhotoItem[] } {
  const seen = new Set<string>(), kept: PhotoItem[] = [], duplicates: PhotoItem[] = [];
  for (const item of items) {
    const key = item.hash ? `h:${item.hash}` : `n:${item.name.toLowerCase()}:${item.sizeMb}`;
    (seen.has(key) ? duplicates : kept).push(item);
    seen.add(key);
  }
  return { kept, duplicates };
}

export function photoTimeline(items: PhotoItem[]): { month: string; count: number; sizeMb: number }[] {
  const byMonth = new Map<string, { month: string; count: number; sizeMb: number }>();
  for (const item of items) {
    const month = item.date.slice(0, 7);
    const row = byMonth.get(month) ?? { month, count: 0, sizeMb: 0 };
    row.count += 1; row.sizeMb += item.sizeMb;
    byMonth.set(month, row);
  }
  return [...byMonth.values()].sort((a, b) => b.month.localeCompare(a.month));
}

export function searchPhotos(items: PhotoItem[], query: string): PhotoItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  return items.filter((i) =>
    i.name.toLowerCase().includes(q) || i.album.toLowerCase().includes(q) ||
    i.date.startsWith(q));
}

/** Drive sizing: library + yearly growth + 25% headroom, rounded up to whole GB. */
export function photoStoragePlan(items: PhotoItem[], growthGbPerYear: number, years: number) {
  if (!(growthGbPerYear >= 0) || !(years >= 0)) throw new Error('growth and years must be non-negative');
  const libraryGb = items.reduce((sum, i) => sum + i.sizeMb, 0) / 1024;
  const neededGb = Math.ceil((libraryGb + growthGbPerYear * years) * 1.25);
  return { count: items.length, libraryGb, neededGb,
    albums: [...new Set(items.map((i) => i.album))].sort() };
}

export function backupCheck(copies: number, mediaKinds: number, offsite: boolean) {
  const checks = {
    threeCopies: copies >= 3, twoMedia: mediaKinds >= 2, oneOffsite: offsite,
  };
  return { checks, ok: Object.values(checks).every(Boolean),
    missing: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
}

/* ---------------- DNS filtering journey ---------------- */

export interface DnsLists { block: string[]; allow: string[] }

const DOMAIN = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/;

export function normalizeDomain(raw: string): string | null {
  const d = raw.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0]
    .replace(/^\*\./, '').replace(/\.$/, '');
  return DOMAIN.test(d) ? d : null;
}

export function addDomain(lists: DnsLists, raw: string, kind: 'block' | 'allow'):
  { ok: boolean; lists: DnsLists; reason: string } {
  const domain = normalizeDomain(raw);
  if (!domain) return { ok: false, lists, reason: `Not a domain name: ${raw}` };
  const other = kind === 'block' ? 'allow' : 'block';
  const next: DnsLists = {
    block: lists.block.filter((d) => d !== domain),
    allow: lists.allow.filter((d) => d !== domain),
  };
  next[kind] = [...next[kind], domain].sort();
  return { ok: true, lists: next,
    reason: lists[other].includes(domain)
      ? `${domain} moved from ${other} to ${kind}.` : `${domain} added to ${kind}.` };
}

function matches(host: string, domain: string): boolean {
  return host === domain || host.endsWith('.' + domain);
}

/** Allow wins over block; a listed domain covers its subdomains. */
export function dnsVerdict(lists: DnsLists, rawHost: string):
  { host: string; verdict: 'blocked' | 'allowed' | 'invalid'; reason: string } {
  const host = normalizeDomain(rawHost);
  if (!host) return { host: rawHost, verdict: 'invalid', reason: 'Not a domain name.' };
  const allow = lists.allow.find((d) => matches(host, d));
  if (allow) return { host, verdict: 'allowed', reason: `Allowlisted by ${allow} (allow wins).` };
  const block = lists.block.find((d) => matches(host, d));
  if (block) return { host, verdict: 'blocked', reason: `Blocked by ${block} and its subdomains.` };
  return { host, verdict: 'allowed', reason: 'On no list — resolves normally. Same-domain ads and encrypted-DNS apps bypass DNS filtering entirely.' };
}

export function dnsStats(lists: DnsLists, queries: string[]) {
  const verdicts = queries.map((q) => dnsVerdict(lists, q));
  return {
    total: verdicts.length,
    blocked: verdicts.filter((v) => v.verdict === 'blocked').length,
    allowed: verdicts.filter((v) => v.verdict === 'allowed').length,
    invalid: verdicts.filter((v) => v.verdict === 'invalid').length,
    verdicts,
  };
}

/** Pi-hole-style export: one domain per line, comments labelled. */
export function exportDnsLists(lists: DnsLists): string {
  return ['# Block list (exported from AnF DNS journey — import into your own filter)',
    ...lists.block, '', '# Allow list', ...lists.allow, '',
    '# AnF filtered nothing on your network; this is a list you chose.'].join('\n');
}

/* ---------------- file sync journey ---------------- */

export interface FileEntry { path: string; sizeMb: number; hash: string; modified: string }

export function parseFileManifest(text: string): { items: FileEntry[]; errors: string[] } {
  const items: FileEntry[] = [], errors: string[] = [];
  for (const [i, raw] of text.split('\n').entries()) {
    const line = raw.trim();
    if (!line) continue;
    const [path, size, hash, modified] = line.split(',').map((p) => p?.trim() ?? '');
    const sizeMb = Number(size);
    if (!path || !(sizeMb >= 0) || !hash || !/^\d{4}-\d{2}-\d{2}/.test(modified)) {
      errors.push(`line ${i + 1}: need path,sizeMB,hash,YYYY-MM-DD`);
      continue;
    }
    items.push({ path, sizeMb, hash, modified });
  }
  return { items, errors };
}

export type SyncAction = 'upload' | 'download' | 'delete-remote' | 'delete-local'
  | 'conflict' | 'same';

/**
 * Diff local vs remote against the last-synced base hashes.
 * Without a base entry, differing hashes are a conflict — never
 * silently overwritten. Deletions are proposed, not performed.
 */
export function syncPlan(local: FileEntry[], remote: FileEntry[],
  base: Record<string, string> = {}): { path: string; action: SyncAction; reason: string }[] {
  const l = new Map(local.map((f) => [f.path, f]));
  const r = new Map(remote.map((f) => [f.path, f]));
  const paths = [...new Set([...l.keys(), ...r.keys()])].sort();
  return paths.map((path) => {
    const a = l.get(path), b = r.get(path), baseHash = base[path];
    if (a && !b) {
      return baseHash && a.hash === baseHash
        ? { path, action: 'delete-local' as const, reason: 'Deleted on the server since last sync; local copy unchanged.' }
        : { path, action: 'upload' as const, reason: 'Only on this device.' };
    }
    if (!a && b) {
      return baseHash && b.hash === baseHash
        ? { path, action: 'delete-remote' as const, reason: 'Deleted here since last sync; server copy unchanged.' }
        : { path, action: 'download' as const, reason: 'Only on the server.' };
    }
    if (a!.hash === b!.hash) return { path, action: 'same' as const, reason: 'Identical hash both sides.' };
    if (baseHash && a!.hash !== baseHash && b!.hash === baseHash) {
      return { path, action: 'upload' as const, reason: 'Changed here since last sync.' };
    }
    if (baseHash && b!.hash !== baseHash && a!.hash === baseHash) {
      return { path, action: 'download' as const, reason: 'Changed on the server since last sync.' };
    }
    return { path, action: 'conflict' as const,
      reason: 'Changed on both sides (or no sync base) — a human picks; nothing is overwritten silently.' };
  });
}

export function resolveConflict(path: string, choice: 'keep-local' | 'keep-remote' | 'keep-both') {
  const text = {
    'keep-local': `Upload local ${path}, replacing the server copy (old server version kept in version history if enabled).`,
    'keep-remote': `Download server ${path}, replacing the local copy.`,
    'keep-both': `Keep both: server copy stays, local copy saved beside it with a dated suffix for manual merge.`,
  }[choice];
  return { path, choice, text };
}

/** Share-link draft: a plan, never a published link. */
export function shareDraft(path: string, expiryDays: number, password: boolean) {
  if (!path.trim()) throw new Error('share path is required');
  if (!(expiryDays >= 1 && expiryDays <= 365)) throw new Error('expiry must be 1-365 days');
  return {
    path: path.trim(), expiryDays, password,
    warnings: [
      ...(password ? [] : ['No password: anyone with the link can open it.']),
      'Draft only — AnF published nothing. Create the link in your own server, and revoke it there when done.',
      'A share link is not a backup and not access control for sensitive files.',
    ],
  };
}

/* ---------------- receipt ---------------- */

export function journeysReceipt(state: HostState, date: string, extra: string[] = []): string {
  const clean = sanitizeHostState(state);
  const p = hostProgress(clean);
  const lines = [`## Self-host journeys — ${date}`, '', SELF_HOST_LIMITS, '',
    `Done: ${p.done}/${p.total} · skipped: ${p.skipped} · pending: ${p.pending}`, ''];
  for (const service of HOST_SERVICES) {
    const mark = clean[service.id] === 'done' ? '[x]'
      : clean[service.id] === 'skipped' ? '[-]' : '[ ]';
    lines.push(`- ${mark} ${service.name} (${clean[service.id]})`);
    lines.push(`  ${service.replaces}`);
    lines.push(`  ${service.limit}`);
    lines.push(`  ${service.undo}`);
  }
  if (extra.length) lines.push('', ...extra);
  lines.push('');
  lines.push(p.next
    ? `Next pending service: ${p.next.name}.`
    : 'No pending services. Re-check updates and backups monthly — a home server is a pet, not a subscription.');
  lines.push('Nothing was installed or connected by AnF; each tick records a step the user did themselves.');
  return lines.join('\n');
}
