import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { appendReceipt, describePack, INSTALLABLE, createAddonHost } from '../src/workspace/addons-core.js';

describe('marketplace functioning honesty', () => {
  it('installable kinds are exactly the ones native stores', () => {
    assert.deepEqual(INSTALLABLE, ['theme', 'variety', 'font', 'skill', 'connector', 'agent']);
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

import { validatePack, sanitizeThemeCss, sanitizeFontCss, fontFaceCss, parseEnabled, parseReceipts } from '../src/workspace/addons-core.js';

describe('marketplace pelican hostile-review fixes', () => {
  it('invalid, mismatched or empty packs must not enable', () => {
    assert.match(validatePack('skill', 'not json')!, /not valid JSON/);
    assert.match(validatePack('skill', '{"kind":"agent","instructions":"x"}')!, /mismatch/);
    assert.match(validatePack('skill', '{"kind":"skill","instructions":"  "}')!, /no instructions/);
    assert.match(validatePack('connector', '{"kind":"connector"}')!, /no endpoint/);
    assert.equal(validatePack('skill', '{"kind":"skill","instructions":"recall first"}'), null);
    assert.equal(validatePack('connector', '{"kind":"connector","endpointTemplate":"https://h/feed"}'), null);
  });
  it('theme CSS cannot fetch remote content', () => {
    const css = sanitizeThemeCss('@import "https://evil.example/x.css"; :root{--bg:#111;background:url(https://evil.example/p.png)} a{width:expression(alert(1))}');
    assert.doesNotMatch(css, /@import|evil\.example|expression/);
    assert.match(css, /--bg:#111/);
    assert.equal(sanitizeThemeCss(':root{--bg:#181818}'), ':root{--bg:#181818}');
  });
  it('fonts keep only embedded WOFF2; themes cannot smuggle @font-face', () => {
    const font = '@font-face{font-family:"Inter";src:url(data:font/woff2;base64,d09GMg==) format("woff2")}html{font-family:"Inter",sans-serif}';
    assert.equal(sanitizeFontCss(font), font);
    assert.doesNotMatch(sanitizeThemeCss(font), /@font-face|data:font/);
    const evil = sanitizeFontCss('@import "https://evil.example/x.css";@font-face{src:url(https://evil.example/f.woff2)}a{background:url(https://evil.example/p.png)}');
    assert.doesNotMatch(evil, /evil\.example|@import/);
    assert.doesNotMatch(sanitizeFontCss('@font-face{src:url(data:image/png;base64,AAAA)}'), /data:image/);
    assert.match(fontFaceCss(font + 'html{color:red}'), /^@font-face/);
    assert.doesNotMatch(fontFaceCss(font + 'html{color:red}'), /color:red/);
  });
  it('corrupt saved state parses to empty, never crashes the panel', () => {
    assert.deepEqual(parseEnabled('not json'), []);
    assert.deepEqual(parseEnabled('"abc"'), []);
    assert.deepEqual(parseEnabled('["a",7,null,"b"]'), ['a', 'b']);
    assert.deepEqual(parseReceipts('{"x":1}'), []);
    assert.deepEqual(parseReceipts('[{"action":"install"}]'), []);
    assert.equal(parseReceipts('[{"action":"install","id":"a","name":"A","at":"t","detail":"d"}]').length, 1);
  });
  it('host install with no checksum is refused, native never called', async () => {
    let called = false;
    const host = createAddonHost(async () => { called = true; return {}; });
    await assert.rejects(
      host.installAddon({ id: 'x', name: 'X', version: '1', type: 'theme', entry: 't.css', sha256: '', offlineReady: false },
        new Blob([':root{}'])),
      /no checksum, no trust/);
    assert.equal(called, false);
  });
});
