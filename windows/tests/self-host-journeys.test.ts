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
