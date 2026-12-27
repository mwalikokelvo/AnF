/**
 * Self-host journeys panel (dashboard). Working local journeys for
 * photos, DNS filtering and file sync, plus install guidance with
 * honest costs. Everything stays in this install's local storage;
 * AnF installs nothing and connects to no server.
 */
import { h } from '../views/dom';
import {
  HARDWARE_TIERS, HOST_SERVICES, SELF_HOST_LIMITS, addDomain,
  backupCheck, dedupePhotos, dnsStats, exportDnsLists, hostProgress,
  journeysReceipt, parseFileManifest, parsePhotoManifest, photoStoragePlan,
  photoTimeline, powerCost, sanitizeHostState, searchPhotos, setHostStatus,
  shareDraft, syncPlan, tierFit,
  type DnsLists, type HostState, type HostStatus,
} from './self-host-journeys';

const STORAGE_KEY = 'anf-self-host-journeys-v1';

function localDate(): string {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0')].join('-');
}

interface Saved { host: HostState; dns: DnsLists }
function load(): Saved {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    return {
      host: sanitizeHostState(raw?.host),
      dns: {
        block: Array.isArray(raw?.dns?.block) ? raw.dns.block.filter((x: unknown) => typeof x === 'string') : ['ads.example-tracker.com'],
        allow: Array.isArray(raw?.dns?.allow) ? raw.dns.allow.filter((x: unknown) => typeof x === 'string') : [],
      },
    };
  } catch {
    return { host: sanitizeHostState(null),
      dns: { block: ['ads.example-tracker.com'], allow: [] } };
  }
}

const SAMPLE_PHOTOS = [
  'IMG_0001.jpg,4.2,2026-12-20,Family,aaa111',
  'IMG_0002.jpg,3.8,2026-12-20,Family,bbb222',
  'IMG_0001-copy.jpg,4.2,2026-12-21,Family,aaa111',
  'VID_0010.mp4,180,2026-11-02,Trips,ccc333',
].join('\n');
const SAMPLE_LOCAL = [
  'notes/todo.md,0.01,h1,2026-12-26',
  'docs/plan.md,0.05,h2new,2026-12-26',
  'photos/cat.jpg,3.1,h3,2026-12-20',
].join('\n');
const SAMPLE_REMOTE = [
  'notes/todo.md,0.01,h1,2026-12-25',
  'docs/plan.md,0.05,h2old,2026-12-24',
  'shared/readme.md,0.02,h4,2026-12-23',
].join('\n');

