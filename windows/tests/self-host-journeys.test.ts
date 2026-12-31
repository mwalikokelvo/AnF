import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  HARDWARE_TIERS, HOST_SERVICES, SELF_HOST_LIMITS, addDomain,
  backupCheck, dedupePhotos, dnsStats, dnsVerdict, exportDnsLists,
  hostProgress, initialHostState, journeysReceipt, normalizeDomain,
  parseFileManifest, parsePhotoManifest, photoStoragePlan, photoTimeline,
  powerCost, resolveConflict, sanitizeHostState, searchPhotos,
  setHostStatus, shareDraft, syncPlan, tierFit,
} from '../src/workspace/self-host-journeys.js';

describe('self-host starter checklist', () => {
  test('three services, all pending at start, photos first', () => {
    const p = hostProgress(initialHostState());
    assert.equal(HOST_SERVICES.length, 3);
    assert.deepEqual([p.done, p.skipped, p.pending, p.total], [0, 0, 3, 3]);
    assert.equal(p.next?.id, 'photos');
  });
  test('each service: replaces, limit, install steps, undo', () => {
    for (const s of HOST_SERVICES) {
      assert.match(s.replaces, /^Replaces:/, s.id);
      assert.match(s.limit, /^Limit:/, s.id);
      assert.ok(s.installSteps.length >= 4, s.id);
      assert.match(s.undo, /^Undo:/, s.id);
    }
  });
  test('honesty copy; no free-lunch claim', () => {
    assert.match(SELF_HOST_LIMITS, /installs nothing/);
    assert.match(SELF_HOST_LIMITS, /hardware, drives, power, backups/);
    const receipt = journeysReceipt(initialHostState(), '2026-12-26');
    assert.match(receipt, /Nothing was installed or connected by AnF/);
    assert.doesNotMatch(receipt, /completely free|totally free|costs nothing/i);
  });
  test('backup + dns fences named', () => {
    const photos = HOST_SERVICES.find((s) => s.id === 'photos')!;
    assert.match(photos.limit, /not a backup/);
    assert.match(photos.limit, /3-2-1/);
    const dns = HOST_SERVICES.find((s) => s.id === 'dns')!;
    assert.match(dns.beforeYouStart, /fixed address/);
    assert.match(dns.beforeYouStart, /only DNS server/);
    assert.match(dns.limit, /same domain/);
    const files = HOST_SERVICES.find((s) => s.id === 'files')!;
    assert.match(files.limit, /sync is not backup/i);
  });
  test('transitions, unknown refused, sanitize junk', () => {
    let s = initialHostState();
    s = setHostStatus(s, 'dns', 'done').state;
    s = setHostStatus(s, 'photos', 'skipped').state;
    assert.equal(hostProgress(s).next?.id, 'files');
    assert.equal(setHostStatus(s, 'nope', 'done').ok, false);
    // @ts-expect-error deliberate invalid status
    assert.equal(setHostStatus(s, 'dns', 'maybe').ok, false);
    const clean = sanitizeHostState({ dns: 'done', evil: 'done', photos: 'yes' });
    assert.equal(clean.dns, 'done');
    assert.equal('evil' in clean, false);
  });
});

describe('install planner', () => {
  test('power math: 10W at 0.20/kWh', () => {
    const c = powerCost(10, 0.2);
    assert.ok(Math.abs(c.kwhPerMonth - 7.3056) < 0.001);
    assert.ok(Math.abs(c.costPerYear - c.costPerMonth * 12) < 1e-9);
    assert.throws(() => powerCost(-1, 0.2));
  });
  test('tiers fit honestly: single-board tight for photos', () => {
    assert.ok(HARDWARE_TIERS.length >= 4);
    const sbc = tierFit('single-board');
    assert.ok(sbc.tight.includes('photos'));
    assert.ok(sbc.fits.includes('dns'));
    assert.throws(() => tierFit('nope'));
  });
});

