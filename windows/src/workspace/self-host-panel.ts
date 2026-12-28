/**
 * Self-host journeys panel (dashboard). Working local journeys for
 * photos, DNS filtering and file sync, plus install guidance with
 * honest costs. Everything stays in this install's local storage;
 * AnF installs nothing and connects to no server.
 */
import { h } from '../views/dom';
import {
  HARDWARE_TIERS, HOST_SERVICES, SELF_HOST_LIMITS, addDomain,
  backupCheck, backupQueue, breakEvenPlan, countExchange, dedupePhotos,
  dnsStats, exportDnsLists, hostProgress, journeysReceipt, mediaKinds,
  memoriesOnThisDay, migrationPlan, parseBaseHashes, parseFileManifest,
  parsePhotoManifest, photoStoragePlan, photoTimeline, powerCost,
  queryLogStats, resolveConflict, sanitizeDnsLists, sanitizeHostState,
  homeServerKitPlan, installerKit, isPrivateLanIp,
  searchPhotos, setHostStatus, shareDraft, syncPlanChecked, tierFit,
  versionTrashPlan,
  type DnsLists, type HostState, type HostStatus, type KitServiceId,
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
    const dns = sanitizeDnsLists(raw?.dns);
    return { host: sanitizeHostState(raw?.host),
      dns: raw?.dns ? dns : { block: ['ads.example-tracker.com'], allow: [] } };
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
  'IMG_2019.jpg,3.0,2019-12-27,Family,ddd444',
].join('\n');
const SAMPLE_LOCAL = [
  'notes/todo.md,0.01,h1,2026-12-26',
  'docs/plan.md,0.05,h2new,2026-12-26',
  'photos/cat.jpg,3.1,h3,2026-12-20',
  'shared/report.md,0.02,h6local,2026-12-26',
].join('\n');
const SAMPLE_REMOTE = [
  'notes/todo.md,0.01,h1,2026-12-25',
  'docs/plan.md,0.05,h2old,2026-12-24',
  'shared/readme.md,0.02,h4,2026-12-23',
  'shared/report.md,0.02,h6remote,2026-12-26',
].join('\n');
const SAMPLE_BASE = [
  'notes/todo.md,h1',
  'docs/plan.md,h2old',
  'shared/report.md,h6base',
].join('\n');
const SAMPLE_QUERY_LOG = [
  'phone,ads.example-tracker.com',
  'phone,news.example.com',
  'tablet,ads.example-tracker.com',
  'smart-tv,ads.example-tracker.com',
  'smart-tv,video.example.com',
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
  const extra = new Map<string, string>();
  const noteExtra = (key: string, text: string) => { extra.set(key, text); };

  const persist = () => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ host: state, dns })); }
    catch { /* stays in memory */ }
  };
  const render = (note: string) => {
    const p = hostProgress(state);
    progress.textContent = `Done ${p.done}/${p.total} · skipped ${p.skipped} · pending ${p.pending}` +
      (p.next ? ` · next: ${p.next.name}` : ' · no pending services — keep updates and backups monthly');
    out.textContent = journeysReceipt(state, localDate(), [...extra.values()]);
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

  const num = (label: string, value: string, step = '1') =>
    h('input', { type: 'number', value, step, min: '0', 'aria-label': label }) as HTMLInputElement;

  /* --- install planner --- */
  const tierSel = h('select', { 'aria-label': 'Hardware tier' },
    ...HARDWARE_TIERS.map((t) => h('option', { value: t.id, text: `${t.name} — ${t.ramGb}GB RAM, ~${t.idleWatts}W idle` }))) as HTMLSelectElement;
  tierSel.value = 'mini-pc'; // trio-capable default; smaller tiers warn honestly
  const rateIn = num('Electricity rate per kWh', '0.20', '0.01');
  const hardwareIn = num('Hardware cost you would pay', '150');
  const subIn = num('Current cloud subscription per month', '9.99', '0.01');
  const planOut = h('p', { class: 'hint self-host-plan' });
  const runPlan = () => {
    const tier = HARDWARE_TIERS.find((t) => t.id === tierSel.value) ?? HARDWARE_TIERS[0];
    const fit = tierFit(tier.id);
    const cost = powerCost(tier.idleWatts, Number(rateIn.value) || 0);
    const even = breakEvenPlan(Number(hardwareIn.value) || 0,
      Number(subIn.value) || 0, cost.costPerMonth);
    planOut.textContent = `${tier.name}: ${tier.note} Comfortable: ${fit.fits.join(', ') || 'none'}` +
      (fit.tight.length ? `; tight: ${fit.tight.join(', ')}` : '') +
      `. Power at ${tier.idleWatts}W idle: ${cost.kwhPerMonth.toFixed(1)} kWh/month, ` +
      `about ${cost.costPerMonth.toFixed(2)}/month, ${cost.costPerYear.toFixed(2)}/year at your rate. ` +
      `Against a ${Number(subIn.value) || 0}/month subscription: ${even.verdict} ` +
      'Drive, backup copy and your time are extra — software is the only free part.';
    noteExtra('plan', `Install plan: ${planOut.textContent}`);
    render('Install plan updated in the receipt below.');
  };


  /* --- home-server kit planner + installer generator --- */
  const kitBoxes = new Map<KitServiceId, HTMLInputElement>();
  const kitBoxRow = h('div', { class: 'row' },
    ...HOST_SERVICES.map((service) => {
      const box = h('input', { type: 'checkbox', checked: true,
        'aria-label': `Include ${service.name} in kit` }) as HTMLInputElement;
      kitBoxes.set(service.id as KitServiceId, box);
      return h('label', {}, box, ` ${service.name.split(' — ')[0]}`);
    }));
  const kitServices = (): KitServiceId[] =>
    [...kitBoxes.entries()].filter(([, box]) => box.checked).map(([id]) => id);
  const driveTbIn = num('Drive size TB', '2', '0.5');
  const driveCostIn = num('Drive cost', '80');
  const backupDriveIn = num('Backup drive cost', '80');
  const extrasIn = num('Extras cost cables case UPS', '20');
  const libraryIn = num('Library size GB today', '500');
  const kitGrowthIn = num('Library growth GB per year', '100');
  const kitYearsIn = num('Years to plan', '3');
  const reserveIn = num('Replacement reserve per year', '30');
  const kitOut = h('pre', { class: 'review-output self-host-kit', hidden: true });
  const money = (v: number) => `$${v.toFixed(2)}`;
  const runKit = () => {
    try {
      const plan = homeServerKitPlan({
        services: kitServices(), tierId: tierSel.value,
        hardwareCost: Number(hardwareIn.value) || 0,
        driveTb: Number(driveTbIn.value) || 0,
        driveCost: Number(driveCostIn.value) || 0,
        backupDriveCost: Number(backupDriveIn.value) || 0,
        extrasCost: Number(extrasIn.value) || 0,
        electricityRatePerKwh: Number(rateIn.value) || 0,
        cloudMonthly: Number(subIn.value) || 0,
        libraryGb: Number(libraryIn.value) || 0,
        growthGbPerYear: Number(kitGrowthIn.value) || 0,
        years: Number(kitYearsIn.value) || 0,
        replacementReservePerYear: Number(reserveIn.value) || 0,
      });
      kitOut.hidden = false;
      kitOut.textContent = [
        `Kit planner (labelled planner — nothing bought or installed): ${plan.services.join(' + ')} on ${plan.tier}.`,
        `RAM: needs about ${plan.ramNeededGb} GB together incl. OS headroom; tier has ${plan.tierRamGb} GB — ${plan.ramFits ? 'fits' : 'DOES NOT FIT together'}.`,
        `Drive: about ${plan.usableGb} GB usable vs about ${plan.neededGb} GB needed over ${plan.years} years — ${plan.driveFits ? 'fits' : 'TOO SMALL'}${plan.yearsUntilFull !== null ? `; full in about ${plan.yearsUntilFull.toFixed(1)} years at this growth` : ''}.`,
        `Upfront ${money(plan.upfront)} (hardware + drive + backup drive + extras); running ${money(plan.runningPerMonth)}/month (power at ${plan.idleWatts}W idle + replacement reserve).`,
        ...plan.horizons.map((hz) => `${hz.years}-year total: home ${money(hz.home)} vs cloud ${money(hz.cloud)} at ${money(plan.cloudMonthly)}/month.`),
        `Break-even vs the $9.99/month 2 TB baseline (or your override): ${plan.breakEvenVerdict}`,
        ...plan.warnings.map((w) => `Warning: ${w}`),
      ].join('\n');
      noteExtra('kit', `Home-server kit plan: ${plan.services.join('+')} on ${plan.tier}, upfront ${money(plan.upfront)}, running ${money(plan.runningPerMonth)}/month, RAM ${plan.ramFits ? 'fits' : 'does not fit'}, drive ${plan.driveFits ? 'fits' : 'too small'}, break-even ${plan.breakEvenMonths === null ? 'never on money alone' : `about ${plan.breakEvenMonths} months`}. Planner only.`);
      render('Kit plan updated — planner only, nothing bought or installed.');
    } catch (e) {
      kitOut.hidden = false;
      kitOut.textContent = `Kit plan refused: ${e instanceof Error ? e.message : String(e)}`;
      render('Kit plan refused — fix the inputs named above.');
    }
  };

  const exposureSel = h('select', { 'aria-label': 'Installer exposure' },
    h('option', { value: 'loopback', text: 'Loopback only (127.0.0.1, this machine)' }),
    h('option', { value: 'lan', text: 'LAN (one private address you name)' })) as HTMLSelectElement;
  const lanIpIn = h('input', { type: 'text', placeholder: '192.168.1.50',
    'aria-label': 'Server private LAN address' }) as HTMLInputElement;
  const dataRootIn = h('input', { type: 'text', value: '/srv/anf-home',
    'aria-label': 'Data root folder on the server' }) as HTMLInputElement;
  const timezoneIn = h('input', { type: 'text', value: 'UTC',
    'aria-label': 'Server timezone' }) as HTMLInputElement;
  const backupConfirmIn = h('input', { type: 'checkbox',
    'aria-label': 'Separate backup copy exists or fresh empty machine' }) as HTMLInputElement;
  const installerOut = h('pre', { class: 'review-output self-host-installer', hidden: true });
  let lastKitFiles: Record<string, string> | null = null;
  const downloadButtons = new Map<string, HTMLButtonElement>();
  const downloadRow = h('div', { class: 'row' },
    ...['docker-compose.yml', '.env.example', 'install.sh', 'RECEIPT.md'].map((name) => {
      const btn = h('button', { text: `Download ${name}`, type: 'button', disabled: true,
        onclick: () => {
          const content = lastKitFiles?.[name];
          if (!content) return;
          const url = URL.createObjectURL(new Blob([content], { type: 'text/plain' }));
          const a = document.createElement('a');
          a.href = url; a.download = name; a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        } }) as HTMLButtonElement;
      downloadButtons.set(name, btn);
      return btn;
    }));
  const runInstaller = () => {
    try {
      if (exposureSel.value === 'lan' && !isPrivateLanIp(lanIpIn.value)) {
        throw new Error('LAN exposure needs a private LAN address (10.x, 172.16-31.x or 192.168.x)');
      }
      const kit = installerKit({
        services: kitServices(),
        exposure: exposureSel.value as 'loopback' | 'lan',
        lanIp: lanIpIn.value, dataRoot: dataRootIn.value,
        timezone: timezoneIn.value, backupConfirmed: backupConfirmIn.checked,
        date: localDate(),
      });
      lastKitFiles = kit.files;
      for (const btn of downloadButtons.values()) btn.disabled = false;
      installerOut.hidden = false;
      installerOut.textContent = kit.receipt + '\n\n--- docker-compose.yml ---\n'
        + kit.files['docker-compose.yml'] + '\n--- install.sh ---\n' + kit.files['install.sh'];
      noteExtra('installer', `Installer kit generated (${kitServices().join('+')}, ${exposureSel.value}, bind ${kit.bindHost}): structural validation ${kit.validation.ok ? 'PASS' : 'FAIL'}; files downloaded by hand only; AnF ran nothing; real-server proof UNVERIFIED.`);
      render(kit.validation.ok
        ? 'Installer kit generated and structurally validated — download the files; AnF ran nothing.'
        : 'Installer kit generated but validation FAILED — do not use it.');
    } catch (e) {
      lastKitFiles = null;
      for (const btn of downloadButtons.values()) btn.disabled = true;
      installerOut.hidden = false;
      installerOut.textContent = `Installer refused: ${e instanceof Error ? e.message : String(e)}`;
      render('Installer refused — fix the inputs named above.');
    }
  };

  /* --- photo journey --- */
  const photoIn = h('textarea', { rows: '5', 'aria-label': 'Photo manifest, one per line: name,sizeMB,date,album,hash' },
    SAMPLE_PHOTOS) as HTMLTextAreaElement;
  const photoSearch = h('input', { type: 'search', placeholder: 'Search name, album, or 2026-12',
    'aria-label': 'Search photos' }) as HTMLInputElement;
  const growthIn = num('Photo growth GB per year', '20');
  const yearsIn = num('Years to size the drive for', '3');
  const copiesIn = num('Backup copies you actually have', '1');
  const mediaIn = num('Kinds of backup media', '1');
  const offsiteIn = h('input', { type: 'checkbox', 'aria-label': 'One backup copy off-site' }) as HTMLInputElement;
  const onServerIn = h('input', { type: 'text', value: 'aaa111',
    'aria-label': 'Hashes already confirmed on your server, comma separated' }) as HTMLInputElement;
  const photoOut = h('pre', { class: 'review-output self-host-photos', hidden: true });
  const runPhotos = () => {
    const { items, errors } = parsePhotoManifest(photoIn.value);
    const { kept, duplicates } = dedupePhotos(items);
    const found = searchPhotos(kept, photoSearch.value);
    const growth = Number(growthIn.value) || 0;
    const years = Number(yearsIn.value) || 0;
    const plan = photoStoragePlan(kept, growth, years);
    const backup = backupCheck(Number(copiesIn.value) || 0,
      Number(mediaIn.value) || 0, offsiteIn.checked);
    const queue = backupQueue(items, onServerIn.value.split(','));
    const kinds = mediaKinds(items);
    const today = localDate().slice(5);
    const memories = memoriesOnThisDay(items, today);
    photoOut.hidden = false;
    photoOut.textContent = [
      `Catalog: ${kept.length} items kept (${kinds.photos} photos, ${kinds.videos} videos, ${kinds.videoMb.toFixed(0)} MB of video), ${duplicates.length} duplicates found` +
        (duplicates.length ? ` (${duplicates.map((d) => d.name).join(', ')})` : ''),
      `Search "${photoSearch.value || 'all'}": ${found.length} match`,
      `Timeline: ${photoTimeline(kept).map((t) => `${t.month} ×${t.count}`).join(' · ') || 'empty'}`,
      `Albums: ${plan.albums.join(', ') || 'none'}`,
      `On this day (${today}): ${memories.length ? memories.map((m) => `${m.name} (${m.date})`).join(', ') : 'nothing in this catalog'}`,
      `Backup queue: ${queue.confirmed} confirmed on your server, ${queue.pending} still to back up (${queue.pendingMb.toFixed(1)} MB${queue.pendingNames.length ? `: ${queue.pendingNames.join(', ')}` : ''}). Could free ${queue.freeableMb.toFixed(1)} MB on the phone. ${queue.fence}`,
      `Library ${plan.libraryGb.toFixed(2)} GB; drive to buy for ${years} years at ${growth} GB/year growth + headroom: ${plan.neededGb} GB`,
      backup.ok
        ? '3-2-1 backup check: PASSING on the numbers you entered — still prove it with a restore drill.'
        : `3-2-1 backup check: FAILING (${backup.missing.join(', ')}) — a home server alone is not a backup.`,
      'Restore drill: restore one month to a different device and open the files before cancelling any cloud tier.',
      ...errors.map((e) => `Skipped ${e}`),
    ].join('\n');
    noteExtra('photos', `Photo journey: ${kept.length} kept, ${duplicates.length} duplicates, ` +
      `${queue.pending} pending backup, drive ${plan.neededGb} GB, 3-2-1 ${backup.ok ? 'passing' : 'failing (' + backup.missing.join(', ') + ')'}.`);
    render('Photo journey run — catalog stays in this install.');
  };

  /* --- DNS journey --- */
  const dnsIn = h('input', { type: 'text', placeholder: 'domain to block or allow',
    'aria-label': 'Domain to block or allow' }) as HTMLInputElement;
  const dnsTest = h('input', { type: 'text', value: 'ads.example-tracker.com',
    'aria-label': 'Hostname to test' }) as HTMLInputElement;
  const queryIn = h('textarea', { rows: '5', 'aria-label': 'Query log rehearsal, one device,domain per line' },
    SAMPLE_QUERY_LOG) as HTMLTextAreaElement;
  const exemptIn = h('input', { type: 'text', placeholder: 'exempt devices, comma separated',
    'aria-label': 'Devices exempt from filtering' }) as HTMLInputElement;
  const dnsOut = h('pre', { class: 'review-output self-host-dns', hidden: true });
  const runDns = (note: string) => {
    const stats = dnsStats(dns, [dnsTest.value]);
    const log = queryLogStats(dns, queryIn.value, exemptIn.value.split(','));
    dnsOut.hidden = false;
    dnsOut.textContent = [
      `Block list: ${dns.block.join(', ') || 'empty'}`,
      `Allow list: ${dns.allow.join(', ') || 'empty'}`,
      ...stats.verdicts.map((v) => `${v.host}: ${v.verdict} — ${v.reason}`),
      'Query log rehearsal by device:',
      ...log.devices.map((d) =>
        `  ${d.device}: ${d.blocked}/${d.total} blocked, ${d.allowed} allowed${d.invalid ? `, ${d.invalid} invalid` : ''}`),
      `Top blocked: ${log.topBlocked.map((t) => `${t.domain} ×${t.count}`).join(', ') || 'none'}`,
      log.fence,
      'AnF filtered nothing on your network — this is the match engine and list you would import into your own Pi-hole.',
      ...log.errors.map((e) => `Skipped ${e}`),
    ].join('\n');
    noteExtra('dns', `DNS journey: block ${dns.block.length}, allow ${dns.allow.length}; ` +
      log.devices.map((d) => `${d.device} ${d.blocked}/${d.total} blocked`).join(', ') + '.');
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
  const baseIn = h('textarea', { rows: '3', 'aria-label': 'Last synced base hashes, path,hash per line' }, SAMPLE_BASE) as HTMLTextAreaElement;
  const sharePathIn = h('input', { type: 'text', value: 'docs/plan.md',
    'aria-label': 'File or folder to share' }) as HTMLInputElement;
  const shareDaysIn = num('Share link expiry days', '7');
  const sharePwIn = h('input', { type: 'checkbox', 'aria-label': 'Share link has a password' }) as HTMLInputElement;
  const sharePermSel = h('select', { 'aria-label': 'Share permission' },
    h('option', { value: 'read', text: 'Read only' }),
    h('option', { value: 'upload', text: 'Upload' })) as HTMLSelectElement;
  const shareLimitIn = num('Share download limit, 0 for none', '0');
  const versionsIn = num('File versions kept', '5');
  const changedIn = num('Percent of library changed per month', '5');
  const trashIn = num('Trash bin GB', '2', '0.1');
  const fileOut = h('pre', { class: 'review-output self-host-files', hidden: true });
  const conflictBox = h('div', { class: 'self-host-conflicts' });
  const runFiles = () => {
    const local = parseFileManifest(localIn.value);
    const remote = parseFileManifest(remoteIn.value);
    const { base, errors: baseErrors } = parseBaseHashes(baseIn.value);
    const manifestErrors = [...local.errors, ...remote.errors, ...baseErrors];
    const checked = syncPlanChecked(local.items, remote.items, base, manifestErrors);
    const plan = checked.plan;
    let shareLine: string;
    try {
      const share = shareDraft(sharePathIn.value, Number(shareDaysIn.value) || 0,
        sharePwIn.checked, sharePermSel.value as 'read' | 'upload',
        Number(shareLimitIn.value) || 0);
      shareLine = [`Share draft: ${share.path}, ${share.permission}, expires ${share.expiryDays} days, ` +
        `password ${share.password ? 'yes' : 'no'}, download limit ${share.downloadLimit || 'none'}.`,
        ...share.warnings].join('\n');
    } catch (e) {
      shareLine = `Share draft refused: ${e instanceof Error ? e.message : String(e)}`;
    }
    const libraryGb = remote.items.reduce((sum, f) => sum + f.sizeMb, 0) / 1024;
    const overhead = versionTrashPlan(libraryGb, Number(versionsIn.value) || 0,
      Number(changedIn.value) || 0, Number(trashIn.value) || 0);
    fileOut.hidden = false;
    fileOut.textContent = [
      ...(checked.ok ? plan.map((p) => `${p.action}: ${p.path} — ${p.reason}`) : [checked.reason]),
      ...(checked.ok ? [shareLine] : []),
      ...(checked.ok ? [`Versions + trash overhead: about ${overhead.versionGb.toFixed(2)} GB of versions and ` +
        `${overhead.trashGb.toFixed(2)} GB of trash on top of ${libraryGb.toFixed(2)} GB — ` +
        `budget ${overhead.totalGb.toFixed(2)} GB. ${overhead.note}`] : []),
      'Sync is not backup: deletions and ransomware sync too. Version history plus a separate backup copy still required.',
      ...manifestErrors.map((e) => `Skipped ${e}`),
    ].join('\n');
    conflictBox.replaceChildren();
    for (const p of plan.filter((x) => x.action === 'conflict')) {
      const row = h('div', { class: 'row' }, h('span', { text: `Conflict: ${p.path}` }));
      for (const choice of ['keep-local', 'keep-remote', 'keep-both'] as const) {
        row.append(h('button', { text: choice, type: 'button',
          'aria-label': `${choice} for ${p.path}`,
          onclick: () => {
            const r = resolveConflict(p.path, choice);
            fileOut.textContent += `\nResolved ${r.path} (${r.choice}): ${r.text}`;
            noteExtra(`conflict:${p.path}`, `Conflict ${p.path}: ${r.choice} — ${r.text}`);
            render(`Conflict choice recorded for ${p.path}. Nothing was synced.`);
          } }));
      }
      conflictBox.append(row);
    }
    noteExtra('files', checked.ok
      ? 'File sync plan: ' + plan.map((p) => `${p.action} ${p.path}`).join('; ') + '.'
      : `File sync plan refused: ${checked.reason}`);
    render(checked.ok
      ? 'File sync plan computed — nothing was synced or published.'
      : 'Sync plan refused — fix the skipped manifest lines first.');
  };

  /* --- calendar / contacts / notes migration --- */
  const exchangeIn = h('textarea', { rows: '4',
    'aria-label': 'Paste exported calendar or contacts text to count records' },
    'BEGIN:VCALENDAR\nBEGIN:VEVENT\nSUMMARY:Example\nEND:VEVENT\nEND:VCALENDAR') as HTMLTextAreaElement;
  const exchangeOut = h('pre', { class: 'review-output self-host-exchange', hidden: true });
  const runExchange = (kind: 'calendar' | 'contacts' | 'notes') => {
    const counts = countExchange(exchangeIn.value);
    const plan = migrationPlan(kind);
    exchangeOut.hidden = false;
    exchangeOut.textContent = [
      `Counted in the pasted export: ${counts.events} events, ${counts.tasks} tasks, ${counts.contacts} contacts. Contents were counted, not stored.`,
      ...plan.steps.map((s, n) => `${n + 1}. ${s}`),
      plan.fence,
    ].join('\n');
    noteExtra('exchange', `Migration (${kind}): ${counts.events} events, ${counts.tasks} tasks, ${counts.contacts} contacts counted.`);
    render(`${kind} migration plan shown — nothing was imported.`);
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
    h('h3', { text: 'Install planner — honest hardware, power and break-even costs' }),
    h('div', { class: 'row' }, tierSel, rateIn, hardwareIn, subIn,
      h('button', { text: 'Plan install', type: 'button', onclick: runPlan })),
    planOut,
    h('h3', { text: 'Home-server kit planner — Immich + Pi-hole + Nextcloud trio vs $9.99/month 2 TB' }),
    h('p', { class: 'hint', text: 'Planner only: whole-kit RAM summed, drive sized with growth, upfront + power + replacement reserve vs the cloud baseline. Tick the services, reuse the tier/rate/hardware/subscription above, then plan the kit.' }),
    kitBoxRow,
    h('div', { class: 'row' }, driveTbIn, driveCostIn, backupDriveIn, extrasIn,
      libraryIn, kitGrowthIn, kitYearsIn, reserveIn,
      h('button', { text: 'Plan kit', type: 'button', onclick: runKit })),
    kitOut,
    h('h3', { text: 'Installer kit generator — compose + backup-before script + receipt' }),
    h('p', { class: 'hint', text: 'Generator only: AnF writes text files for your hand on your machine — it installs, pulls and connects nothing. Loopback binds 127.0.0.1; LAN binds one private address you name, never every interface. Secrets stay placeholders in .env.example.' }),
    h('div', { class: 'row' }, exposureSel, lanIpIn, dataRootIn, timezoneIn,
      h('label', {}, backupConfirmIn, ' separate backup copy exists (or fresh empty machine)'),
      h('button', { text: 'Generate installer kit', type: 'button', onclick: runInstaller })),
    downloadRow,
    installerOut,
    h('h3', { text: 'Photo library journey (Immich pattern, local catalog)' }),
    h('p', { class: 'hint', text: 'One line per photo: name,sizeMB,YYYY-MM-DD,album,hash. Dedupe, timeline, search, memories, backup queue, drive sizing, 3-2-1 check — with your numbers, not defaults dressed as yours.' }),
    photoIn,
    h('div', { class: 'row' }, photoSearch, growthIn, yearsIn, copiesIn, mediaIn,
      h('label', {}, offsiteIn, ' one copy off-site'), onServerIn,
      h('button', { text: 'Run photo journey', type: 'button', onclick: runPhotos })),
    photoOut,
    h('h3', { text: 'DNS filtering journey (Pi-hole pattern, match engine + lists + query log)' }),
    h('div', { class: 'row' }, dnsIn,
      h('button', { text: 'Block domain', type: 'button', onclick: () => addDns('block') }),
      h('button', { text: 'Allow domain', type: 'button', onclick: () => addDns('allow') })),
    h('div', { class: 'row' }, dnsTest,
      h('button', { text: 'Test hostname', type: 'button', onclick: () => runDns('Hostname tested against your lists.') }),
      h('button', { text: 'Export lists', type: 'button', onclick: () => {
        dnsOut.hidden = false; dnsOut.textContent = exportDnsLists(dns);
        render('Lists exported below — import into your own filter.');
      } })),
    h('p', { class: 'hint', text: 'Query log rehearsal: device,domain per line (phone, tablet, smart TV). Name exempt devices to rehearse a group that skips filtering.' }),
    queryIn,
    h('div', { class: 'row' }, exemptIn,
      h('button', { text: 'Run query log', type: 'button', onclick: () => runDns('Query log rehearsal run.') })),
    dnsOut,
    h('h3', { text: 'File sync journey (Nextcloud pattern, diff + conflicts + share draft)' }),
    h('p', { class: 'hint', text: 'Local manifest, server manifest (path,sizeMB,hash,YYYY-MM-DD per line), then last-synced base hashes (path,hash per line). No base means differing files are conflicts — never a silent overwrite.' }),
    localIn, remoteIn, baseIn,
    h('div', { class: 'row' }, sharePathIn, shareDaysIn,
      h('label', {}, sharePwIn, ' password'), sharePermSel, shareLimitIn,
      versionsIn, changedIn, trashIn,
      h('button', { text: 'Plan sync', type: 'button', onclick: runFiles })),
    fileOut, conflictBox,
    h('h3', { text: 'Calendar, contacts and notes migration (Nextcloud pattern)' }),
    h('p', { class: 'hint', text: 'Paste an exported .ics/.vcf to count records before and after import. Counts only; contents are not stored.' }),
    exchangeIn,
    h('div', { class: 'row' },
      h('button', { text: 'Calendar plan', type: 'button', onclick: () => runExchange('calendar') }),
      h('button', { text: 'Contacts plan', type: 'button', onclick: () => runExchange('contacts') }),
      h('button', { text: 'Notes plan', type: 'button', onclick: () => runExchange('notes') })),
    exchangeOut,
    h('div', { class: 'row' }, saveBtn, reset),
    status, out);
  render('Tick each service only after it is running and you have tested a restore or an undo.');
  return panel;
}
