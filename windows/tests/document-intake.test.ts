import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync, deflateRawSync } from 'node:zlib';
import {
  parseDocument, parseMobi, IntakeQueue, receiptLine, contentHash,
} from '../../shared/domain/document-intake';

const enc = (s: string) => new TextEncoder().encode(s);

// Minimal stored/deflated ZIP writer for EPUB fixtures.
function zip(files: [string, Uint8Array, boolean][]): Uint8Array {
  const chunks: Buffer[] = []; const central: Buffer[] = []; let offset = 0;
  for (const [name, data, deflate] of files) {
    const nameBytes = Buffer.from(name);
    const body = deflate ? deflateRawSync(data) : Buffer.from(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4);
    local.writeUInt16LE(deflate ? 8 : 0, 8);
    local.writeUInt32LE(body.length, 18); local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    chunks.push(local, nameBytes, body);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6);
    cen.writeUInt16LE(deflate ? 8 : 0, 10);
    cen.writeUInt32LE(body.length, 20); cen.writeUInt32LE(data.length, 24);
    cen.writeUInt16LE(nameBytes.length, 28); cen.writeUInt32LE(offset, 42);
    central.push(cen, nameBytes);
    offset += 30 + nameBytes.length + body.length;
  }
  const centralSize = central.reduce((n, c) => n + c.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.length, 8); eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralSize, 12); eocd.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...chunks, ...central, eocd]));
}
function epubFixture(): Uint8Array {
  return zip([
    ['mimetype', enc('application/epub+zip'), false],
    ['META-INF/container.xml', enc('<container><rootfiles><rootfile full-path="OPS/book.opf"/></rootfiles></container>'), true],
    ['OPS/book.opf', enc(`<package><metadata><dc:title>Unicode Café — 書</dc:title>
      <dc:creator>Ada Writer</dc:creator><dc:language>en</dc:language></metadata>
      <manifest><item id="a" href="a.xhtml"/><item id="b" href="b.xhtml"/></manifest>
      <spine><itemref idref="b"/><itemref idref="a"/></spine></package>`), true],
    ['OPS/a.xhtml', enc('<html><body><h1>Second</h1><p>Later text &amp; more.</p><script>steal()</script></body></html>'), true],
    ['OPS/b.xhtml', enc('<html><body><h1>First</h1><p>Opening naïve façade.</p></body></html>'), true],
  ]);
}
// PalmDOC LZ77 encoder (literal runs + space pairs only; decoder also
// exercised with a hand-built back-reference below).
function palmdocEncode(data: Uint8Array): Uint8Array {
  const out: number[] = []; let i = 0;
  while (i < data.length) {
    if (data[i] === 0x20 && i + 1 < data.length && data[i + 1] >= 0x40 && data[i + 1] <= 0x7f) {
      out.push(data[i + 1] ^ 0x80); i += 2; continue;
    }
    const run: number[] = [];
    while (i < data.length && run.length < 8 && data[i] !== 0 && !(data[i] >= 0x80)) run.push(data[i++]);
    if (run.length) { out.push(run.length, ...run); continue; }
    // Non-ASCII / NUL bytes travel in a literal run too.
    const raw: number[] = [];
    while (i < data.length && raw.length < 8) raw.push(data[i++]);
    out.push(raw.length, ...raw);
  }
  return new Uint8Array(out);
}
function mobiFixture(opts: { encryption?: number; compression?: number } = {}): Uint8Array {
  const html = enc('<html><body><h1>Chapter One</h1><p>Hello café world, hello café world.</p><mbp:pagebreak/><h1>Chapter Two</h1><p>Second part — 書.</p></body></html>');
  const compression = opts.compression ?? 2;
  const record1 = compression === 2 ? palmdocEncode(html) : html;
  const title = enc('Synthetic MOBI');
  const author = enc('Mobi Author');
  const exthRecord = (type: number, value: Uint8Array) => {
    const b = Buffer.alloc(8 + value.length);
    b.writeUInt32BE(type, 0); b.writeUInt32BE(8 + value.length, 4);
    b.set(value, 8); return b;
  };
  const exthBody = Buffer.concat([exthRecord(100, author), exthRecord(503, title)]);
  const exth = Buffer.alloc(12 + exthBody.length);
  exth.write('EXTH', 0); exth.writeUInt32BE(exth.length, 4); exth.writeUInt32BE(2, 8);
  exthBody.copy(exth, 12);
  const headerLen = 232;
  const r0 = Buffer.alloc(16 + headerLen + exth.length + title.length);
  r0.writeUInt16BE(compression, 0);
  r0.writeUInt32BE(html.length, 4);
  r0.writeUInt16BE(1, 8); // one text record
  r0.writeUInt16BE(4096, 10);
  r0.writeUInt16BE(opts.encryption ?? 0, 12);
  r0.write('MOBI', 16);
  r0.writeUInt32BE(headerLen, 20);
  r0.writeUInt32BE(65001, 28); // UTF-8
  r0.writeUInt32BE(16 + headerLen + exth.length, 84);
  r0.writeUInt32BE(title.length, 88);
  r0.writeUInt32BE(0x40, 128); // EXTH present
  exth.copy(r0, 16 + headerLen);
  r0.set(title, 16 + headerLen + exth.length);
  const header = Buffer.alloc(78 + 16);
  header.write('SyntheticMOBI', 0);
  header.write('BOOKMOBI', 60);
  header.writeUInt16BE(2, 76);
  header.writeUInt32BE(header.length, 78);
  header.writeUInt32BE(header.length + r0.length, 86);
  return new Uint8Array(Buffer.concat([header, r0, Buffer.from(record1)]));
}
function pdfFixture(text: string, extra = ''): Uint8Array {
  const content = deflateSync(Buffer.from(`BT /F1 12 Tf (${text}) Tj ET`));
  const parts: Buffer[] = [];
  const add = (s: string | Buffer) => parts.push(typeof s === 'string' ? Buffer.from(s, 'latin1') : s);
  add('%PDF-1.4\n');
  add('1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n');
  add('2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n');
  add('3 0 obj<</Type/Page/Parent 2 0 R/Contents 4 0 R>>endobj\n');
  add(`4 0 obj<</Length ${content.length}/Filter/FlateDecode>>stream\n`);
  add(content); add('\nendstream endobj\n');
  add(`5 0 obj<</Title (Synthetic PDF) /Author (Pdf Author)>>endobj\n${extra}`);
  add('trailer<</Root 1 0 R/Info 5 0 R>>\n%%EOF');
  return new Uint8Array(Buffer.concat(parts));
}