describe('photo library journey', () => {
  const manifest = [
    'IMG_1.jpg,4,2026-12-20,Family,aaa',
    'IMG_2.jpg,4,2026-12-20,Family,bbb',
    'IMG_1-copy.jpg,4,2026-12-21,Family,aaa',
    'bad line',
    'VID.mp4,1024,2026-11-02,Trips,ccc',
  ].join('\n');
  test('parse, dedupe by hash, errors named', () => {
    const { items, errors } = parsePhotoManifest(manifest);
    assert.equal(items.length, 4);
    assert.equal(errors.length, 1);
    const { kept, duplicates } = dedupePhotos(items);
    assert.equal(kept.length, 3);
    assert.equal(duplicates[0].name, 'IMG_1-copy.jpg');
  });
  test('timeline, search, storage plan with growth+headroom', () => {
    const { kept } = dedupePhotos(parsePhotoManifest(manifest).items);
    assert.deepEqual(photoTimeline(kept).map((t) => t.month),
      ['2026-12', '2026-11']);
    assert.equal(searchPhotos(kept, 'trips').length, 1);
    assert.equal(searchPhotos(kept, '2026-12').length, 2);
    const plan = photoStoragePlan(kept, 20, 3);
    assert.ok(plan.neededGb >= 76); // (1GB + 60GB) * 1.25
    assert.deepEqual(plan.albums, ['Family', 'Trips']);
  });
  test('3-2-1 check fails loudly until complete', () => {
    assert.equal(backupCheck(1, 1, false).ok, false);
    assert.deepEqual(backupCheck(3, 2, false).missing, ['oneOffsite']);
    assert.equal(backupCheck(3, 2, true).ok, true);
  });
});

describe('DNS filtering journey', () => {
  test('normalize + validate domains', () => {
    assert.equal(normalizeDomain('HTTPS://Ads.Example.com/x'), 'ads.example.com');
    assert.equal(normalizeDomain('not a domain'), null);
    assert.equal(normalizeDomain('localhost'), null);
  });
  test('block covers subdomains; allow wins; move between lists', () => {
    let lists = { block: [] as string[], allow: [] as string[] };
    lists = addDomain(lists, 'tracker.example.com', 'block').lists;
    assert.equal(dnsVerdict(lists, 'ads.tracker.example.com').verdict, 'blocked');
    lists = addDomain(lists, 'ads.tracker.example.com', 'allow').lists;
    const v = dnsVerdict(lists, 'ads.tracker.example.com');
    assert.equal(v.verdict, 'allowed');
    assert.match(v.reason, /allow wins/);
    const moved = addDomain(lists, 'ads.tracker.example.com', 'block');
    assert.match(moved.reason, /moved from allow to block/);
    assert.equal(addDomain(lists, 'junk', 'block').ok, false);
  });
  test('stats + export labelled', () => {
    const lists = { block: ['tracker.example.com'], allow: [] };
    const stats = dnsStats(lists, ['tracker.example.com', 'news.example.com', 'junk']);
    assert.deepEqual([stats.blocked, stats.allowed, stats.invalid], [1, 1, 1]);
    assert.match(exportDnsLists(lists), /filtered nothing on your network/);
  });
});

describe('file sync journey', () => {
  const local = parseFileManifest([
    'a.md,0.01,h1,2026-12-26', 'b.md,0.01,h2new,2026-12-26',
    'c.md,0.01,h3,2026-12-26', 'd.md,0.01,h4new,2026-12-26',
  ].join('\n')).items;
  const remote = parseFileManifest([
    'a.md,0.01,h1,2026-12-25', 'b.md,0.01,h2old,2026-12-24',
    'd.md,0.01,h4remote,2026-12-26', 'e.md,0.01,h5,2026-12-23',
  ].join('\n')).items;
  test('diff: same/upload/download/conflict, base decides direction', () => {
    const plan = syncPlan(local, remote, { 'b.md': 'h2old', 'd.md': 'h4base' });
    const by = Object.fromEntries(plan.map((p) => [p.path, p.action]));
    assert.deepEqual(by, { 'a.md': 'same', 'b.md': 'upload',
      'c.md': 'upload', 'd.md': 'conflict', 'e.md': 'download' });
  });
  test('no base + differing hash is conflict, never silent overwrite', () => {
    const plan = syncPlan(local, remote);
    assert.equal(plan.find((p) => p.path === 'b.md')?.action, 'conflict');
  });
  test('deletions proposed only when other side unchanged', () => {
    const plan = syncPlan([], remote, { 'a.md': 'h1' });
    assert.equal(plan.find((p) => p.path === 'a.md')?.action, 'delete-remote');
    assert.equal(plan.find((p) => p.path === 'e.md')?.action, 'download');
  });
  test('conflict choices + share draft fences', () => {
    assert.match(resolveConflict('d.md', 'keep-both').text, /dated suffix/);
    const share = shareDraft('docs/plan.md', 7, false);
    assert.match(share.warnings.join(' '), /anyone with the link/);
    assert.match(share.warnings.join(' '), /published nothing/);
    assert.throws(() => shareDraft('x', 0, true));
  });
  test('manifest errors named', () => {
    assert.equal(parseFileManifest('nope').errors.length, 1);
  });
});

