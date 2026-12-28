import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { appendReceipt, describePack, INSTALLABLE, createAddonHost } from '../src/workspace/addons-core.js';

describe('marketplace functioning honesty', () => {
  it('installable kinds are exactly the ones native stores', () => {
    assert.deepEqual(INSTALLABLE, ['theme', 'variety', 'skill', 'connector', 'agent']);
  });
  it('receipts append newest-first and cap', () => {
    let list = appendReceipt([], { action: 'install', id: 'a', name: 'A', at: 't1', detail: 'x' }, 2);
    list = appendReceipt(list, { action: 'enable', id: 'a', name: 'A', at: 't2', detail: 'y' }, 2);
    list = appendReceipt(list, { action: 'remove', id: 'a', name: 'A', at: 't3', detail: 'z' }, 2);
    assert.deepEqual(list.map(r => r.action), ['remove', 'enable']);
  });
  it('pack description never invents content', () => {
    assert.match(describePack('skill', '{"kind":"skill","instructions":"recall first"}'), /recall first/);
    assert.match(describePack('skill', '{"kind":"agent","instructions":"x"}'), /mismatch/);
    assert.match(describePack('connector', 'not json'), /not valid JSON/);
    assert.match(describePack('connector', '{"kind":"connector","endpointTemplate":"https://h/feed","auth":"none"}'), /https:\/\/h\/feed/);
  });
  it('no checksum means no trust; offset views hash only their bytes', async () => {
    const host = createAddonHost(async () => ({}));
    assert.equal(await host.verifyIntegrity(new TextEncoder().encode('x'), ''), false);
    const buf = new Uint8Array([9, 9, ...new TextEncoder().encode('abc'), 9]);
    const view = buf.subarray(2, 5);
    const hash = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('abc'))).toString('hex');
    assert.equal(await host.verifyIntegrity(view, hash), true);
  });
});
