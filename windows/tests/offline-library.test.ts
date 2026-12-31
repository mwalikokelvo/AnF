import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {
  AIRPLANE_STEPS, CATALOGUE_CHECKED_AT, LIBRARY_PACKS, airplaneVerdict,
  buildKitFiles, downloadHeadline, downloadReducer, kitFit,
  loadAirplaneChecks, packById, packSize, packWarnings, receiptVerdict,
  saveAirplaneChecks,
} from '../../shared/domain/offline-library.js';
import {ZimArchive, ZimCompressedError, buildSyntheticZim, safeEntryName} from '../src/workspace/zim-archive.js';

describe('offline library catalogue (verified facts, never guessed)', () => {
  it('every pack has exact size, publisher hash, licence and a Kiwix URL ending in its file', () => {
    assert.ok(LIBRARY_PACKS.length >= 20);
    for (const p of LIBRARY_PACKS) {
      assert.match(p.sha256, /^[0-9a-f]{64}$/, p.id);
      assert.ok(p.sizeBytes > 0 && p.articles > 0, p.id);
      assert.ok(p.licence.length > 10, p.id);
      assert.ok(p.url.startsWith('https://lb.download.kiwix.org/zim/'), p.id);
      assert.ok(p.url.endsWith('/' + p.file), p.id);
      assert.match(p.file, /^[A-Za-z0-9._-]+\.zim$/, p.id);
    }
    assert.match(CATALOGUE_CHECKED_AT, /^\d{4}-\d{2}-\d{2}$/);
  });

  it('covers Gutenberg all/subject/language, Wikipedia maxi/nopic/mini, Khan, medicine, farming', () => {
    for (const id of ['gutenberg-en-all', 'gutenberg-en-agriculture', 'gutenberg-es-all',
      'wikipedia-en-maxi', 'wikipedia-en-nopic', 'wikipedia-en-mini', 'khan-en-all',
      'wikimed-en-maxi', 'ted-agriculture', 'appropedia-en', 'cd3wd-en']) {
      assert.ok(packById(id), id);
    }
    // The 200 GB truth: all-English Gutenberg does not fit; all-languages does on 256.
    assert.ok(packById('gutenberg-en-all')!.sizeBytes > 200e9);
    assert.equal(kitFit([packById('gutenberg-en-all')!], 200).fits, false);
    assert.equal(kitFit([packById('gutenberg-mul-all')!], 256).fits, true);
  });

  it('warns FAT32 over 4 GB, Wi-Fi for large packs, and short space', () => {
    const big = packWarnings(packById('wikipedia-en-mini')!);
    assert.equal(big.fat32, true);
    assert.ok(big.lines.some((l) => l.includes('exFAT')));
    assert.ok(big.lines.some((l) => l.includes('Wi-Fi')));
    const small = packWarnings(packById('wikimed-en-mini')!);
    assert.equal(small.fat32, false);
    const short = packWarnings(packById('wikimed-en-mini')!, 1000);
    assert.ok(short.lines.some((l) => l.includes('Not enough room')));
    assert.equal(packSize(221251590584), '221.25 GB');
  });
});

describe('download state', () => {
  it('progress → pause keeps bytes → resume → verifying → ready only with hash', () => {
    const pack = packById('wikimed-en-mini')!;
    let s = {phase: 'idle' as const, done: 0, total: pack.sizeBytes};
    s = downloadReducer(s, {phase: 'downloading', done: 1000, total: pack.sizeBytes});
    assert.equal(s.phase, 'downloading');
    s = downloadReducer(s, {phase: 'cancelled', done: 1000});
    assert.equal(s.phase, 'paused');
    assert.ok(downloadHeadline(pack, s).includes('kept'));
    s = downloadReducer(s, {phase: 'verifying'});
    assert.equal(s.done, pack.sizeBytes);
    s = downloadReducer(s, {phase: 'ready', sha256: pack.sha256});
    assert.ok(downloadHeadline(pack, s).includes('SHA-256 verified'));
    const failed = downloadReducer(s, {phase: 'failed', error: 'Connection dropped.'});
    assert.ok(downloadHeadline(pack, failed).includes('Resume'));
  });
});

describe('gift USB kit', () => {
  it('math, manifest, README and SHA256SUMS agree', () => {
    const packs = [packById('wikipedia-en-top-mini')!, packById('wikimed-en-mini')!,
      packById('appropedia-en')!];
    const fit = kitFit(packs, 32);
    assert.equal(fit.fits, true);
    assert.equal(fit.totalBytes, packs.reduce((n, p) => n + p.sizeBytes, 0));
    const kit = buildKitFiles(packs, '2026-12-28');
    const manifest = JSON.parse(kit.manifest);
    assert.equal(manifest.totalBytes, fit.totalBytes);
    assert.equal(manifest.packs.length, 3);
    for (const p of packs) {
      assert.ok(kit.sha256sums.includes(`${p.sha256}  ${p.file}`));
      assert.ok(kit.readme.includes(p.file) && kit.readme.includes(p.licence));
    }
    assert.ok(kit.readme.includes('exFAT'));
    assert.ok(kit.readme.includes('AIRPLANE PROOF'));
    assert.ok(kit.readme.includes('Kiwix'));
  });
});