import {
  backupQueue, breakEvenPlan, countExchange, mediaKinds,
  memoriesOnThisDay, migrationPlan, parseBaseHashes, queryLogStats,
  sanitizeDnsLists, syncPlanChecked, versionTrashPlan,
} from '../src/workspace/self-host-journeys.js';

describe('gap-fill journeys (Dec 27 hostile audit)', () => {
  test('break-even: months, and never when power beats subscription', () => {
    const even = breakEvenPlan(150, 10, 1.46);
    assert.equal(even.months, 18);
    const never = breakEvenPlan(150, 1, 1.46);
    assert.equal(never.months, null);
    assert.match(never.verdict, /Never breaks even/);
    assert.throws(() => breakEvenPlan(-1, 10, 1));
  });
  test('backup queue: pending, confirmed, freeable only when confirmed', () => {
    const items = parsePhotoManifest([
      'a.jpg,4,2026-12-20,Family,AAA',
      'a-copy.jpg,4,2026-12-20,Family,aaa',
      'b.jpg,6,2026-12-21,Family,bbb',
      'c.jpg,2,2026-12-22,Family,',
    ].join('\n')).items;
    const q = backupQueue(items, ['aaa']);
    assert.equal(q.confirmed, 1);
    assert.equal(q.pending, 2);
    assert.equal(q.pendingMb, 8);
    assert.equal(q.freeableMb, 8); // confirmed a.jpg + its duplicate copy
    assert.match(q.fence, /only copy is deletion/);
    assert.equal(backupQueue(items, []).freeableMb, 0);
  });
  test('memories on this day + media kinds', () => {
    const items = parsePhotoManifest([
      'old.jpg,3,2019-12-27,Family,x1',
      'new.jpg,3,2026-12-27,Family,x2',
      'clip.mp4,90,2026-12-26,Trips,x3',
    ].join('\n')).items;
    assert.deepEqual(memoriesOnThisDay(items, '12-27').map((i) => i.name),
      ['old.jpg', 'new.jpg']);
    assert.throws(() => memoriesOnThisDay(items, 'Dec 27'));
    assert.deepEqual(mediaKinds(items), { photos: 2, videos: 1, videoMb: 90 });
  });
  test('invalid calendar dates and duplicate file paths are refused', () => {
    assert.equal(parsePhotoManifest('a.jpg,4,2026-99-99,Family,x').errors.length, 1);
    assert.equal(parsePhotoManifest('a.jpg,4,2026-02-30,Family,x').errors.length, 1);
    const dup = parseFileManifest([
      'a.md,0.01,h1,2026-12-26', 'a.md,0.02,h2,2026-12-26',
    ].join('\n'));
    assert.equal(dup.items.length, 1);
    assert.match(dup.errors[0], /duplicate path/);
  });
  test('stored DNS lists sanitized: junk dropped, allow wins conflict', () => {
    const clean = sanitizeDnsLists({
      block: ['Ads.Example.com', 'junk', 'keep.example.com', 42],
      allow: ['ads.example.com'],
    });
    assert.deepEqual(clean, { block: ['keep.example.com'], allow: ['ads.example.com'] });
    assert.deepEqual(sanitizeDnsLists(null), { block: [], allow: [] });
  });
  test('query log per device, exempt group, top blocked, privacy fence', () => {
    const lists = { block: ['ads.example-tracker.com'], allow: [] };
    const log = queryLogStats(lists, [
      'phone,ads.example-tracker.com', 'phone,news.example.com',
      'smart-tv,ads.example-tracker.com', 'bad line',
    ].join('\n'), ['smart-tv']);
    const phone = log.devices.find((d) => d.device === 'phone')!;
    const tv = log.devices.find((d) => d.device === 'smart-tv')!;
    assert.deepEqual([phone.blocked, phone.allowed], [1, 1]);
    assert.deepEqual([tv.blocked, tv.allowed], [0, 1]);
    assert.deepEqual(log.topBlocked, [{ domain: 'ads.example-tracker.com', count: 1 }]);
    assert.equal(log.errors.length, 1);
    assert.match(log.fence, /privacy level/);
  });
  test('base hashes parsed, duplicates named', () => {
    const { base, errors } = parseBaseHashes('docs/plan.md,h2old\na/b.md,h1\ndocs/plan.md,hx\njunk');
    assert.deepEqual(base, { 'docs/plan.md': 'h2old', 'a/b.md': 'h1' });
    assert.equal(errors.length, 2);
  });
  test('calendar/contacts counts + migration fences', () => {
    const counts = countExchange([
      'BEGIN:VEVENT', 'END:VEVENT', 'BEGIN:VTODO', 'END:VTODO',
      'BEGIN:VCARD', 'END:VCARD', 'BEGIN:VCARD', 'END:VCARD',
    ].join('\n'));
    assert.deepEqual(counts, { events: 1, tasks: 1, contacts: 2 });
    for (const kind of ['calendar', 'contacts', 'notes'] as const) {
      const plan = migrationPlan(kind);
      assert.ok(plan.steps.length >= 4, kind);
      assert.match(plan.fence, /cancel last/);
    }
    assert.match(migrationPlan('calendar').steps.join(' '), /CalDAV/);
    assert.match(migrationPlan('contacts').steps.join(' '), /CardDAV/);
  });
  test('share draft permission + download limit warnings', () => {
    const up = shareDraft('shared/inbox', 3, true, 'upload', 5);
    assert.equal(up.permission, 'upload');
    assert.match(up.warnings.join(' '), /anyone with the link can add files/);
    assert.doesNotMatch(up.warnings.join(' '), /No download limit/);
    assert.throws(() => shareDraft('x', 3, true, 'read', -1));
  });
  test('version + trash overhead budgeted', () => {
    const plan = versionTrashPlan(100, 5, 5, 2);
    assert.equal(plan.versionGb, 25);
    assert.equal(plan.totalGb, 127);
    assert.throws(() => versionTrashPlan(100, 5, 101, 2));
  });
  test('Immich RAM floor is the project number, tiers honest', () => {
    const photos = HOST_SERVICES.find((s) => s.id === 'photos')!;
    assert.equal(photos.minRamGb, 6);
    assert.match(photos.beforeYouStart, /6 GB/);
    assert.ok(tierFit('single-board').tight.includes('photos'));
    assert.ok(tierFit('mini-pc').fits.includes('photos'));
  });
});

