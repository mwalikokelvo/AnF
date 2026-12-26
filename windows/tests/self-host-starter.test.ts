import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  HOST_SERVICES, SELF_HOST_LIMITS, hostProgress, hostReceipt,
  initialHostState, sanitizeHostState, setHostStatus,
} from '../src/workspace/self-host-starter.js';

describe('self-host starter', () => {
  test('three services, all pending at start, photos first', () => {
    const p = hostProgress(initialHostState());
    assert.equal(HOST_SERVICES.length, 3);
    assert.deepEqual([p.done, p.skipped, p.pending, p.total], [0, 0, 3, 3]);
    assert.equal(p.next?.id, 'photos');
  });

  test('each service names what it replaces and a real limit', () => {
    for (const service of HOST_SERVICES) {
      assert.match(service.replaces, /^Replaces:/, service.id);
      assert.match(service.limit, /^Limit:/, service.id);
      assert.ok(service.limit.length > 60, service.id);
      assert.ok(service.beforeYouStart.length > 60, service.id);
    }
  });

  test('honesty copy: free software, paid hardware, no install by AnF', () => {
    assert.match(SELF_HOST_LIMITS, /installs nothing/);
    assert.match(SELF_HOST_LIMITS, /hardware, drives, power, backups/);
    const receipt = hostReceipt(initialHostState(), '2026-12-25');
    assert.match(receipt, /Nothing was installed or connected by AnF/);
    assert.doesNotMatch(receipt, /completely free|totally free|costs nothing/i);
  });

  test('backup warnings present where data can be lost', () => {
    const photos = HOST_SERVICES.find((s) => s.id === 'photos')!;
    assert.match(photos.limit, /not a backup/);
    assert.match(photos.limit, /3-2-1/);
    const files = HOST_SERVICES.find((s) => s.id === 'files')!;
    assert.match(files.limit, /sync is not backup/i);
  });

  test('dns step names fixed address, only-DNS rule, and same-domain limit', () => {
    const dns = HOST_SERVICES.find((s) => s.id === 'dns')!;
    assert.match(dns.beforeYouStart, /fixed address/);
    assert.match(dns.beforeYouStart, /only DNS server/);
    assert.match(dns.limit, /same domain/);
  });

  test('done/skip/pending transitions and progress', () => {
    let s = initialHostState();
    s = setHostStatus(s, 'dns', 'done').state;
    s = setHostStatus(s, 'photos', 'skipped').state;
    const p = hostProgress(s);
    assert.deepEqual([p.done, p.skipped, p.pending], [1, 1, 1]);
    assert.equal(p.next?.id, 'files');
    s = setHostStatus(s, 'dns', 'pending').state;
    assert.equal(hostProgress(s).done, 0);
  });

  test('unknown service or status refuses without changing state', () => {
    const s = initialHostState();
    const bad = setHostStatus(s, 'nope', 'done');
    assert.equal(bad.ok, false);
    assert.deepEqual(bad.state, s);
    // @ts-expect-error deliberate invalid status
    assert.equal(setHostStatus(s, 'dns', 'maybe').ok, false);
  });

  test('stored state is sanitized: junk dropped, valid kept', () => {
    const s = sanitizeHostState({ dns: 'done', evil: 'done', photos: 'yes', files: 3 });
    assert.equal(s.dns, 'done');
    assert.equal(s.photos, 'pending');
    assert.equal(s.files, 'pending');
    assert.equal('evil' in s, false);
    assert.deepEqual(sanitizeHostState('junk'), initialHostState());
    assert.deepEqual(sanitizeHostState(null), initialHostState());
  });

  test('receipt counts, marks, next; complete state warns about upkeep', () => {
    let s = initialHostState();
    for (const service of HOST_SERVICES) s = setHostStatus(s, service.id, 'done').state;
    const receipt = hostReceipt(s, '2026-12-25');
    assert.match(receipt, /Done: 3\/3 · skipped: 0 · pending: 0/);
    assert.match(receipt, /Re-check updates and backups monthly/);
    assert.equal((receipt.match(/\[x\]/g) ?? []).length, 3);
  });
});
