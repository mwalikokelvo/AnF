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
    beforeYouStart: 'Before you start: it is the heaviest of the three (the project asks for at least 6 GB of RAM, 8 GB recommended, 4 GB only with machine learning off, plus a real database), and phone backup only happens while the server is reachable. Keep the cloud copy until a restore from your server has actually worked.',
    limit: 'Limit: your server is not a backup. If that one drive dies, the photos die with it unless a separate copy exists elsewhere (3-2-1: three copies, two kinds of media, one off-site).',
    installSteps: [
      'Pick an always-on machine with at least 6 GB of RAM (8 GB recommended) and a drive sized by the photo journey below (library + growth + headroom).',
      'Install Docker on that machine, then follow the Immich project install guide (immich-app/immich) — compose file, upload folder on the big drive, database volume backed up separately.',
      'Create the admin account on your LAN only; point the phone app at the LAN address and enable backup for chosen albums.',
      'Wait for the first full backup, then run a restore drill: download a month of photos to a different device and open them.',
      'Only after the drill passes, decide about the paid cloud tier — and keep a second copy (3-2-1) regardless.',
    ],
    undo: 'Undo: turn off phone backup in the Immich app and stop the containers; your originals on the phone and the uploaded copies on the drive remain ordinary files you can copy off.',
    minRamGb: 6,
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

function validDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const d = new Date(date + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === date;
}