describe('landing review: incomplete manifests never recommend deletes', () => {
  test('skipped remote row refuses the plan instead of delete-local', () => {
    const local = parseFileManifest('a.md,0.01,h1,2026-12-26').items;
    const remote = parseFileManifest('a.md,0.01,h1'); // missing date: skipped
    assert.equal(remote.errors.length, 1);
    const checked = syncPlanChecked(local, remote.items, { 'a.md': 'h1' }, remote.errors);
    assert.equal(checked.ok, false);
    assert.deepEqual(checked.plan, []);
    assert.match(checked.reason, /incomplete evidence/);
    const clean = syncPlanChecked(local, local, { 'a.md': 'h1' }, []);
    assert.equal(clean.ok, true);
    assert.equal(clean.plan[0].action, 'same');
  });
  test('invalid rows on either side refuse all recommendations, not just deletes', () => {
    const clean = parseFileManifest('a.md,0,h1,2026-12-26');
    assert.equal(clean.errors.length, 0);
    assert.equal(clean.items[0].sizeMb, 0);
    for (const row of [
      'a.md,0.01,h1', 'a.md,0.01', 'a.md,0.01,h1,',
      'a.md,,h1,2026-12-26', 'a.md,Infinity,h1,2026-12-26',
      'a.md,-1,h1,2026-12-26', 'a.md,0.01,h1,2026-02-30',
      'a.md,0.01,h1,2026-12-26junk', 'a.md,0.01,h1,2026-12-26,extra',
    ]) {
      const partial = parseFileManifest('b.md,1,h2,2026-12-26\n' + row);
      assert.equal(partial.errors.length, 1, row);
      assert.match(partial.errors[0], /^line 2:/);
      assert.equal(partial.items.length, 1);
      for (const [local, remote] of [[clean.items, partial.items], [partial.items, clean.items]]) {
        const checked = syncPlanChecked(local, remote, { 'a.md': 'h1' }, partial.errors);
        assert.equal(checked.ok, false, row);
        assert.deepEqual(checked.plan, []);
      }
    }
  });
});