export function createSelfHostPanel(
  save: (md: string) => Promise<void>,
  notify: (t: string) => void,
) {
  const saved = load();
  let state = saved.host;
  let dns = saved.dns;
  const status = h('p', { role: 'status', class: 'hint' });
  const progress = h('p', { class: 'hint self-host-progress' });
  const out = h('pre', { class: 'review-output self-host-output', hidden: true });
  const boxes = new Map<string, HTMLInputElement>();
  const skipButtons = new Map<string, HTMLButtonElement>();
  const extra: string[] = [];

  const persist = () => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ host: state, dns })); }
    catch { /* stays in memory */ }
  };
  const render = (note: string) => {
    const p = hostProgress(state);
    progress.textContent = `Done ${p.done}/${p.total} · skipped ${p.skipped} · pending ${p.pending}` +
      (p.next ? ` · next: ${p.next.name}` : ' · no pending services — keep updates and backups monthly');
    out.textContent = journeysReceipt(state, localDate(), extra);
    out.hidden = false;
    status.textContent = note;
    for (const service of HOST_SERVICES) {
      const box = boxes.get(service.id);
      if (box) box.checked = state[service.id] === 'done';
      const skip = skipButtons.get(service.id);
      if (skip) skip.textContent = state[service.id] === 'skipped' ? 'Un-skip' : 'Skip for now';
    }
  };
  const apply = (id: string, next: HostStatus) => {
    const r = setHostStatus(state, id, next);
    state = r.state; persist(); render(r.reason);
  };

  const serviceNodes = HOST_SERVICES.map((service, i) => {
    const box = h('input', { type: 'checkbox', 'aria-label': `Done: ${service.name}`,
      onchange: () => apply(service.id, box.checked ? 'done' : 'pending') }) as HTMLInputElement;
    boxes.set(service.id, box);
    const skip = h('button', { text: state[service.id] === 'skipped' ? 'Un-skip' : 'Skip for now',
      type: 'button',
      onclick: () => apply(service.id, state[service.id] === 'skipped' ? 'pending' : 'skipped') }) as HTMLButtonElement;
    skipButtons.set(service.id, skip);
    return h('div', { class: 'self-host-service' },
      h('h3', {}, box, ` ${i + 1}. ${service.name}`),
      h('p', { class: 'hint', text: service.replaces }),
      h('p', { class: 'hint', text: service.does }),
      h('p', { class: 'hint', text: service.beforeYouStart }),
      h('p', { class: 'hint', text: service.limit }),
      h('details', {}, h('summary', { text: 'Install steps + undo (your hands, your machine)' }),
        ...service.installSteps.map((s, n) => h('p', { class: 'hint', text: `${n + 1}. ${s}` })),
        h('p', { class: 'hint', text: service.undo })),
      skip);
  });

  /* --- install planner --- */
  const tierSel = h('select', { 'aria-label': 'Hardware tier' },
    ...HARDWARE_TIERS.map((t) => h('option', { value: t.id, text: `${t.name} — ${t.ramGb}GB RAM, ~${t.idleWatts}W idle` }))) as HTMLSelectElement;
  const rateIn = h('input', { type: 'number', value: '0.20', step: '0.01', min: '0',
    'aria-label': 'Electricity rate per kWh' }) as HTMLInputElement;
  const planOut = h('p', { class: 'hint self-host-plan' });
  const runPlan = () => {
    const tier = HARDWARE_TIERS.find((t) => t.id === tierSel.value) ?? HARDWARE_TIERS[0];
    const fit = tierFit(tier.id);
    const cost = powerCost(tier.idleWatts, Number(rateIn.value) || 0);
    planOut.textContent = `${tier.name}: ${tier.note} Comfortable: ${fit.fits.join(', ') || 'none'}` +
      (fit.tight.length ? `; tight: ${fit.tight.join(', ')}` : '') +
      `. Power at ${tier.idleWatts}W idle: ${cost.kwhPerMonth.toFixed(1)} kWh/month, ` +
      `about ${cost.costPerMonth.toFixed(2)}/month, ${cost.costPerYear.toFixed(2)}/year at your rate. ` +
      'Drive, backup copy and your time are extra — software is the only free part.';
    extra.length = 0;
    extra.push(`Install plan: ${planOut.textContent}`);
    render('Install plan updated in the receipt below.');
  };

  /* --- photo journey --- */
  const photoIn = h('textarea', { rows: '5', 'aria-label': 'Photo manifest, one per line: name,sizeMB,date,album,hash' },
    SAMPLE_PHOTOS) as HTMLTextAreaElement;
  const photoSearch = h('input', { type: 'search', placeholder: 'Search name, album, or 2026-12',
    'aria-label': 'Search photos' }) as HTMLInputElement;
  const photoOut = h('pre', { class: 'review-output self-host-photos', hidden: true });
  const runPhotos = () => {
    const { items, errors } = parsePhotoManifest(photoIn.value);
    const { kept, duplicates } = dedupePhotos(items);
    const found = searchPhotos(kept, photoSearch.value);
    const plan = photoStoragePlan(kept, 20, 3);
    const backup = backupCheck(1, 1, false);
    photoOut.hidden = false;
    photoOut.textContent = [
      `Catalog: ${kept.length} photos kept, ${duplicates.length} duplicates found` +
        (duplicates.length ? ` (${duplicates.map((d) => d.name).join(', ')})` : ''),
      `Search "${photoSearch.value || 'all'}": ${found.length} match`,
      `Timeline: ${photoTimeline(kept).map((t) => `${t.month} ×${t.count}`).join(' · ') || 'empty'}`,
      `Albums: ${plan.albums.join(', ') || 'none'}`,
      `Library ${plan.libraryGb.toFixed(2)} GB; drive to buy for 3 years at 20 GB/year growth + headroom: ${plan.neededGb} GB`,
      `3-2-1 backup check with one copy on one drive, none off-site: FAILING (${backup.missing.join(', ')}) — a home server alone is not a backup.`,
      'Restore drill: restore one month to a different device and open the files before cancelling any cloud tier.',
      ...errors.map((e) => `Skipped ${e}`),
    ].join('\n');
    render('Photo journey run — catalog stays in this install.');
  };

  /* --- DNS journey --- */
  const dnsIn = h('input', { type: 'text', placeholder: 'domain to block or allow',
    'aria-label': 'Domain to block or allow' }) as HTMLInputElement;
  const dnsTest = h('input', { type: 'text', value: 'ads.example-tracker.com',
    'aria-label': 'Hostname to test' }) as HTMLInputElement;
  const dnsOut = h('pre', { class: 'review-output self-host-dns', hidden: true });
  const runDns = (note: string) => {
    const stats = dnsStats(dns, [dnsTest.value, 'news.example.com', 'video.example.com']);
    dnsOut.hidden = false;
    dnsOut.textContent = [
      `Block list: ${dns.block.join(', ') || 'empty'}`,
      `Allow list: ${dns.allow.join(', ') || 'empty'}`,
      ...stats.verdicts.map((v) => `${v.host}: ${v.verdict} — ${v.reason}`),
      `Test batch: ${stats.blocked}/${stats.total} blocked.`,
      'AnF filtered nothing on your network — this is the match engine and list you would import into your own Pi-hole.',
    ].join('\n');
    render(note);
  };
  const addDns = (kind: 'block' | 'allow') => {
    const r = addDomain(dns, dnsIn.value, kind);
    if (r.ok) { dns = r.lists; persist(); dnsIn.value = ''; }
    runDns(r.reason);
  };

  /* --- file sync journey --- */
  const localIn = h('textarea', { rows: '4', 'aria-label': 'Local file manifest' }, SAMPLE_LOCAL) as HTMLTextAreaElement;
  const remoteIn = h('textarea', { rows: '4', 'aria-label': 'Server file manifest' }, SAMPLE_REMOTE) as HTMLTextAreaElement;
  const fileOut = h('pre', { class: 'review-output self-host-files', hidden: true });
  const runFiles = () => {
    const local = parseFileManifest(localIn.value);
    const remote = parseFileManifest(remoteIn.value);
    const plan = syncPlan(local.items, remote.items, { 'docs/plan.md': 'h2old' });
    const share = shareDraft('docs/plan.md', 7, false);
    fileOut.hidden = false;
    fileOut.textContent = [
      ...plan.map((p) => `${p.action}: ${p.path} — ${p.reason}`),
      `Share draft: ${share.path}, expires ${share.expiryDays} days, password ${share.password ? 'yes' : 'no'}.`,
      ...share.warnings,
      'Sync is not backup: deletions and ransomware sync too. Version history plus a separate backup copy still required.',
      ...[...local.errors, ...remote.errors].map((e) => `Skipped ${e}`),
    ].join('\n');
    render('File sync plan computed — nothing was synced or published.');
  };

  const saveBtn = h('button', { text: 'Save receipt to today’s log', type: 'button', onclick: () => {
    render('Receipt shown below.');
    void save('\n\n' + out.textContent).then(() => notify('Self-host journeys receipt saved to today’s log.'))
      .catch((e) => { status.textContent = String(e); });
  } });
  const reset = h('button', { text: 'Reset all ticks', type: 'button', onclick: () => {
    state = sanitizeHostState(null); persist();
    render('Ticks reset. Nothing was uninstalled — only this checklist.');
  } });

  const panel = h('details', { class: 'dashboard-task-drawer review-panel self-host-panel' },
    h('summary', { text: 'Self-host journeys — your photos, DNS, and files on your own hardware' }),
    h('p', { class: 'hint self-host-limits', text: SELF_HOST_LIMITS }),
    progress,
    ...serviceNodes,
    h('h3', { text: 'Install planner — honest hardware and power costs' }),
    h('div', { class: 'row' }, tierSel, rateIn,
      h('button', { text: 'Plan install', type: 'button', onclick: runPlan })),
    planOut,
    h('h3', { text: 'Photo library journey (Immich pattern, local catalog)' }),
    h('p', { class: 'hint', text: 'One line per photo: name,sizeMB,YYYY-MM-DD,album,hash. Dedupe, timeline, search, drive sizing, 3-2-1 check.' }),
    photoIn,
    h('div', { class: 'row' }, photoSearch,
      h('button', { text: 'Run photo journey', type: 'button', onclick: runPhotos })),
    photoOut,
    h('h3', { text: 'DNS filtering journey (Pi-hole pattern, match engine + lists)' }),
    h('div', { class: 'row' }, dnsIn,
      h('button', { text: 'Block domain', type: 'button', onclick: () => addDns('block') }),
      h('button', { text: 'Allow domain', type: 'button', onclick: () => addDns('allow') })),
    h('div', { class: 'row' }, dnsTest,
      h('button', { text: 'Test hostname', type: 'button', onclick: () => runDns('Hostname tested against your lists.') }),
      h('button', { text: 'Export lists', type: 'button', onclick: () => {
        dnsOut.hidden = false; dnsOut.textContent = exportDnsLists(dns);
        render('Lists exported below — import into your own filter.');
      } })),
    dnsOut,
    h('h3', { text: 'File sync journey (Nextcloud pattern, diff + conflicts + share draft)' }),
    h('p', { class: 'hint', text: 'Local manifest, then server manifest: path,sizeMB,hash,YYYY-MM-DD per line.' }),
    localIn, remoteIn,
    h('div', { class: 'row' },
      h('button', { text: 'Plan sync', type: 'button', onclick: runFiles })),
    fileOut,
    h('div', { class: 'row' }, saveBtn, reset),
    status, out);
  render('Tick each service only after it is running and you have tested a restore or an undo.');
  return panel;
}