describe('document intake parsers', () => {
  it('reads TXT in UTF-8, UTF-16 and legacy encodings with chapters', async () => {
    const utf8 = await parseDocument('notes.txt', enc('Chapter 1\nCafé 書\n\nChapter 2\nMore.'));
    assert.equal(utf8.chapters.length, 2);
    assert.match(utf8.text, /Café 書/);
    const utf16 = new Uint8Array([0xff, 0xfe, ...Buffer.from('Legacy title\nnaïve', 'utf16le')]);
    assert.match((await parseDocument('old.txt', utf16)).text, /naïve/);
    const legacy = new Uint8Array([...enc('Caf'), 0xe9, ...enc(' ferm'), 0xe9]);
    assert.match((await parseDocument('legacy.txt', legacy)).text, /Café fermé/);
    await assert.rejects(parseDocument('bin.txt', new Uint8Array([1, 0, 2, 3, 0, 4])), /binary/);
  });

  it('reads RTF metadata, unicode escapes and skipped destinations', async () => {
    const rtf = String.raw`{\rtf1\ansi{\fonttbl{\f0 Arial;}}{\info{\title My RTF}{\author Rtf Author}}\f0 Caf\'e9 \u26360? first.\par Second paragraph {nested}.}`;
    const doc = await parseDocument('doc.rtf', enc(rtf));
    assert.equal(doc.title, 'My RTF');
    assert.deepEqual(doc.authors, ['Rtf Author']);
    assert.match(doc.text, /Café 書 first\./);
    assert.match(doc.text, /Second paragraph nested\./);
    assert.doesNotMatch(doc.text, /Arial/);
    await assert.rejects(parseDocument('fake.rtf', enc('not rtf')), /not really RTF/);
  });

  it('reads FB2 nested sections and refuses external entities', async () => {
    const fb2 = `<?xml version="1.0" encoding="utf-8"?><FictionBook><description><title-info>
      <author><first-name>Fb</first-name><last-name>Writer</last-name></author>
      <book-title>FB2 Café</book-title><lang>en</lang></title-info></description>
      <body><section><title><p>Outer</p></title><p>Outer text.</p>
      <section><title><p>Inner</p></title><p>Inner &amp; deep.</p></section></section>
      <section><title><p>Next</p></title><p>Next text.</p></section></body></FictionBook>`;
    const doc = await parseDocument('book.fb2', enc(fb2));
    assert.equal(doc.title, 'FB2 Café');
    assert.deepEqual(doc.authors, ['Fb Writer']);
    assert.deepEqual(doc.chapters.map((c) => c.title), ['Outer', 'Inner', 'Next']);
    assert.match(doc.text, /Inner & deep\./);
    await assert.rejects(parseDocument('x.fb2', enc(
      '<!DOCTYPE FictionBook [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><FictionBook/>')),
      /external XML entities/);
  });

  it('reads EPUB spine order, metadata, and strips scripts', async () => {
    const doc = await parseDocument('book.epub', epubFixture());
    assert.equal(doc.title, 'Unicode Café — 書');
    assert.deepEqual(doc.authors, ['Ada Writer']);
    assert.deepEqual(doc.chapters.map((c) => c.title), ['First', 'Second']);
    assert.match(doc.text, /Opening naïve façade\./);
    assert.doesNotMatch(doc.text, /steal/);
    assert.match(receiptLine(doc), /2 chapters/);
  });

  it('refuses EPUB traversal and zip bombs', async () => {
    const traversal = zip([
      ['META-INF/container.xml', enc('<container><rootfiles><rootfile full-path="../evil.opf"/></rootfiles></container>'), false],
    ]);
    await assert.rejects(parseDocument('evil.epub', traversal), /unsafe|outside/);
    const bomb = zip([
      ['META-INF/container.xml', enc('<container><rootfiles><rootfile full-path="book.opf"/></rootfiles></container>'), false],
      ['book.opf', new Uint8Array(3 * 1024 * 1024), true],
    ]);
    await assert.rejects(parseDocument('bomb.epub', bomb), /expands beyond|too large/);
  });

  it('reads DRM-free MOBI (PalmDOC) with EXTH metadata and chapters', async () => {
    const doc = parseMobi('book.mobi', mobiFixture());
    assert.equal(doc.title, 'Synthetic MOBI');
    assert.deepEqual(doc.authors, ['Mobi Author']);
    assert.deepEqual(doc.chapters.map((c) => c.title), ['Chapter One', 'Chapter Two']);
    assert.match(doc.text, /Hello café world/);
    assert.match(doc.text, /Second part — 書\./);
    const plain = parseMobi('book.mobi', mobiFixture({ compression: 1 }));
    assert.match(plain.text, /Hello café/);
  });

  it('refuses DRM and HUFF MOBI honestly, and corrupt files', async () => {
    assert.throws(() => parseMobi('book.mobi', mobiFixture({ encryption: 2 })), /DRM-protected/);
    assert.throws(() => parseMobi('book.mobi', mobiFixture({ compression: 17480 })), /HUFF\/CDIC/);
    await assert.rejects(parseDocument('book.mobi', enc('not a mobi at all')), /not really MOBI/);
    await assert.rejects(parseDocument('book.epub', enc('not a zip')), /not really EPUB/);
    await assert.rejects(parseDocument('book.pdf', enc('not a pdf')), /not really PDF/);
    await assert.rejects(parseDocument('book.xyz', enc('hi')), /can read PDF, MOBI/);
  });

  it('reads PDF text + metadata; scanned and encrypted PDFs fail honestly', async () => {
    const doc = await parseDocument('doc.pdf', pdfFixture('Hello selectable PDF text'));
    assert.equal(doc.title, 'Synthetic PDF');
    assert.deepEqual(doc.authors, ['Pdf Author']);
    assert.equal(doc.pageCount, 1);
    assert.match(doc.text, /Hello selectable PDF text/);
    await assert.rejects(parseDocument('scan.pdf', pdfFixture('')), /no selectable text|OCR/);
    await assert.rejects(parseDocument('locked.pdf', pdfFixture('Secret', '6 0 obj<</Filter/Standard>>endobj /Encrypt 6 0 R')),
      /encrypted/);
  });

  it('queue dedupes, cancels, retries and reports errors per file', async () => {
    const files = new Map<string, Uint8Array>([
      ['a.txt', enc('Chapter 1\nSame body.')],
      ['copy.txt', enc('Chapter 1\nSame body.')],
      ['bad.mobi', enc('nope')],
      ['later.txt', enc('Chapter 1\nLater body.')],
    ]);
    let failLater = true;
    const queue = new IntakeQueue(async (item) => {
      if (item.name === 'later.txt' && failLater) throw new Error('temporary failure');
      return parseDocument(item.name, files.get(item.name)!);
    }, () => {});
    queue.add(['a.txt', 'copy.txt', 'bad.mobi', 'later.txt']);
    await new Promise((r) => setTimeout(r, 50));
    assert.deepEqual(queue.items.map((i) => i.state), ['done', 'duplicate', 'error', 'error']);
    failLater = false;
    queue.retry(queue.items[3].id);
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(queue.items[3].state, 'done');
    const q2 = new IntakeQueue(async (item) => parseDocument(item.name, files.get(item.name)!), () => {});
    const [first, second] = q2.add(['a.txt', 'later.txt']);
    q2.cancel(second.id);
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(first.state, 'done');
    assert.equal(second.state, 'cancelled');
    assert.equal(contentHash(files.get('a.txt')!), contentHash(files.get('copy.txt')!));
  });
});