import {
  KIT_CLOUD_BASELINE, homeServerKitPlan, installerKit, isPrivateLanIp,
  validateInstallerKit,
} from '../src/workspace/self-host-journeys.js';

describe('home-server kit planner (trio vs $9.99/mo 2TB)', () => {
  const base = {
    services: ['photos', 'dns', 'files'] as const, tierId: 'mini-pc',
    hardwareCost: 150, driveTb: 2, driveCost: 80, backupDriveCost: 80,
    extrasCost: 20, electricityRatePerKwh: 0.2, libraryGb: 500,
    growthGbPerYear: 100, years: 3,
  };
  test('whole-kit math: RAM summed, drive sized, TCO vs baseline', () => {
    const plan = homeServerKitPlan({ ...base, services: [...base.services] });
    assert.equal(KIT_CLOUD_BASELINE.monthly, 9.99);
    assert.equal(plan.ramNeededGb, 11); // 6+1+2 + 2 OS headroom
    assert.equal(plan.ramFits, true);
    assert.equal(plan.upfront, 330);
    assert.equal(plan.usableGb, 1800);
    assert.equal(plan.neededGb, 880);
    assert.equal(plan.driveFits, true);
    assert.ok(Math.abs(plan.horizons[2].cloud - 599.4) < 1e-9);
    assert.ok(plan.horizons[0].home > plan.horizons[0].cloud);
    assert.equal(plan.breakEvenMonths,
      Math.ceil(330 / (9.99 - plan.runningPerMonth)));
    assert.match(plan.warnings.join(' '), /Planner only/);
  });
  test('trio does not fit single-board or drawer laptop together', () => {
    for (const tierId of ['single-board', 'drawer-laptop', 'nas']) {
      const plan = homeServerKitPlan({ ...base, services: [...base.services], tierId });
      assert.equal(plan.ramFits, false, tierId);
      assert.match(plan.warnings.join(' '), /One-at-a-time fit is not trio fit/);
    }
    const dnsOnly = homeServerKitPlan({ ...base, services: ['dns'], tierId: 'single-board' });
    assert.equal(dnsOnly.ramFits, true);
  });
  test('small drive, no backup drive, outgrowing 2TB all warned', () => {
    const plan = homeServerKitPlan({ ...base, services: [...base.services],
      driveTb: 1, backupDriveCost: 0, libraryGb: 1500, growthGbPerYear: 300 });
    assert.equal(plan.driveFits, false);
    assert.equal(plan.outgrowsCloud, true);
    const w = plan.warnings.join(' ');
    assert.match(w, /Drive too small/);
    assert.match(w, /only copy/);
    assert.match(w, /past the 2 TB cloud baseline/);
  });
  test('never breaks even when running cost beats subscription', () => {
    const plan = homeServerKitPlan({ ...base, services: [...base.services],
      cloudMonthly: 1, replacementReservePerYear: 600 });
    assert.equal(plan.breakEvenMonths, null);
    assert.match(plan.warnings.join(' '), /never beats the subscription/);
  });
  test('hostile inputs refused: empty, NaN, Infinity, bad years/drive', () => {
    assert.throws(() => homeServerKitPlan({ ...base, services: [] }));
    assert.throws(() => homeServerKitPlan({ ...base, services: [...base.services], hardwareCost: NaN }));
    assert.throws(() => homeServerKitPlan({ ...base, services: [...base.services], driveCost: Infinity }));
    assert.throws(() => homeServerKitPlan({ ...base, services: [...base.services], driveTb: 0 }));
    assert.throws(() => homeServerKitPlan({ ...base, services: [...base.services], years: 99 }));
    // @ts-expect-error deliberate unknown service
    assert.throws(() => homeServerKitPlan({ ...base, services: ['nope'] }));
  });
});