describe('receipt backup verify', () => {
  it('match, mismatch and unreadable verdicts', () => {
    const pack = packById('wikimed-en-mini')!;
    const receipt = {packId: pack.id, file: pack.file, sizeBytes: pack.sizeBytes,
      sha256: pack.sha256, publisherSha256: pack.sha256, verifiedAt: '2026-12-28'};
    assert.equal(receiptVerdict(receipt, pack.sha256).ok, true);
    assert.ok(receiptVerdict(receipt, pack.sha256).headline.includes('publisher'));
    assert.equal(receiptVerdict(receipt, 'b'.repeat(64)).ok, false);
    assert.equal(receiptVerdict(receipt, '').ok, false);
  });
});

describe('airplane proof checklist', () => {
  it('persists and only completes when every step is checked (network-off proof)', () => {
    const store = new Map<string, string>();
    const fake = {getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); }};
    assert.equal(airplaneVerdict({}).done, 0);
    const all = Object.fromEntries(AIRPLANE_STEPS.map((s) => [s.id, true]));
    saveAirplaneChecks(fake, all);
    assert.deepEqual(loadAirplaneChecks(fake), all);
    assert.ok(airplaneVerdict(all).headline.includes('complete'));
    // Junk in storage never counts as proof.
    store.set([...store.keys()][0], '{"read":"yes","bogus":true}');
    assert.equal(airplaneVerdict(loadAirplaneChecks(fake)).done, 0);
  });
});

describe('real ZIM import → search → read (synthetic fixture)', () => {
  const zim = buildSyntheticZim([
    {namespace: 'M', url: 'Title', title: 'Title', mimeType: 'text/plain', content: 'Test Library'},
    {namespace: 'M', url: 'Creator', title: 'Creator', mimeType: 'text/plain', content: 'AnF tests'},
    {url: 'Main_Page', title: 'Main Page', mimeType: 'text/html',
     content: '<html><body><h1>Welcome</h1><p>Offline library home.</p></body></html>'},
    {url: 'Maize_Farming', title: 'Maize Farming', mimeType: 'text/html',
     content: '<html><body><h1>Maize</h1><p>Plant after the rains.</p>' +
       '<script>alert("xss")</script><img src="https://evil.example/x.png">' +
       '<a href="javascript:alert(1)">click</a></body></html>'},
    {url: 'First_Aid', title: 'First Aid', mimeType: 'text/html',
     content: '<p>Clean the wound, then cover it.</p>'},
    {url: 'Home', title: 'Home', mimeType: 'text/html', content: '', redirectTo: 2},
  ], 2);

  it('parses header, metadata and main page', () => {
    const a = ZimArchive.open(zim);
    assert.equal(a.header.articleCount, 6);
    assert.equal(a.metadata().Title, 'Test Library');
    assert.equal(a.metadata().Creator, 'AnF tests');
    assert.equal(a.mainPage()?.title, 'Main Page');
  });

  it('searches titles and reads sanitized text (XSS article cannot run or load)', () => {
    const a = ZimArchive.open(zim);
    const {hits} = a.searchTitles('maize');
    assert.equal(hits.length, 1);
    const art = a.readArticleText(hits[0]);
    assert.ok(art.text.includes('Plant after the rains.'));
    assert.ok(!art.text.includes('alert'));
    assert.ok(!art.text.includes('evil.example'));
    assert.ok(!art.text.includes('<'));
    // Redirect resolves to the main page.
    const home = a.findByUrl('A/Home')!;
    assert.equal(a.readArticleText(home).title, 'Main Page');
    // Network-off: everything above is pure bytes, no fetch involved.
  });

  it('hostile archives fail plainly: corrupt, truncated, bad magic, traversal names', () => {
    assert.throws(() => ZimArchive.open(new Uint8Array(40)), /80-byte header/);
    assert.throws(() => ZimArchive.open(new Uint8Array(200)), /magic/);
    const corrupt = zim.slice();
    corrupt[32] = 0xff; corrupt[33] = 0xff; corrupt[34] = 0xff; corrupt[35] = 0x7f;
    assert.throws(() => ZimArchive.open(corrupt), /Corrupt|outside/);
    assert.equal(safeEntryName('../evil.zim'), null);
    assert.equal(safeEntryName('/abs/path'), null);
    assert.equal(safeEntryName('a\\b'), null);
    assert.equal(safeEntryName('A/Maize_Farming'), 'A/Maize_Farming');
  });

  it('compressed clusters are labelled, never faked', () => {
    const bytes = zim.slice();
    // Flip the single cluster's compression byte to zstd (5). Find it via a
    // fresh parse: cluster pointer is in the header.
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const clusterPtrPos = Number(view.getBigUint64(48, true));
    const clusterPos = Number(view.getBigUint64(clusterPtrPos, true));
    bytes[clusterPos] = 5;
    const a = ZimArchive.open(bytes);
    const hit = a.searchTitles('first aid').hits[0];
    assert.equal(a.clusterCompression(hit), 'zstd');
    assert.throws(() => a.readArticleText(hit), ZimCompressedError);
    try { a.readArticleText(hit); } catch (e) {
      assert.ok(String(e).includes('Kiwix reader'));
    }
  });
});