export function parsePhotoManifest(text: string): { items: PhotoItem[]; errors: string[] } {
  const items: PhotoItem[] = [], errors: string[] = [];
  for (const [i, raw] of text.split('\n').entries()) {
    const line = raw.trim();
    if (!line) continue;
    const [name, size, date, album, hash] = line.split(',').map((p) => p?.trim() ?? '');
    const sizeMb = Number(size);
    if (!name || !(sizeMb > 0) || !validDate(date)) {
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
    const key = item.hash ? `h:${item.hash.toLowerCase()}` : `n:${item.name.toLowerCase()}:${item.sizeMb}`;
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
  const items: FileEntry[] = [], errors: string[] = [], seenPaths = new Set<string>();
  for (const [i, raw] of text.split('\n').entries()) {
    const line = raw.trim();
    if (!line) continue;
    const fields = line.split(',').map((p) => p.trim());
    const [path, size, hash, modified = ''] = fields;
    const sizeMb = Number(size);
    if (fields.length !== 4 || !path || !size || !Number.isFinite(sizeMb) || sizeMb < 0 || !hash || !validDate(modified)) {
      errors.push(`line ${i + 1}: need path,sizeMB,hash,YYYY-MM-DD`);
      continue;
    }
    if (seenPaths.has(path)) {
      errors.push(`line ${i + 1}: duplicate path ${path} — kept the first, fix the manifest`);
      continue;
    }
    seenPaths.add(path);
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

/**
 * Checked wrapper: if any manifest/base line was skipped as invalid,
 * the manifests are incomplete evidence — a missing row must never
 * read as "deleted on the other side". Refuse the whole plan
 * (especially delete-local/delete-remote) until the rows are fixed.
 */
export function syncPlanChecked(local: FileEntry[], remote: FileEntry[],
  base: Record<string, string>, errors: string[]) {
  if (errors.length) {
    return { ok: false, plan: [] as ReturnType<typeof syncPlan>,
      reason: `Sync plan refused: ${errors.length} manifest line(s) were skipped as invalid, ` +
        'so the manifests are incomplete. No upload, download, or delete is recommended ' +
        'from incomplete evidence — fix the skipped lines and plan again.' };
  }
  return { ok: true, plan: syncPlan(local, remote, base), reason: '' };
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
export function shareDraft(path: string, expiryDays: number, password: boolean,
  permission: 'read' | 'upload' = 'read', downloadLimit = 0) {
  if (!path.trim()) throw new Error('share path is required');
  if (!(expiryDays >= 1 && expiryDays <= 365)) throw new Error('expiry must be 1-365 days');
  if (permission !== 'read' && permission !== 'upload') throw new Error('permission must be read or upload');
  if (!(downloadLimit >= 0)) throw new Error('download limit must be non-negative (0 = no limit)');
  return {
    path: path.trim(), expiryDays, password, permission, downloadLimit,
    warnings: [
      ...(password ? [] : ['No password: anyone with the link can open it.']),
      ...(permission === 'upload' ? ['Upload permission: anyone with the link can add files to your server — use a separate folder and a short expiry.'] : []),
      ...(downloadLimit === 0 ? ['No download limit set.'] : []),
      'Draft only — AnF published nothing. Create the link in your own server, and revoke it there when done.',
      'A share link is not a backup and not access control for sensitive files.',
    ],
  };
}


/* -------- gap-fill: costs, backup queue, memories, groups -------- */

/**
 * Break-even against the subscription this replaces. Hardware is a
 * one-off the user prices themselves; power is the monthly running
 * cost. Never breaks even when power alone meets the subscription.
 */
export function breakEvenPlan(hardwareCost: number, subscriptionPerMonth: number,
  powerPerMonth: number) {
  if (!(hardwareCost >= 0) || !(subscriptionPerMonth >= 0) || !(powerPerMonth >= 0)) {
    throw new Error('costs must be non-negative');
  }
  const savingPerMonth = subscriptionPerMonth - powerPerMonth;
  if (savingPerMonth <= 0) {
    return { savingPerMonth, months: null as number | null,
      verdict: 'Never breaks even on money alone: running power meets or beats the subscription. Privacy and control may still be worth it — say so plainly, do not dress it as savings.' };
  }
  const months = Math.ceil(hardwareCost / savingPerMonth);
  return { savingPerMonth, months,
    verdict: `Breaks even in about ${months} month${months === 1 ? '' : 's'} if the hardware lasts and nothing needs replacing; drives, backup copies and your time are not in this number.` };
}

/**
 * Phone-backup queue (Immich pattern): what still has to reach the
 * server, and what could be freed on the phone afterwards. Only
 * hashes the user confirms are already on the server count as safe
 * to free; a duplicate copy is freed only when its kept twin is
 * confirmed on the server. Nothing here deletes anything.
 */
export function backupQueue(items: PhotoItem[], onServerHashes: string[]) {
  const onServer = new Set(onServerHashes.map((h) => h.trim().toLowerCase()).filter(Boolean));
  const { kept, duplicates } = dedupePhotos(items);
  const confirmed = kept.filter((i) => i.hash && onServer.has(i.hash.toLowerCase()));
  const pending = kept.filter((i) => !(i.hash && onServer.has(i.hash.toLowerCase())));
  const confirmedHashes = new Set(confirmed.map((i) => i.hash.toLowerCase()));
  const freeableDuplicates = duplicates.filter(
    (d) => d.hash && confirmedHashes.has(d.hash.toLowerCase()));
  return {
    confirmed: confirmed.length,
    pending: pending.length,
    pendingMb: pending.reduce((sum, i) => sum + i.sizeMb, 0),
    pendingNames: pending.map((i) => i.name),
    freeableMb: confirmed.reduce((sum, i) => sum + i.sizeMb, 0)
      + freeableDuplicates.reduce((sum, i) => sum + i.sizeMb, 0),
    fence: 'Free space only after the server copy is confirmed AND a second copy exists (3-2-1). Freeing the phone copy of the only copy is deletion, not backup.',
  };
}

/** On-this-day memories + photo/video split (Immich pattern, local). */
export function memoriesOnThisDay(items: PhotoItem[], monthDay: string) {
  if (!/^\d{2}-\d{2}$/.test(monthDay)) throw new Error('monthDay must be MM-DD');
  return dedupePhotos(items).kept
    .filter((i) => i.date.slice(5) === monthDay)
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function mediaKinds(items: PhotoItem[]) {
  const video = /\.(mp4|mov|mkv|webm|avi)$/i;
  const kept = dedupePhotos(items).kept;
  return {
    photos: kept.filter((i) => !video.test(i.name)).length,
    videos: kept.filter((i) => video.test(i.name)).length,
    videoMb: kept.filter((i) => video.test(i.name))
      .reduce((sum, i) => sum + i.sizeMb, 0),
  };
}

/** Stored lists are untrusted: validate, dedupe, allow wins conflicts. */
export function sanitizeDnsLists(raw: unknown): DnsLists {
  const clean = (v: unknown): string[] => [...new Set(
    (Array.isArray(v) ? v : [])
      .map((x) => (typeof x === 'string' ? normalizeDomain(x) : null))
      .filter((x): x is string => x !== null))].sort();
  const obj = (raw && typeof raw === 'object') ? raw as Record<string, unknown> : {};
  const allow = clean(obj.allow);
  const block = clean(obj.block).filter((d) => !allow.includes(d));
  return { block, allow };
}

/**
 * Query-log rehearsal (Pi-hole pattern): lines of `device,domain`.
 * Per-device verdicts, top blocked domains, and exempt devices
 * (a group that skips filtering, e.g. a TV that breaks otherwise).
 * A real query log is a record of the house's browsing — the fence
 * says to set a privacy level and retention on the real server.
 */
export function queryLogStats(lists: DnsLists, text: string, exemptDevices: string[] = []) {
  const exempt = new Set(exemptDevices.map((d) => d.trim().toLowerCase()).filter(Boolean));
  const byDevice = new Map<string, { device: string; total: number; blocked: number; allowed: number; invalid: number }>();
  const blockedDomains = new Map<string, number>();
  const errors: string[] = [];
  for (const [i, raw] of text.split('\n').entries()) {
    const line = raw.trim();
    if (!line) continue;
    const comma = line.indexOf(',');
    if (comma < 1) { errors.push(`line ${i + 1}: need device,domain`); continue; }
    const device = line.slice(0, comma).trim();
    const domain = line.slice(comma + 1).trim();
    const row = byDevice.get(device)
      ?? { device, total: 0, blocked: 0, allowed: 0, invalid: 0 };
    row.total += 1;
    if (exempt.has(device.toLowerCase())) {
      row.allowed += 1;
    } else {
      const v = dnsVerdict(lists, domain);
      if (v.verdict === 'blocked') {
        row.blocked += 1;
        blockedDomains.set(v.host, (blockedDomains.get(v.host) ?? 0) + 1);
      } else if (v.verdict === 'invalid') row.invalid += 1;
      else row.allowed += 1;
    }
    byDevice.set(device, row);
  }
  return {
    devices: [...byDevice.values()].sort((a, b) => a.device.localeCompare(b.device)),
    topBlocked: [...blockedDomains.entries()]
      .map(([domain, count]) => ({ domain, count }))
      .sort((a, b) => b.count - a.count || a.domain.localeCompare(b.domain)),
    errors,
    fence: 'A query log records what every device in the house asked for. On the real server set a privacy level and short retention, keep the admin page LAN-only, and exempt a device only when filtering actually breaks it.',
  };
}

/** Last-synced base hashes, one `path,hash` per line. */
export function parseBaseHashes(text: string):
  { base: Record<string, string>; errors: string[] } {
  const base: Record<string, string> = {}, errors: string[] = [];
  for (const [i, raw] of text.split('\n').entries()) {
    const line = raw.trim();
    if (!line) continue;
    const comma = line.lastIndexOf(',');
    const path = comma > 0 ? line.slice(0, comma).trim() : '';
    const hash = comma > 0 ? line.slice(comma + 1).trim() : '';
    if (!path || !hash) { errors.push(`line ${i + 1}: need path,hash`); continue; }
    if (path in base) { errors.push(`line ${i + 1}: duplicate base path ${path}`); continue; }
    base[path] = hash;
  }
  return { base, errors };
}

/**
 * Calendar/contacts/notes migration counts (Nextcloud pattern):
 * count VEVENT/VTODO/VCARD records in pasted .ics/.vcf text so the
 * user can prove the import matches the export before cancelling
 * anything. Counts only — contents are never stored or sent.
 */
export function countExchange(text: string) {
  const count = (tag: string) =>
    (text.match(new RegExp(`^BEGIN:${tag}\\s*$`, 'gim')) ?? []).length;
  return { events: count('VEVENT'), tasks: count('VTODO'), contacts: count('VCARD') };
}

export function migrationPlan(kind: 'calendar' | 'contacts' | 'notes') {
  const plans = {
    calendar: [
      'Export each calendar as .ics from the current provider; count events here.',
      'Enable Calendar on your server, import the .ics, count again — numbers must match.',
      'Point the phone/computer at the server with CalDAV; check a recurring event and a reminder.',
      'Keep the old calendar read-only for a month before cancelling anything.',
    ],
    contacts: [
      'Export contacts as .vcf from the current provider; count cards here.',
      'Enable Contacts on your server, import the .vcf, count again — numbers must match.',
      'Point the phone at the server with CardDAV; check photos, groups and a duplicate.',
      'Keep the old address book exported somewhere safe before cancelling anything.',
    ],
    notes: [
      'Export notes as plain files (Markdown/text) — a proprietary export you cannot open elsewhere is a trap.',
      'Enable Notes on your server and import; open the longest and the oldest note.',
      'Check attachments separately: note text migrating does not prove images came with it.',
      'Keep the export folder as a backup copy; sync is not backup.',
    ],
  } as const;
  const steps = plans[kind];
  if (!steps) throw new Error(`Unknown migration kind: ${String(kind)}`);
  return { kind, steps: [...steps],
    fence: 'Migrate counts first, cancel last. A matching count plus a spot-check beats a green import tick.' };
}

/** Version-history + trash overhead so the drive plan is not fantasy. */
export function versionTrashPlan(libraryGb: number, versionsKept: number,
  changedPercentPerMonth: number, trashGb: number) {
  if (!(libraryGb >= 0) || !(versionsKept >= 0)
    || !(changedPercentPerMonth >= 0 && changedPercentPerMonth <= 100)
    || !(trashGb >= 0)) throw new Error('version/trash inputs out of range');
  const versionGb = libraryGb * (changedPercentPerMonth / 100) * versionsKept;
  return { versionGb, trashGb, totalGb: libraryGb + versionGb + trashGb,
    note: 'Versions and trash still occupy the drive until they age out or are emptied; budget for them or the disk fills and sync stops.' };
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

/* -------- home-server kit planner + installer receipts -------- */

/**
 * The comparison the kit is priced against. A label, not a live
 * price check: the user can override the monthly figure with what
 * they actually pay, and the 2 TB cap is part of the honesty — a
 * library that outgrows 2 TB is not comparable to this tier.
 */
export const KIT_CLOUD_BASELINE = {
  monthly: 9.99, capacityTb: 2,
  label: '$9.99/month for 2 TB cloud storage (baseline you can override)',
} as const;

export type KitServiceId = 'photos' | 'dns' | 'files';

export interface HomeServerKitInput {
  services: KitServiceId[];
  tierId: string;
  hardwareCost: number;
  driveTb: number;
  driveCost: number;
  backupDriveCost: number;
  extrasCost: number;
  electricityRatePerKwh: number;
  cloudMonthly?: number;
  libraryGb: number;
  growthGbPerYear: number;
  years: number;
  replacementReservePerYear?: number;
}

function finiteNonNegative(name: string, value: number): number {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${name} must be a finite non-negative number`);
  }
  return value;
}

function kitServices(ids: KitServiceId[]) {
  const wanted = [...new Set(ids)];
  if (!wanted.length) throw new Error('pick at least one service for the kit');
  return wanted.map((id) => {
    const service = HOST_SERVICES.find((s) => s.id === id);
    if (!service) throw new Error(`Unknown kit service: ${String(id)}`);
    return service;
  });
}

/**
 * Whole-kit plan: the trio together, not one service at a time.
 * RAM is summed (plus OS headroom), the drive is sized against the
 * library with growth and reserve, and money is total cost of
 * ownership versus the cloud baseline — upfront hardware, drive,
 * backup drive and extras, plus power and a replacement reserve.
 * Planner only: nothing is bought, installed or connected.
 */
export function homeServerKitPlan(input: HomeServerKitInput) {
  const services = kitServices(input.services);
  const tier = HARDWARE_TIERS.find((t) => t.id === input.tierId);
  if (!tier) throw new Error(`Unknown hardware tier: ${input.tierId}`);
  const hardwareCost = finiteNonNegative('hardwareCost', input.hardwareCost);
  const driveCost = finiteNonNegative('driveCost', input.driveCost);
  const backupDriveCost = finiteNonNegative('backupDriveCost', input.backupDriveCost);
  const extrasCost = finiteNonNegative('extrasCost', input.extrasCost);
  const rate = finiteNonNegative('electricityRatePerKwh', input.electricityRatePerKwh);
  const cloudMonthly = finiteNonNegative('cloudMonthly',
    input.cloudMonthly ?? KIT_CLOUD_BASELINE.monthly);
  const libraryGb = finiteNonNegative('libraryGb', input.libraryGb);
  const growthGbPerYear = finiteNonNegative('growthGbPerYear', input.growthGbPerYear);
  const reservePerYear = finiteNonNegative('replacementReservePerYear',
    input.replacementReservePerYear ?? 0);
  if (!Number.isFinite(input.driveTb) || input.driveTb <= 0) {
    throw new Error('driveTb must be a finite positive number');
  }
  if (!Number.isFinite(input.years) || input.years < 1 || input.years > 10) {
    throw new Error('years must be between 1 and 10');
  }
  const years = Math.round(input.years);

  const ramNeededGb = services.reduce((sum, s) => sum + s.minRamGb, 0) + 2;
  const ramFits = tier.ramGb >= ramNeededGb;
  const power = powerCost(tier.idleWatts, rate);
  const upfront = hardwareCost + driveCost + backupDriveCost + extrasCost;
  const runningPerMonth = power.costPerMonth + reservePerYear / 12;

  // Decimal TB as sold, 10% kept free so the filesystem and the
  // services do not choke on a brim-full drive.
  const usableGb = Math.floor(input.driveTb * 1000 * 0.9);
  const neededGb = Math.ceil((libraryGb + growthGbPerYear * years) * 1.1 - 1e-9);
  const driveFits = usableGb >= neededGb;
  const yearsUntilFull = growthGbPerYear > 0
    ? Math.max(0, (usableGb / 1.1 - libraryGb) / growthGbPerYear)
    : null;

  const horizons = [1, 3, 5].map((horizonYears) => ({
    years: horizonYears,
    home: upfront + runningPerMonth * 12 * horizonYears,
    cloud: cloudMonthly * 12 * horizonYears,
  }));
  const even = breakEvenPlan(upfront, cloudMonthly, runningPerMonth);
  const cloudCapGb = KIT_CLOUD_BASELINE.capacityTb * 1000;
  const outgrowsCloud = neededGb > cloudCapGb;

  const warnings: string[] = [];
  if (!ramFits) {
    warnings.push(`${tier.name} has ${tier.ramGb} GB RAM; ${services.map((s) => s.id).join(' + ')} together need about ${ramNeededGb} GB including OS headroom. One-at-a-time fit is not trio fit — pick a bigger tier or drop a service.`);
  }
  if (!driveFits) {
    warnings.push(`Drive too small: ${input.driveTb} TB gives about ${usableGb} GB usable, the library needs about ${neededGb} GB over ${years} years. Shortfall about ${neededGb - usableGb} GB.`);
  }
  if (backupDriveCost === 0) {
    warnings.push('No backup drive in this budget: the kit would hold the only copy. That is not 3-2-1 and not a backup — price a second copy before cancelling any cloud tier.');
  }
  if (outgrowsCloud) {
    warnings.push(`The library needs about ${neededGb} GB, past the ${KIT_CLOUD_BASELINE.capacityTb} TB cloud baseline — the money comparison understates the cloud side, which would need a bigger tier.`);
  }
  if (even.months === null) {
    warnings.push('On money alone this kit never beats the subscription at these inputs. Privacy and control may still justify it; savings do not.');
  }
  warnings.push('Planner only — AnF bought, installed and connected nothing. Prices are the numbers you entered, not a live shop check; your time for updates and restore drills is not in the money math.');

  return {
    services: services.map((s) => s.id),
    tier: tier.name, tierRamGb: tier.ramGb, ramNeededGb, ramFits,
    idleWatts: tier.idleWatts, power,
    upfront, runningPerMonth, cloudMonthly,
    usableGb, neededGb, driveFits, yearsUntilFull, years,
    horizons, breakEvenMonths: even.months, breakEvenVerdict: even.verdict,
    outgrowsCloud, warnings,
  };
}

export type InstallerExposure = 'loopback' | 'lan';

export interface InstallerKitInput {
  services: KitServiceId[];
  exposure: InstallerExposure;
  lanIp?: string;
  dataRoot: string;
  timezone: string;
  backupConfirmed: boolean;
  date: string;
}

/** Private IPv4 only: a LAN bind must never be a public address. */
export function isPrivateLanIp(raw: string): boolean {
  const parts = raw.trim().split('.');
  if (parts.length !== 4) return false;
  const nums = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : NaN));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  const [a, b] = nums;
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

const KIT_PORTS: Record<KitServiceId, { web: number; label: string }> = {
  photos: { web: 2283, label: 'Immich' },
  dns: { web: 8081, label: 'Pi-hole admin' },
  files: { web: 8080, label: 'Nextcloud' },
};

/**
 * Original Docker Compose + install script generator. AnF writes
 * text only: it runs nothing, pulls no image and touches no other
 * machine. Secrets are required ${VAR:?} interpolation from a .env
 * the user fills in; the script refuses placeholder secrets, backs
 * up existing config/database folders before starting anything,
 * validates the compose file, and never deletes volumes.
 * Exposure is explicit: loopback binds 127.0.0.1 (this machine
 * only); LAN binds one private address the user names — never
 * 0.0.0.0, never a public IP, and nothing here opens the router.
 */
export function installerKit(input: InstallerKitInput) {
  const services = kitServices(input.services);
  const ids = services.map((s) => s.id) as KitServiceId[];
  if (input.exposure !== 'loopback' && input.exposure !== 'lan') {
    throw new Error('exposure must be loopback or lan');
  }
  if (!input.backupConfirmed) {
    throw new Error('confirm a separate backup copy (or a fresh empty machine) before generating an installer — backup-before is not optional');
  }
  const dataRoot = input.dataRoot.trim().replace(/\/+$/, '');
  if (!/^\/[A-Za-z0-9._/-]+$/.test(dataRoot) || dataRoot.includes('..')
    || ['/', '/etc', '/usr', '/var', '/bin', '/sbin', '/root'].includes(dataRoot)
    || /^\/(etc|usr|bin|sbin|proc|sys|dev)(\/|$)/.test(dataRoot)) {
    throw new Error('dataRoot must be an absolute folder path you own (letters, numbers, dot, dash, underscore, slash), not a system folder');
  }
  const timezone = input.timezone.trim();
  if (!/^[A-Za-z_]+(\/[A-Za-z_+-]+)+$/.test(timezone) && timezone !== 'UTC') {
    throw new Error('timezone must look like Europe/London or UTC');
  }
  let bindHost = '127.0.0.1';
  if (input.exposure === 'lan') {
    const lanIp = (input.lanIp ?? '').trim();
    if (!isPrivateLanIp(lanIp)) {
      throw new Error('LAN exposure needs the server private LAN address (10.x, 172.16-31.x or 192.168.x) — refusing to bind every interface or a public address');
    }
    bindHost = lanIp;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new Error('date must be YYYY-MM-DD');

  const warnings: string[] = [];
  if (ids.includes('dns') && input.exposure === 'loopback') {
    warnings.push('Pi-hole on loopback filters only this machine — the house gets nothing until it binds the LAN address and the router DHCP DNS points at it. Test-only as generated.');
  }
  if (input.exposure === 'lan') {
    warnings.push(`LAN exposure binds ${bindHost} only. Every device on that network can reach the sign-in pages: strong unique passwords, updates monthly, and no router port-forwarding — remote access belongs behind a VPN you control.`);
  }
  warnings.push('Generated starter, structurally validated by AnF — images were not pulled or run, and upstream image tags, database requirements and volume paths must be checked against each project current install guide before first start. Device and real-server proof: UNVERIFIED.');

  const blocks: string[] = [];
  const envLines: string[] = [
    '# Copy to .env, replace every CHANGE_ME, keep .env private (chmod 600).',
    '# AnF generated placeholders only; it never saw or stored a secret.',
  ];
  const dataDirs: string[] = [];
  const endpoints: { service: string; url: string }[] = [];
  const log = [
    '    logging:',
    '      driver: json-file',
    '      options: { max-size: "10m", max-file: "3" }',
  ].join('\n');

  if (ids.includes('photos')) {
    dataDirs.push(`${dataRoot}/immich/upload`, `${dataRoot}/immich/db`,
      `${dataRoot}/immich/model-cache`);
    envLines.push('IMMICH_DB_PASSWORD=CHANGE_ME_long_random_password');
    endpoints.push({ service: 'Immich', url: `http://${bindHost}:${KIT_PORTS.photos.web}` });
    blocks.push([
      '  immich-server:',
      '    image: ghcr.io/immich-app/immich-server:release',
      '    restart: unless-stopped',
      '    depends_on: [immich-db, immich-redis]',
      '    environment:',
      `      TZ: ${timezone}`,
      '      DB_HOSTNAME: immich-db',
      '      DB_USERNAME: immich',
      '      DB_PASSWORD: ${IMMICH_DB_PASSWORD:?set IMMICH_DB_PASSWORD in .env}',
      '      DB_DATABASE_NAME: immich',
      '      REDIS_HOSTNAME: immich-redis',
      '      IMMICH_MACHINE_LEARNING_URL: http://immich-machine-learning:3003',
      '    volumes:',
      `      - ${dataRoot}/immich/upload:/usr/src/app/upload`,
      '    ports:',
      `      - "${bindHost}:${KIT_PORTS.photos.web}:2283"`,
      log,
      '  immich-machine-learning:',
      '    image: ghcr.io/immich-app/immich-machine-learning:release',
      '    restart: unless-stopped',
      '    environment:',
      `      TZ: ${timezone}`,
      '    volumes:',
      `      - ${dataRoot}/immich/model-cache:/cache`,
      log,
      '  immich-redis:',
      '    image: redis:7-alpine',
      '    restart: unless-stopped',
      log,
      '  immich-db:',
      '    image: tensorchord/pgvecto-rs:pg16-v0.3.0',
      '    restart: unless-stopped',
      '    environment:',
      '      POSTGRES_USER: immich',
      '      POSTGRES_PASSWORD: ${IMMICH_DB_PASSWORD:?set IMMICH_DB_PASSWORD in .env}',
      '      POSTGRES_DB: immich',
      '    volumes:',
      `      - ${dataRoot}/immich/db:/var/lib/postgresql/data`,
      log,
    ].join('\n'));
  }
  if (ids.includes('files')) {
    dataDirs.push(`${dataRoot}/nextcloud/html`, `${dataRoot}/nextcloud/db`);
    envLines.push('NEXTCLOUD_DB_PASSWORD=CHANGE_ME_long_random_password',
      'NEXTCLOUD_DB_ROOT_PASSWORD=CHANGE_ME_different_long_random_password',
      `NEXTCLOUD_TRUSTED_DOMAINS=${bindHost}`);
    endpoints.push({ service: 'Nextcloud', url: `http://${bindHost}:${KIT_PORTS.files.web}` });
    blocks.push([
      '  nextcloud:',
      '    image: nextcloud:stable',
      '    restart: unless-stopped',
      '    depends_on: [nextcloud-db]',
      '    environment:',
      `      TZ: ${timezone}`,
      '      MYSQL_HOST: nextcloud-db',
      '      MYSQL_DATABASE: nextcloud',
      '      MYSQL_USER: nextcloud',
      '      MYSQL_PASSWORD: ${NEXTCLOUD_DB_PASSWORD:?set NEXTCLOUD_DB_PASSWORD in .env}',
      '      NEXTCLOUD_TRUSTED_DOMAINS: ${NEXTCLOUD_TRUSTED_DOMAINS:?set NEXTCLOUD_TRUSTED_DOMAINS in .env}',
      '    volumes:',
      `      - ${dataRoot}/nextcloud/html:/var/www/html`,
      '    ports:',
      `      - "${bindHost}:${KIT_PORTS.files.web}:80"`,
      log,
      '  nextcloud-db:',
      '    image: mariadb:11',
      '    restart: unless-stopped',
      '    command: --transaction-isolation=READ-COMMITTED --binlog-format=ROW',
      '    environment:',
      '      MARIADB_DATABASE: nextcloud',
      '      MARIADB_USER: nextcloud',
      '      MARIADB_PASSWORD: ${NEXTCLOUD_DB_PASSWORD:?set NEXTCLOUD_DB_PASSWORD in .env}',
      '      MARIADB_ROOT_PASSWORD: ${NEXTCLOUD_DB_ROOT_PASSWORD:?set NEXTCLOUD_DB_ROOT_PASSWORD in .env}',
      '    volumes:',
      `      - ${dataRoot}/nextcloud/db:/var/lib/mysql`,
      log,
    ].join('\n'));
  }
  if (ids.includes('dns')) {
    dataDirs.push(`${dataRoot}/pihole/etc-pihole`, `${dataRoot}/pihole/etc-dnsmasq.d`);
    envLines.push('PIHOLE_ADMIN_PASSWORD=CHANGE_ME_long_random_password');
    endpoints.push({ service: 'Pi-hole admin', url: `http://${bindHost}:${KIT_PORTS.dns.web}/admin` },
      { service: 'Pi-hole DNS', url: `${bindHost}:53 (TCP and UDP)` });
    blocks.push([
      '  pihole:',
      '    image: pihole/pihole:latest',
      '    restart: unless-stopped',
      '    environment:',
      `      TZ: ${timezone}`,
      '      FTLCONF_webserver_api_password: ${PIHOLE_ADMIN_PASSWORD:?set PIHOLE_ADMIN_PASSWORD in .env}',
      '    volumes:',
      `      - ${dataRoot}/pihole/etc-pihole:/etc/pihole`,
      `      - ${dataRoot}/pihole/etc-dnsmasq.d:/etc/dnsmasq.d`,
      '    ports:',
      `      - "${bindHost}:53:53/tcp"`,
      `      - "${bindHost}:53:53/udp"`,
      `      - "${bindHost}:${KIT_PORTS.dns.web}:80"`,
      log,
    ].join('\n'));
  }

  const compose = [
    '# Home-server kit generated by AnF — original starter compose.',
    `# Exposure: ${input.exposure} (bind ${bindHost}). AnF ran nothing.`,
    '# Check image tags and requirements against each project guide before first start.',
    'services:',
    ...blocks,
    '',
  ].join('\n');
  const envExample = [...envLines, ''].join('\n');

  const webPorts = ids.map((id) => KIT_PORTS[id].web);
  const healthChecks = endpoints
    .filter((e) => e.url.startsWith('http'))
    .map((e) => `curl -fsS --max-time 5 "${e.url}" >/dev/null && echo "reachable: ${e.service} ${e.url}" || echo "not answering yet: ${e.service} ${e.url} (check docker compose logs)"`);
  const installScript = [
    '#!/usr/bin/env bash',
    '# Home-server kit installer — generated by AnF, run only by your hand',
    '# on your own machine. Backs up before starting; never deletes data.',
    'set -euo pipefail',
    'cd "$(dirname "$0")"',
    `DATA_ROOT='${dataRoot}'`,
    `BIND_HOST='${bindHost}'`,
    'command -v docker >/dev/null || { echo "Docker is not installed; install it first, then re-run."; exit 1; }',
    'docker compose version >/dev/null || { echo "Docker Compose v2 is required."; exit 1; }',
    '[ -f docker-compose.yml ] || { echo "docker-compose.yml missing beside this script."; exit 1; }',
    '[ -f .env ] || { echo "Copy .env.example to .env, replace every CHANGE_ME, chmod 600 .env, then re-run."; exit 1; }',
    'if grep -q CHANGE_ME .env; then echo "Refusing: .env still contains CHANGE_ME placeholders."; exit 1; fi',
    `mkdir -p ${dataDirs.map((d) => `'${d}'`).join(' ')}`,
    '# --- backup-before: stop cleanly, snapshot config + databases ---',
    'if docker compose ps -q | grep -q .; then docker compose stop; fi',
    'BACKUP_DIR="$DATA_ROOT/backups/$(date +%Y%m%d-%H%M%S)"',
    'mkdir -p "$BACKUP_DIR" && chmod 700 "$BACKUP_DIR"',
    'cp docker-compose.yml .env "$BACKUP_DIR/"',
    `tar -czf "$BACKUP_DIR/config-and-databases.tgz" ${dataDirs.filter((d) => /db|etc-/.test(d)).map((d) => `'${d}'`).join(' ') || '"$DATA_ROOT"'} 2>/dev/null || { echo "Backup failed; refusing to start anything."; exit 1; }`,
    'echo "Backup written to $BACKUP_DIR (config + databases; photo/file libraries still need their own 3-2-1 copy)."',
    '# --- validate, then start ---',
    'docker compose config -q',
    'echo "Compose file validated."',
    ...(ids.includes('dns') ? ['echo "Note: DNS port 53 must be free on the bind address; a local stub resolver commonly holds it."'] : []),
    `for port in ${webPorts.join(' ')}${ids.includes('dns') ? ' 53' : ''}; do`,
    '  if command -v ss >/dev/null && ss -ltn | grep -q "$BIND_HOST:$port "; then echo "Port $port already listening; resolve the clash before starting."; exit 1; fi',
    'done',
    'docker compose pull',
    'docker compose up -d',
    'docker compose ps',
    ...healthChecks,
    'echo "Undo: docker compose down  (keeps all data folders)."',
    'echo "Never use docker compose down -v on this kit: it deletes volumes."',
    '',
  ].join('\n');

  const files: Record<string, string> = {
    'docker-compose.yml': compose,
    '.env.example': envExample,
    'install.sh': installScript,
  };
  const validation = validateInstallerKit(files, bindHost);
  const receipt = [
    `## Home-server installer kit — ${input.date}`,
    '',
    `Services: ${ids.join(', ')} · exposure: ${input.exposure} (bind ${bindHost}) · data root: ${dataRoot} · timezone: ${timezone}`,
    'Planner/generator only: AnF installed, pulled, started and connected nothing. Run install.sh only by your own hand on your own machine.',
    '',
    'Files generated:',
    ...Object.keys(files).map((name) => `- ${name} (${files[name].length} chars)`),
    '',
    'Endpoints after a successful start:',
    ...endpoints.map((e) => `- ${e.service}: ${e.url}`),
    '',
    `Structural validation: ${validation.ok ? 'PASS' : 'FAIL'}`,
    ...validation.checks.map((c) => `- [${c.ok ? 'x' : ' '}] ${c.name}`),
    '',
    'Manual steps the script cannot do for you:',
    '1. Copy .env.example to .env, replace every CHANGE_ME with a long unique password, chmod 600 .env.',
    '2. Check image tags, database requirements and volume paths against each project current install guide.',
    ...(ids.includes('dns') ? ['3. Give the server a fixed LAN address; point router DHCP DNS at it as the only DNS server; know the undo (router DNS back to automatic).'] : []),
    `${ids.includes('dns') ? '4' : '3'}. Create admin accounts with strong passwords; keep sign-in pages off the public internet (no port-forwarding).`,
    `${ids.includes('dns') ? '5' : '4'}. Restore drill before cancelling any cloud tier: restore a month of photos/files to a different device and open them.`,
    '',
    ...warnings.map((w) => `Warning: ${w}`),
    'Undo: docker compose down (data folders remain). Real-server and device proof: UNVERIFIED.',
  ].join('\n');
  files['RECEIPT.md'] = receipt + '\n';
  return { files, endpoints, warnings, validation, receipt, bindHost };
}

/**
 * Structural validation of a generated (or tampered) kit. Checks
 * the fences that matter: explicit bind on every published port,
 * no privileged containers, secrets only by required interpolation,
 * placeholder refusal, backup strictly before start, no volume
 * deletion, unique host ports.
 */
export function validateInstallerKit(
  files: Record<string, string>, bindHost: string,
) {
  const compose = files['docker-compose.yml'] ?? '';
  const script = files['install.sh'] ?? '';
  const envExample = files['.env.example'] ?? '';
  const portLines = compose.split('\n').filter((l) => /-\s+"/.test(l));
  const hostPorts = portLines.map((l) => {
    const match = l.match(/:(\d+):\d+(?:\/(?:tcp|udp))?"/);
    return match ? Number(match[1]) : NaN;
  });
  const backupAt = script.indexOf('backup-before');
  const configAt = script.indexOf('docker compose config -q');
  const upAt = script.indexOf('docker compose up -d');
  const checks = [
    { name: 'compose and install script present',
      ok: compose.includes('services:') && script.startsWith('#!/usr/bin/env bash') },
    { name: 'every published port binds the named host only',
      ok: portLines.length > 0 && portLines.every((l) => l.includes(`"${bindHost}:`)) },
    { name: 'no 0.0.0.0 bind anywhere',
      ok: !compose.includes('0.0.0.0') && !script.includes('0.0.0.0') },
    { name: 'no privileged containers',
      ok: !/privileged:\s*true/.test(compose) },
    { name: 'secrets only by required ${VAR:?} interpolation',
      ok: !/^\s*[A-Za-z_]*password:(?!\s*\$\{)/im.test(compose)
        && !compose.includes('CHANGE_ME') },
    { name: 'placeholder secrets refused by the script',
      ok: script.includes('grep -q CHANGE_ME') && envExample.includes('CHANGE_ME') },
    { name: 'script fails fast (set -euo pipefail)',
      ok: script.includes('set -euo pipefail') },
    { name: 'backup-before runs before compose validation and start',
      ok: backupAt >= 0 && configAt > backupAt && upAt > configAt },
    { name: 'compose validated before start',
      ok: configAt >= 0 && upAt > configAt },
    { name: 'no volume deletion or recursive delete in script',
      ok: !/down\s+-v|rm\s+-rf/.test(script.replace(/echo "[^"]*"/g, '')) },
    { name: 'host ports unique (DNS tcp/udp pair excepted)',
      ok: hostPorts.every((p) => Number.isInteger(p))
        && new Set(hostPorts.filter((p) => p !== 53)).size
          === hostPorts.filter((p) => p !== 53).length },
  ];
  return { ok: checks.every((c) => c.ok), checks };
}