describe('installer kit generator + receipts', () => {
  const lan = {
    services: ['photos', 'dns', 'files'] as const, exposure: 'lan' as const,
    lanIp: '192.168.1.50', dataRoot: '/srv/anf-home',
    timezone: 'America/Indiana/Indianapolis', backupConfirmed: true,
    date: '2026-12-27',
  };
  test('trio LAN kit: compose, env placeholders, script, receipt validate', () => {
    const kit = installerKit({ ...lan, services: [...lan.services] });
    assert.equal(kit.validation.ok, true,
      JSON.stringify(kit.validation.checks.filter((c) => !c.ok)));
    const compose = kit.files['docker-compose.yml'];
    for (const svc of ['immich-server:', 'nextcloud:', 'pihole:']) {
      assert.match(compose, new RegExp(svc));
    }
    assert.match(compose, /"192\.168\.1\.50:2283:2283"/);
    assert.match(compose, /"192\.168\.1\.50:53:53\/udp"/);
    assert.doesNotMatch(compose, /0\.0\.0\.0|privileged: true|CHANGE_ME/);
    assert.match(kit.files['.env.example'], /CHANGE_ME/);
    const script = kit.files['install.sh'];
    assert.ok(script.indexOf('backup-before') < script.indexOf('docker compose up -d'));
    assert.match(script, /grep -q CHANGE_ME/);
    assert.match(script, /docker compose config -q/);
    assert.match(kit.receipt, /Structural validation: PASS/);
    assert.match(kit.receipt, /UNVERIFIED/);
    assert.match(kit.receipt, /Restore drill/);
    assert.equal(kit.endpoints.length, 4);
  });
  test('loopback binds 127.0.0.1 and Pi-hole test-only warning', () => {
    const kit = installerKit({ ...lan, services: ['dns'],
      exposure: 'loopback', lanIp: undefined });
    assert.equal(kit.bindHost, '127.0.0.1');
    assert.match(kit.files['docker-compose.yml'], /"127\.0\.0\.1:53:53\/tcp"/);
    assert.match(kit.warnings.join(' '), /filters only this machine/);
    assert.equal(kit.validation.ok, true);
  });
  test('hostile inputs refused: public IP, injection, system root, no backup', () => {
    assert.equal(isPrivateLanIp('10.0.0.5'), true);
    assert.equal(isPrivateLanIp('172.31.0.5'), true);
    assert.equal(isPrivateLanIp('172.32.0.5'), false);
    assert.equal(isPrivateLanIp('8.8.8.8'), false);
    assert.equal(isPrivateLanIp('192.168.1.999'), false);
    assert.throws(() => installerKit({ ...lan, services: [...lan.services], lanIp: '8.8.8.8' }), /private LAN/);
    assert.throws(() => installerKit({ ...lan, services: [...lan.services], dataRoot: '/srv/x; rm -rf /' }));
    assert.throws(() => installerKit({ ...lan, services: [...lan.services], dataRoot: '/etc/anf' }));
    assert.throws(() => installerKit({ ...lan, services: [...lan.services], dataRoot: 'relative/path' }));
    assert.throws(() => installerKit({ ...lan, services: [...lan.services], timezone: 'UTC; reboot' }));
    assert.throws(() => installerKit({ ...lan, services: [...lan.services], backupConfirmed: false }), /backup/);
  });
  test('tampered kits fail validation', () => {
    const kit = installerKit({ ...lan, services: [...lan.services] });
    const widened = { ...kit.files,
      'docker-compose.yml': kit.files['docker-compose.yml'].replace('192.168.1.50:2283', '0.0.0.0:2283') };
    assert.equal(validateInstallerKit(widened, '192.168.1.50').ok, false);
    const hardcoded = { ...kit.files,
      'docker-compose.yml': kit.files['docker-compose.yml'].replace(
        /\$\{IMMICH_DB_PASSWORD:[^}]+\}/g, 'hunter2') };
    assert.equal(validateInstallerKit(hardcoded, '192.168.1.50').ok, false);
    const destructive = { ...kit.files,
      'install.sh': kit.files['install.sh'] + 'docker compose down -v\n' };
    assert.equal(validateInstallerKit(destructive, '192.168.1.50').ok, false);
    const noBackup = { ...kit.files,
      'install.sh': kit.files['install.sh'].replace('backup-before', 'later') };
    assert.equal(validateInstallerKit(noBackup, '192.168.1.50').ok, false);
  });
});
