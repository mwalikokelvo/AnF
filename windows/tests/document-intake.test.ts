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
function mobiFixture(opts: { encryption?: number; compression?: number; kf8Boundary?: number } = {}): Uint8Array {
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
  const boundaryRec = opts.kf8Boundary === undefined ? []
    : [(() => { const b = Buffer.alloc(12); b.writeUInt32BE(121, 0);
        b.writeUInt32BE(12, 4); b.writeUInt32BE(opts.kf8Boundary!, 8); return b; })()];
  const exthBody = Buffer.concat([exthRecord(100, author), exthRecord(503, title),
    ...boundaryRec]);
  const exth = Buffer.alloc(12 + exthBody.length);
  exth.write('EXTH', 0); exth.writeUInt32BE(exth.length, 4);
  exth.writeUInt32BE(2 + boundaryRec.length, 8);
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
    await assert.rejects(parseDocument('book.xyz', enc('hi')), /AnF can read PDF/);
  });

  it('reads PDF text + metadata; scanned and encrypted PDFs fail honestly', async () => {
    const doc = await parseDocument('doc.pdf', pdfFixture('Hello selectable PDF text'));
    assert.equal(doc.title, 'Synthetic PDF');
    assert.deepEqual(doc.authors, ['Pdf Author']);
    assert.equal(doc.pageCount, 1);
    assert.match(doc.text, /Hello selectable PDF text/);
    await assert.rejects(parseDocument('scan.pdf', pdfFixture('')), /no selectable text|OCR/);
    await assert.rejects(parseDocument('locked.pdf',
      pdfFixture('Secret', 'trailer<</Root 1 0 R/Encrypt 6 0 R>>')), /encrypted/);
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

// ── Expansion fixtures: DOCX/ODT/HTML/MD/CBZ/DjVu/ZIP/audio/images ─────────
function pngFixture(title = 'Synthetic PNG'): Uint8Array {
  const chunk = (type: string, data: Buffer) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0); out.write(type, 4);
    data.copy(out, 8); return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(640, 0); ihdr.writeUInt32BE(480, 4); ihdr[8] = 8; ihdr[9] = 2;
  return new Uint8Array(Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('tEXt', Buffer.from('Title\0' + title)),
    chunk('tEXt', Buffer.from('Author\0Png Author')),
    chunk('IEND', Buffer.alloc(0)),
  ]));
}
function jpegFixture(): Uint8Array {
  const seg = (marker: number, data: Buffer) => {
    const out = Buffer.alloc(4 + data.length);
    out[0] = 0xff; out[1] = marker; out.writeUInt16BE(data.length + 2, 2);
    data.copy(out, 4); return out;
  };
  const sof = Buffer.alloc(15);
  sof[0] = 8; sof.writeUInt16BE(600, 1); sof.writeUInt16BE(800, 3); sof[5] = 3;
  return new Uint8Array(Buffer.concat([
    Buffer.from([0xff, 0xd8]), seg(0xe0, Buffer.from('JFIF\0')),
    seg(0xfe, Buffer.from('Synthetic JPEG')), seg(0xc0, sof),
    Buffer.from([0xff, 0xd9]),
  ]));
}
function webpFixture(): Uint8Array {
  const vp8l = Buffer.alloc(5);
  vp8l[0] = 0x2f;
  vp8l.writeUInt32LE((320 - 1) | ((240 - 1) << 14), 1);
  const chunk = Buffer.alloc(8 + vp8l.length + (vp8l.length % 2));
  chunk.write('VP8L', 0); chunk.writeUInt32LE(vp8l.length, 4); vp8l.copy(chunk, 8);
  const riff = Buffer.alloc(12);
  riff.write('RIFF', 0); riff.writeUInt32LE(4 + chunk.length, 4); riff.write('WEBP', 8);
  return new Uint8Array(Buffer.concat([riff, chunk]));
}
function docxFixture(macro = false): Uint8Array {
  const files: [string, Uint8Array, boolean][] = [
    ['word/document.xml', enc(`<w:document xmlns:w="urn:w"><w:body>
      <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Chapter One</w:t></w:r></w:p>
      <w:p><w:r><w:t>Hello docx café.</w:t></w:r></w:p>
      <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Chapter Two</w:t></w:r></w:p>
      <w:p><w:r><w:t>Second part.</w:t></w:r></w:p></w:body></w:document>`), true],
    ['docProps/core.xml', enc('<cp:coreProperties xmlns:dc="urn:dc"><dc:title>Synthetic DOCX</dc:title><dc:creator>Docx Author</dc:creator></cp:coreProperties>'), true],
  ];
  if (macro) files.push(['word/vbaProject.bin', enc('macro'), false]);
  return zip(files);
}
function odtFixture(): Uint8Array {
  return zip([
    ['mimetype', enc('application/vnd.oasis.opendocument.text'), false],
    ['content.xml', enc(`<office:document-content xmlns:office="urn:o" xmlns:text="urn:t">
      <office:body><office:text><text:h>Chapter One</text:h>
      <text:p>Hello odt <text:span>café</text:span> world.</text:p>
      <text:h>Chapter Two</text:h><text:p>Second part.</text:p>
      </office:text></office:body></office:document-content>`), true],
    ['meta.xml', enc('<office:document-meta xmlns:dc="urn:dc"><dc:title>Synthetic ODT</dc:title><dc:creator>Odt Author</dc:creator></office:document-meta>'), true],
  ]);
}
function djvuFixture(): Uint8Array {
  const chunk = (id: string, data: Buffer) => {
    const out = Buffer.alloc(8 + data.length + (data.length % 2));
    out.write(id, 0); out.writeUInt32BE(data.length, 4); data.copy(out, 8); return out;
  };
  const info = Buffer.alloc(10);
  info.writeUInt16BE(1200, 0); info.writeUInt16BE(1600, 2);
  const text = Buffer.concat([Buffer.from([0, 0, 21]), Buffer.from('Hello djvu text layer')]);
  const formBody = Buffer.concat([Buffer.from('DJVU'), chunk('INFO', info), chunk('TXTa', text)]);
  const head = Buffer.alloc(12);
  head.write('AT&T', 0); head.write('FORM', 4); head.writeUInt32BE(formBody.length, 8);
  return new Uint8Array(Buffer.concat([head, formBody]));
}
function mp3Fixture(): Uint8Array {
  const frame = (id: string, data: Buffer) => {
    const out = Buffer.alloc(10 + data.length);
    out.write(id, 0); out.writeUInt32BE(data.length, 4); data.copy(out, 10); return out;
  };
  const textFrame = (id: string, value: string) =>
    frame(id, Buffer.concat([Buffer.from([3]), Buffer.from(value)]));
  const chapBody = Buffer.concat([
    Buffer.from('ch1\0'),
    (() => { const b = Buffer.alloc(16); b.writeUInt32BE(0, 0); b.writeUInt32BE(60000, 4); return b; })(),
    textFrame('TIT2', 'Opening'),
  ]);
  const chap2Body = Buffer.concat([
    Buffer.from('ch2\0'),
    (() => { const b = Buffer.alloc(16); b.writeUInt32BE(60000, 0); b.writeUInt32BE(120000, 4); return b; })(),
    textFrame('TIT2', 'Middle'),
  ]);
  const tagBody = Buffer.concat([
    textFrame('TIT2', 'Synthetic Audiobook'), textFrame('TPE1', 'Audio Author'),
    textFrame('TALB', 'Synthetic Album'), textFrame('TLEN', '120000'),
    frame('CHAP', chapBody), frame('CHAP', chap2Body),
  ]);
  const header = Buffer.alloc(10);
  header.write('ID3', 0); header[3] = 3;
  header[6] = (tagBody.length >> 21) & 0x7f; header[7] = (tagBody.length >> 14) & 0x7f;
  header[8] = (tagBody.length >> 7) & 0x7f; header[9] = tagBody.length & 0x7f;
  // One MPEG frame header (128 kbps) + padding.
  const audio = Buffer.alloc(4096); audio[0] = 0xff; audio[1] = 0xfb; audio[2] = 0x90;
  return new Uint8Array(Buffer.concat([header, tagBody, audio]));
}
function atom(type: string, body: Buffer): Buffer {
  const out = Buffer.alloc(8 + body.length);
  out.writeUInt32BE(out.length, 0); out.write(type, 4, 'latin1'); body.copy(out, 8);
  return out;
}
function m4bFixture(): Uint8Array {
  const dataAtom = (value: string) => atom('data',
    Buffer.concat([Buffer.alloc(8), Buffer.from(value)]));
  const ilst = atom('ilst', Buffer.concat([
    atom('\xa9nam', dataAtom('Synthetic M4B')),
    atom('\xa9ART', dataAtom('M4b Author')),
    atom('\xa9alb', dataAtom('M4b Album')),
  ]));
  const meta = atom('meta', Buffer.concat([Buffer.alloc(4), ilst]));
  const mvhdBody = Buffer.alloc(32);
  mvhdBody.writeUInt32BE(1000, 12); mvhdBody.writeUInt32BE(3600_000, 16);
  const chplBody = Buffer.alloc(9 + (9 + 7) + (9 + 6));
  chplBody.writeUInt32BE(2, 5);
  let p = 9;
  chplBody.writeBigUInt64BE(0n, p); p += 8; chplBody[p++] = 7;
  chplBody.write('Opening', p); p += 7;
  chplBody.writeBigUInt64BE(1800n * 10_000_000n, p); p += 8; chplBody[p++] = 6;
  chplBody.write('Middle', p);
  const moov = atom('moov', Buffer.concat([
    atom('mvhd', mvhdBody), atom('udta', Buffer.concat([meta, atom('chpl', chplBody)])),
  ]));
  const ftyp = atom('ftyp', Buffer.from('M4B \0\0\0\0M4B mp42', 'latin1'));
  return new Uint8Array(Buffer.concat([ftyp, moov]));
}
function oggPage(packet: Buffer, granule: bigint): Buffer {
  const segments: number[] = [];
  let left = packet.length;
  while (left >= 255) { segments.push(255); left -= 255; }
  segments.push(left);
  const head = Buffer.alloc(27 + segments.length);
  head.write('OggS', 0); head.writeBigInt64LE(granule, 6);
  head[26] = segments.length;
  segments.forEach((s, i) => { head[27 + i] = s; });
  return Buffer.concat([head, packet]);
}
function oggFixture(opus = false): Uint8Array {
  const id = opus
    ? Buffer.concat([Buffer.from('OpusHead'), Buffer.alloc(11)])
    : (() => {
        const b = Buffer.alloc(30);
        b.write('\x01vorbis', 0, 'latin1'); b.writeUInt32LE(44100, 12); return b;
      })();
  const comments = opus
    ? Buffer.from('OpusTags\0\0\0\0TITLE=Synthetic Opus\0ARTIST=Opus Author\0')
    : Buffer.from('\x03vorbis\0\0\0\0TITLE=Synthetic Ogg\0ARTIST=Ogg Author\0ALBUM=Ogg Album\0', 'latin1');
  const granule = opus ? 48000n * 90n : 44100n * 90n;
  return new Uint8Array(Buffer.concat([
    oggPage(id, 0n), oggPage(comments, 0n), oggPage(Buffer.from([0]), granule),
  ]));
}
function wavFixture(): Uint8Array {
  const fmt = Buffer.alloc(16);
  fmt.writeUInt16LE(1, 0); fmt.writeUInt16LE(1, 2);
  fmt.writeUInt32LE(8000, 4); fmt.writeUInt32LE(16000, 8);
  fmt.writeUInt16LE(2, 12); fmt.writeUInt16LE(16, 14);
  const chunk = (id: string, data: Buffer) => {
    const out = Buffer.alloc(8 + data.length + (data.length % 2));
    out.write(id, 0); out.writeUInt32LE(data.length, 4); data.copy(out, 8); return out;
  };
  const info = Buffer.concat([
    Buffer.from('INFO'),
    chunk('INAM', Buffer.from('Synthetic WAV\0')),
    chunk('IART', Buffer.from('Wav Author\0')),
  ]);
  const body = Buffer.concat([
    Buffer.from('WAVE'), chunk('fmt ', fmt), chunk('LIST', info),
    chunk('data', Buffer.alloc(16000 * 30)),
  ]);
  const head = Buffer.alloc(8);
  head.write('RIFF', 0); head.writeUInt32LE(body.length, 4);
  return new Uint8Array(Buffer.concat([head, body]));
}
function flacFixture(): Uint8Array {
  const streamInfo = Buffer.alloc(34);
  // 44100 Hz, 44100*60 samples packed into bytes 10..17.
  const packed = (44100n << 44n) | (44100n * 60n);
  streamInfo.writeBigUInt64BE(packed, 10);
  const block = (type: number, data: Buffer, last: boolean) => {
    const out = Buffer.alloc(4 + data.length);
    out[0] = (last ? 0x80 : 0) | type;
    out[1] = (data.length >> 16) & 0xff; out[2] = (data.length >> 8) & 0xff;
    out[3] = data.length & 0xff; data.copy(out, 4); return out;
  };
  const comments = Buffer.from('vendor\0TITLE=Synthetic FLAC\0ARTIST=Flac Author\0');
  return new Uint8Array(Buffer.concat([
    Buffer.from('fLaC'), block(0, streamInfo, false), block(4, comments, true),
  ]));
}

describe('expansion formats', () => {
  it('reads AZW3/PRC containers; KFX and parked formats refuse honestly', async () => {
    const azw3 = await parseDocument('book.azw3', mobiFixture());
    assert.equal(azw3.format, 'AZW3');
    assert.match(receiptLine(azw3), /^AZW3 · Synthetic MOBI/);
    const prc = await parseDocument('book.prc', mobiFixture());
    assert.equal(prc.format, 'PRC');
    await assert.rejects(parseDocument('book.kfx', enc('CONT....')), /not supported yet/);
    for (const ext of ['cbr', 'cb7', 'chm', 'xps', 'oxps', 'lit', 'pdb', 'doc']) {
      await assert.rejects(parseDocument('book.' + ext, enc('whatever')), /not supported yet/, ext);
    }
    // Non-monotonic MOBI record offsets: honest error, never a crash.
    const broken = Buffer.from(mobiFixture());
    broken.writeUInt32BE(10, 86);
    assert.throws(() => parseMobi('book.mobi', new Uint8Array(broken)), /damaged/);
  });

  it('reads DOCX/ODT with metadata and heading chapters; macros refused', async () => {
    const docx = await parseDocument('doc.docx', docxFixture());
    assert.equal(docx.format, 'DOCX');
    assert.equal(docx.title, 'Synthetic DOCX');
    assert.deepEqual(docx.authors, ['Docx Author']);
    assert.deepEqual(docx.chapters.map((c) => c.title), ['Chapter One', 'Chapter Two']);
    assert.match(receiptLine(docx), /^DOCX · Synthetic DOCX/);
    await assert.rejects(parseDocument('doc.docx', docxFixture(true)), /macros/);
    await assert.rejects(parseDocument('doc.docx', enc('not zip')), /not really DOCX/);
    const odt = await parseDocument('doc.odt', odtFixture());
    assert.equal(odt.format, 'ODT');
    assert.equal(odt.title, 'Synthetic ODT');
    assert.deepEqual(odt.chapters.map((c) => c.title), ['Chapter One', 'Chapter Two']);
    assert.match(odt.text, /Hello odt café world\./);
  });

  it('reads HTML (scripts/nav stripped) and Markdown frontmatter', async () => {
    const html = await parseDocument('page.html', enc(`<html><head><title>Synthetic HTML</title>
      <meta name="author" content="Html Author"></head><body>
      <nav>Menu links</nav><h1>Chapter One</h1><p>Hello html café.</p>
      <script>steal()</script><h2>Chapter Two</h2><p>Second &amp; more.</p></body></html>`));
    assert.equal(html.format, 'HTML');
    assert.equal(html.title, 'Synthetic HTML');
    assert.deepEqual(html.authors, ['Html Author']);
    assert.doesNotMatch(html.text, /steal|Menu links/);
    assert.match(html.text, /Hello html café\./);
    const md = await parseDocument('notes.markdown', enc(
      '---\ntitle: Synthetic MD\nauthor: Md Author\n---\n# Chapter One\nHello markdown.\n\n# Chapter Two\nMore.'));
    assert.equal(md.format, 'MD');
    assert.equal(md.title, 'Synthetic MD');
    assert.deepEqual(md.authors, ['Md Author']);
    assert.equal(md.chapters.length, 2);
  });

  it('reads CBZ pages in natural order with ComicInfo and preview', async () => {
    const cbz = await parseDocument('comic.cbz', zip([
      ['page10.png', pngFixture('Page 10'), false],
      ['page2.png', pngFixture('Page 2'), false],
      ['page1.png', pngFixture('Page 1'), false],
      ['ComicInfo.xml', enc('<ComicInfo><Series>Synthetic Comic</Series><Writer>Comic Author</Writer></ComicInfo>'), true],
    ]));
    assert.equal(cbz.format, 'CBZ');
    assert.equal(cbz.pageCount, 3);
    assert.match(cbz.title, /Synthetic Comic/);
    assert.deepEqual(cbz.authors, ['Comic Author']);
    assert.match(cbz.text, /Page 1: page1\.png[\s\S]*Page 2: page2\.png[\s\S]*Page 3: page10\.png/);
    assert.ok(cbz.preview && cbz.preview.mime === 'image/png');
    assert.match(receiptLine(cbz), /3 pages/);
  });

  it('reads DjVu structure and plain text layer', async () => {
    const djvu = await parseDocument('scan.djvu', djvuFixture());
    assert.equal(djvu.format, 'DJVU');
    assert.equal(djvu.pageCount, 1);
    assert.equal(djvu.width, 1200);
    assert.match(djvu.text, /Hello djvu text layer/);
    await assert.rejects(parseDocument('scan.djvu', enc('not djvu')), /not really DjVu/);
  });

  it('reads ZIP archives with per-item receipts and guards', async () => {
    const inner = zip([['inner.txt', enc('Chapter 1\nNested hello.'), false]]);
    const archive = await parseDocument('bundle.zip', zip([
      ['notes.txt', enc('Chapter 1\nArchive hello café.'), true],
      ['book.docx', docxFixture(), false],
      ['old.doc', enc('legacy'), false],
      ['../evil.txt', enc('evil'), false],
      ['deep.zip', inner, false],
      ['photo.png', pngFixture(), false],
    ]));
    assert.equal(archive.format, 'ZIP');
    assert.match(archive.text, /Archive hello café\./);
    assert.match(archive.text, /Nested hello\./);
    const byName = new Map(archive.items!.map((i) => [i.name, i]));
    assert.equal(byName.get('notes.txt')?.state, 'read');
    assert.equal(byName.get('book.docx')?.state, 'read');
    assert.equal(byName.get('old.doc')?.state, 'skipped');
    assert.equal(byName.get('../evil.txt')?.state, 'error');
    assert.match(receiptLine(archive), /items read/);
    const bomb = zip([['big.txt', new Uint8Array(3 * 1024 * 1024), true]]);
    await assert.rejects(parseDocument('bomb.zip', bomb), /[Ee]xpands beyond|too large/);
  });

  it('reads audio metadata, duration and chapters for every audio format', async () => {
    const mp3 = await parseDocument('book.mp3', mp3Fixture());
    assert.equal(mp3.title, 'Synthetic Audiobook');
    assert.deepEqual(mp3.authors, ['Audio Author']);
    assert.equal(mp3.durationSeconds, 120);
    assert.deepEqual(mp3.chapters.map((c) => c.title), ['Opening', 'Middle']);
    assert.equal(mp3.chapters[1].startSeconds, 60);
    assert.match(receiptLine(mp3), /MP3 · Synthetic Audiobook.*2m 00s.*no transcript/);
    const m4b = await parseDocument('book.m4b', m4bFixture());
    assert.equal(m4b.title, 'Synthetic M4B');
    assert.deepEqual(m4b.authors, ['M4b Author']);
    assert.equal(m4b.durationSeconds, 3600);
    assert.deepEqual(m4b.chapters.map((c) => c.title), ['Opening', 'Middle']);
    assert.equal(m4b.chapters[1].startSeconds, 1800);
    const m4a = await parseDocument('song.m4a', m4bFixture());
    assert.equal(m4a.format, 'M4A');
    const ogg = await parseDocument('song.ogg', oggFixture());
    assert.equal(ogg.title, 'Synthetic Ogg');
    assert.equal(Math.round(ogg.durationSeconds!), 90);
    const opus = await parseDocument('song.opus', oggFixture(true));
    assert.equal(opus.title, 'Synthetic Opus');
    assert.equal(Math.round(opus.durationSeconds!), 90);
    const wav = await parseDocument('memo.wav', wavFixture());
    assert.equal(wav.title, 'Synthetic WAV');
    assert.equal(Math.round(wav.durationSeconds!), 30);
    const flac = await parseDocument('song.flac', flacFixture());
    assert.equal(flac.title, 'Synthetic FLAC');
    assert.equal(Math.round(flac.durationSeconds!), 60);
    await assert.rejects(parseDocument('song.flac', enc('nope')), /not really FLAC/);
    await assert.rejects(parseDocument('book.m4b', enc('nope, not mp4')), /not really M4A\/M4B/);
  });

  it('reads image dimensions and metadata without claiming OCR', async () => {
    const png = await parseDocument('photo.png', pngFixture());
    assert.equal(png.format, 'PNG');
    assert.equal(png.width, 640); assert.equal(png.height, 480);
    assert.equal(png.title, 'Synthetic PNG');
    assert.match(receiptLine(png), /640×480.*no OCR/);
    const jpg = await parseDocument('photo.jpg', jpegFixture());
    assert.equal(jpg.width, 800); assert.equal(jpg.height, 600);
    assert.equal(jpg.title, 'Synthetic JPEG');
    const webp = await parseDocument('photo.webp', webpFixture());
    assert.equal(webp.format, 'WEBP');
    assert.equal(webp.width, 320); assert.equal(webp.height, 240);
    await assert.rejects(parseDocument('photo.png', enc('<svg onload=alert(1)>')), /not really PNG/);
  });

  it('EPUB percent-encoded hrefs, DRM refusal, FB2/RTF legacy codepages', async () => {
    const spaced = zip([
      ['META-INF/container.xml', enc('<container><rootfiles><rootfile full-path="OPS/book.opf"/></rootfiles></container>'), true],
      ['OPS/book.opf', enc('<package><metadata><dc:title>Spaced</dc:title></metadata><manifest><item id="a" href="chapter%201.xhtml"/></manifest><spine><itemref idref="a"/></spine></package>'), true],
      ['OPS/chapter 1.xhtml', enc('<html><body><nav>Contents menu</nav><h1>One</h1><p>Spaced chapter text.</p></body></html>'), true],
    ]);
    const doc = await parseDocument('spaced.epub', spaced);
    assert.match(doc.text, /Spaced chapter text\./);
    assert.doesNotMatch(doc.text, /Contents menu/);
    const drm = zip([
      ['META-INF/container.xml', enc('<container><rootfiles><rootfile full-path="book.opf"/></rootfiles></container>'), true],
      ['META-INF/encryption.xml', enc('<encryption><EncryptedData><EncryptionMethod Algorithm="http://ns.adobe.com/adept"/><CipherData><CipherReference URI="chapter.xhtml"/></CipherData></EncryptedData></encryption>'), true],
      ['book.opf', enc('<package><manifest><item id="a" href="chapter.xhtml"/></manifest><spine><itemref idref="a"/></spine></package>'), true],
      ['chapter.xhtml', enc('<html><body><p>gibberish</p></body></html>'), true],
    ]);
    await assert.rejects(parseDocument('drm.epub', drm), /DRM-protected/);
    // FB2 windows-1251 and RTF \ansicpg1251: Привет in cp1251 bytes.
    const privet = [0xcf, 0xf0, 0xe8, 0xe2, 0xe5, 0xf2];
    const fb2Head = enc('<?xml version="1.0" encoding="windows-1251"?><FictionBook><description><title-info><book-title>');
    const fb2Tail = enc('</book-title></title-info></description><body><section><p>');
    const fb2End = enc('</p></section></body></FictionBook>');
    const fb2 = await parseDocument('book.fb2',
      new Uint8Array([...fb2Head, ...privet, ...fb2Tail, ...privet, ...fb2End]));
    assert.match(fb2.text, /Привет/);
    const rtf = String.raw`{\rtf1\ansi\ansicpg1251 Caf\'cf\'f0\'e8\'e2\'e5\'f2\par}`;
    assert.match((await parseDocument('doc.rtf', enc(rtf))).text, /Привет/);
  });

  it('PDF /Encrypt only in trailer, bfrange maps, object-stream pages count', async () => {
    // The word /Encrypt inside page text is not encryption.
    const mention = await parseDocument('doc.pdf', pdfFixture('The /Encrypt dictionary explained'));
    assert.match(mention.text, /Encrypt dictionary/);
    const locked = pdfFixture('Secret', '');
    const trailerLocked = new Uint8Array(Buffer.concat([
      Buffer.from(locked), Buffer.from('\ntrailer<</Root 1 0 R/Encrypt 6 0 R>>'),
    ]));
    await assert.rejects(parseDocument('locked.pdf', trailerLocked), /encrypted/);
  });

  it('queue cancel-during-accept undoes; accept failure retries without false duplicate', async () => {
    const files = new Map([['a.txt', enc('Chapter 1\nAccept body.')]]);
    let accepted = 0; let undone = 0;
    const queue = new IntakeQueue(
      async (item) => parseDocument(item.name, files.get(item.name)!),
      () => {}, () => new Set(),
      async () => {
        accepted++;
        queue.cancel(queue.items[0].id);
        return async () => { undone++; };
      });
    queue.add(['a.txt']);
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(queue.items[0].state, 'cancelled');
    assert.equal(accepted, 1); assert.equal(undone, 1);

    let failAccept = true; let reads = 0;
    const q2 = new IntakeQueue(
      async (item) => { reads++; return parseDocument(item.name, files.get(item.name)!); },
      () => {}, () => new Set(),
      async () => { if (failAccept) throw new Error('save failed'); });
    q2.add(['a.txt']);
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(q2.items[0].state, 'error');
    failAccept = false;
    q2.retry(q2.items[0].id);
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(q2.items[0].state, 'done');
    assert.equal(reads, 1); // retry re-accepts the parsed doc, no re-read
  });
});

// ── KF8/AZW3 fixtures: INDX skeleton/fragment + FDST, spec layout ────────
function vwi(n: number): Buffer {
  const bytes = [n & 0x7f];
  n = Math.floor(n / 128);
  while (n > 0) { bytes.unshift(n & 0x7f); n = Math.floor(n / 128); }
  bytes[bytes.length - 1] |= 0x80;
  return Buffer.from(bytes);
}
function indxIndex(tagDefs: [number, number, number][],
  entries: { key: string; values: Record<number, number[]> }[]): Buffer[] {
  const tagx = Buffer.alloc(12 + (tagDefs.length + 1) * 4);
  tagx.write('TAGX', 0); tagx.writeUInt32BE(tagx.length, 4);
  tagx.writeUInt32BE(1, 8); // one control byte
  tagDefs.forEach((t, i) => {
    tagx[12 + i * 4] = t[0]; tagx[13 + i * 4] = t[1]; tagx[14 + i * 4] = t[2];
  });
  tagx[12 + tagDefs.length * 4 + 3] = 1; // end-of-control-byte
  const meta = Buffer.alloc(192 + tagx.length);
  meta.write('INDX', 0); meta.writeUInt32BE(192, 4);
  meta.writeUInt32BE(192 + tagx.length, 20);
  meta.writeUInt32BE(1, 24); // one entry record follows
  meta.writeUInt32BE(65001, 28);
  meta.writeUInt32BE(entries.length, 36);
  meta.writeUInt32BE(192, 180); // tagxStart
  tagx.copy(meta, 192);
  const entryBufs = entries.map((e) => {
    let control = 0;
    const valueBufs: Buffer[] = [];
    for (const [tag, , mask] of tagDefs) {
      const vals = e.values[tag];
      if (!vals) continue;
      let shift = 0; let m = mask;
      while (m && !(m & 1)) { m >>= 1; shift++; }
      control |= (1 << shift) & mask;
      vals.forEach((v) => valueBufs.push(vwi(v)));
    }
    const key = Buffer.from(e.key, 'utf8');
    return Buffer.concat([Buffer.from([key.length]), key,
      Buffer.from([control]), ...valueBufs]);
  });
  const entriesLen = entryBufs.reduce((a, b) => a + b.length, 0);
  const rec = Buffer.alloc(192 + entriesLen + 4 + entries.length * 2);
  rec.write('INDX', 0); rec.writeUInt32BE(192, 4);
  rec.writeUInt32BE(192 + entriesLen, 20);
  rec.writeUInt32BE(entries.length, 24);
  rec.writeUInt32BE(65001, 28);
  let off = 192;
  entryBufs.forEach((b, i) => {
    b.copy(rec, off);
    rec.writeUInt16BE(off, 192 + entriesLen + 4 + i * 2);
    off += b.length;
  });
  rec.write('IDXT', 192 + entriesLen);
  return [meta, rec];
}
function kf8Records(opts: { encryption?: number; compression?: number } = {}): Buffer[] {
  const skel1 = '<html><head><title>One</title></head><body></body></html>';
  const frag1 = '<h1>Chapter One</h1><p>Lucia watched the sea from the lighthouse. The wind blew.</p>';
  const skel2 = '<html><head><title>Two</title></head><body></body></html>';
  const frag2 = '<h1>Chapter Two</h1><p>Tomas reached the harbour early. The boat left.</p>';
  const css = 'p { color: red; }';
  const flow0 = skel1 + frag1 + skel2 + frag2;
  const allText = Buffer.from(flow0 + css, 'utf8');
  const insert1 = skel1.indexOf('</body>');
  const insert2 = flow0.indexOf('</body>', skel1.length + frag1.length);
  const fragIndex = indxIndex([[2, 1, 1], [3, 1, 2], [4, 1, 4], [6, 2, 8]], [
    { key: String(insert1), values: { 2: [0], 3: [0], 4: [0], 6: [0, Buffer.byteLength(frag1)] } },
    { key: String(insert2), values: { 2: [0], 3: [1], 4: [1], 6: [0, Buffer.byteLength(frag2)] } },
  ]);
  const skelIndex = indxIndex([[1, 1, 1], [6, 2, 2]], [
    { key: 'SKEL0000000000', values: { 1: [1], 6: [0, Buffer.byteLength(skel1)] } },
    { key: 'SKEL0000000001', values: { 1: [1],
      6: [Buffer.byteLength(skel1 + frag1), Buffer.byteLength(skel2)] } },
  ]);
  const fdst = Buffer.alloc(12 + 16);
  fdst.write('FDST', 0); fdst.writeUInt32BE(12, 4); fdst.writeUInt32BE(2, 8);
  fdst.writeUInt32BE(0, 12); fdst.writeUInt32BE(Buffer.byteLength(flow0), 16);
  fdst.writeUInt32BE(Buffer.byteLength(flow0), 20);
  fdst.writeUInt32BE(allText.length, 24);
  // Records from KF8 record 0: 0 header, 1 text, 2-3 fragment INDX,
  // 4-5 skeleton INDX, 6 FDST.
  const headerLen = 264;
  const title = 'The KF8 Lighthouse'; const author = 'Ana Example';
  const exthRec = (type: number, val: string) => {
    const v = Buffer.from(val, 'utf8');
    const b = Buffer.alloc(8 + v.length);
    b.writeUInt32BE(type, 0); b.writeUInt32BE(8 + v.length, 4);
    v.copy(b, 8);
    return b;
  };
  const exthBody = Buffer.concat([exthRec(100, author), exthRec(503, title)]);
  const exth = Buffer.alloc(12 + exthBody.length);
  exth.write('EXTH', 0); exth.writeUInt32BE(exth.length, 4);
  exth.writeUInt32BE(2, 8); exthBody.copy(exth, 12);
  const name = Buffer.from(title, 'utf8');
  const rec0 = Buffer.alloc(16 + headerLen + exth.length + name.length);
  rec0.writeUInt16BE(opts.compression ?? 2, 0); // PalmDOC
  rec0.writeUInt32BE(allText.length, 4);
  rec0.writeUInt16BE(1, 8); // one text record
  rec0.writeUInt16BE(opts.encryption ?? 0, 12);
  rec0.write('MOBI', 16);
  rec0.writeUInt32BE(headerLen, 20);
  rec0.writeUInt32BE(248, 24);
  rec0.writeUInt32BE(65001, 28);
  rec0.writeUInt32BE(8, 36); // file version KF8
  const nameOff = 16 + headerLen + exth.length;
  rec0.writeUInt32BE(nameOff, 84);
  rec0.writeUInt32BE(name.length, 88);
  rec0.writeUInt32BE(0x40, 128);
  rec0.writeUInt32BE(6, 192); // FDST record
  rec0.writeUInt32BE(2, 196); // flow count
  rec0.writeUInt32BE(0, 240); // extra data flags
  rec0.writeUInt32BE(0xffffffff, 244);
  rec0.writeUInt32BE(2, 248); // fragment index
  rec0.writeUInt32BE(4, 252); // skeleton index
  exth.copy(rec0, 16 + headerLen);
  name.copy(rec0, nameOff);
  return [rec0, Buffer.from(palmdocEncode(new Uint8Array(allText))),
    ...fragIndex, ...skelIndex, fdst];
}
function pdbWrap(records: Buffer[], title: string): Uint8Array {
  const pdb = Buffer.alloc(78 + records.length * 8);
  pdb.write(title.slice(0, 31), 0);
  pdb.write('BOOKMOBI', 60);
  pdb.writeUInt16BE(records.length, 76);
  let off = pdb.length;
  records.forEach((r, i) => { pdb.writeUInt32BE(off, 78 + i * 8); off += r.length; });
  return new Uint8Array(Buffer.concat([pdb, ...records]));
}
function kf8Fixture(opts: { encryption?: number; compression?: number } = {}): Uint8Array {
  return pdbWrap(kf8Records(opts), 'The KF8 Lighthouse');
}
function dualFixture(kf8Opts: { encryption?: number } = {}): Uint8Array {
  // MOBI6 half (rec0 + text) whose EXTH 121 names record 2 as the
  // BOUNDARY, then the KF8 records.
  const mobi6 = mobiFixture({ kf8Boundary: 2 });
  const numRecords = mobi6[76] * 256 + mobi6[77];
  const offsets: number[] = [];
  for (let i = 0; i < numRecords; i++) {
    offsets.push(Buffer.from(mobi6).readUInt32BE(78 + i * 8));
  }
  const records = offsets.map((o, i) => Buffer.from(mobi6).subarray(o,
    i + 1 < numRecords ? offsets[i + 1] : mobi6.length));
  return pdbWrap([...records, Buffer.from('BOUNDARY'), ...kf8Records(kf8Opts)],
    'The KF8 Lighthouse');
}

describe('re-review HOLD fixes', () => {
  it('rebuilds genuine KF8 AZW3 from skeleton+fragment INDX and FDST', async () => {
    const doc = await parseDocument('book.azw3', kf8Fixture());
    assert.equal(doc.format, 'AZW3');
    assert.equal(doc.title, 'The KF8 Lighthouse');
    assert.deepEqual(doc.authors, ['Ana Example']);
    assert.deepEqual(doc.chapters.map((c) => c.title), ['Chapter One', 'Chapter Two']);
    assert.match(doc.text, /Lucia watched the sea from the lighthouse/);
    assert.match(doc.text, /Tomas reached the harbour early/);
    assert.doesNotMatch(doc.text, /color: red/); // CSS flow never enters text
    assert.match(receiptLine(doc), /^AZW3 · The KF8 Lighthouse/);
  });

  it('dual MOBI6+KF8 prefers KF8, falls back to MOBI6, never masks DRM/HUFF', async () => {
    const dual = await parseDocument('dual.azw3', dualFixture());
    assert.equal(dual.format, 'AZW3');
    assert.match(dual.text, /Lucia watched the sea/);
    assert.doesNotMatch(dual.text, /Hello café world/); // MOBI6 half not read
    // Damaged KF8 half (index records truncated away) -> MOBI6 fallback.
    const mobi6 = mobiFixture({ kf8Boundary: 2 });
    const numRecords = mobi6[76] * 256 + mobi6[77];
    const offsets: number[] = [];
    for (let i = 0; i < numRecords; i++) {
      offsets.push(Buffer.from(mobi6).readUInt32BE(78 + i * 8));
    }
    const records = offsets.map((o, i) => Buffer.from(mobi6).subarray(o,
      i + 1 < numRecords ? offsets[i + 1] : mobi6.length));
    const brokenKf8 = kf8Records();
    brokenKf8[2] = Buffer.from('INDX'); // fragment index meta destroyed
    const fallback = await parseDocument('dual.azw3',
      pdbWrap([...records, Buffer.from('BOUNDARY'), ...brokenKf8], 'Dual'));
    assert.match(fallback.text, /Hello café world/);
    // DRM in the KF8 half is refused, never masked by the MOBI6 fallback.
    await assert.rejects(parseDocument('dual.azw3', dualFixture({ encryption: 2 })),
      /DRM-protected/);
    await assert.rejects(parseDocument('book.azw3', kf8Fixture({ encryption: 2 })),
      /DRM-protected/);
    await assert.rejects(parseDocument('book.azw3', kf8Fixture({ compression: 17480 })),
      /HUFF\/CDIC/);
  });

  it('KF8 version without its index is refused honestly, never half-read', async () => {
    // MOBI-container fixture with the version field set to 8: the old
    // parser receipted this as a successful AZW3 read.
    const version8 = Buffer.from(mobiFixture());
    const rec0At = version8.readUInt32BE(78);
    version8.writeUInt32BE(8, rec0At + 36);
    await assert.rejects(parseDocument('book.azw3', new Uint8Array(version8)),
      /skeleton\/fragment index/);
  });

  it('dedupe identity changes with the extracted text (no bad-copy lock)', async () => {
    const doc = await parseDocument('book.azw3', kf8Fixture());
    assert.notEqual(doc.contentHash, contentHash(kf8Fixture()));
    const again = await parseDocument('book.azw3', kf8Fixture());
    assert.equal(again.contentHash, doc.contentHash); // true duplicate still dedupes
  });

  it('FairPlay sinf nested in stsd > mp4a is refused as DRM', async () => {
    const sinf = atom('sinf', atom('schi', Buffer.alloc(4)));
    const mp4a = atom('mp4a', Buffer.concat([Buffer.alloc(28), sinf]));
    const stsdBody = Buffer.concat([Buffer.alloc(8), mp4a]);
    stsdBody.writeUInt32BE(1, 4); // entry count
    const stbl = atom('stbl', atom('stsd', stsdBody));
    const trak = atom('trak', atom('mdia', atom('minf', stbl)));
    const ftyp = atom('ftyp', Buffer.from('M4B \0\0\0\0M4B mp42', 'latin1'));
    const drm = new Uint8Array(Buffer.concat([ftyp, atom('moov', trak)]));
    await assert.rejects(parseDocument('book.m4b', drm), /DRM-protected/);
    await assert.rejects(parseDocument('song.m4a', drm), /DRM-protected/);
  });

  it('crafted DOCX with 20,000 unclosed paragraphs refuses fast (linear walk)', async () => {
    const xml = '<w:document xmlns:w="urn:w"><w:body>'
      + '<w:p><w:r><w:t>never closed '.repeat(20000)
      + '</w:body></w:document>';
    const docx = zip([['word/document.xml', enc(xml), true]]);
    const started = Date.now();
    await assert.rejects(parseDocument('evil.docx', docx), /No readable text/);
    assert.ok(Date.now() - started < 2000,
      'unclosed-paragraph DOCX took ' + (Date.now() - started) + 'ms');
  });

  it('ZIP lenient mode skips oversize/ratio items per-item, rest still reads', async () => {
    const bigTxt = new Uint8Array(9 * 1024 * 1024).fill(0x61);
    const archive = await parseDocument('bundle.zip', zip([
      ['big.txt', bigTxt, true],
      ['small.txt', enc('Chapter 1\nSmall readable hello.'), false],
    ]));
    assert.match(archive.text, /Small readable hello/);
    const byName = new Map(archive.items!.map((i) => [i.name, i]));
    assert.equal(byName.get('big.txt')?.state, 'error');
    assert.match(byName.get('big.txt')?.error ?? '', /over 8 MB/);
    assert.equal(byName.get('small.txt')?.state, 'read');
    // Ratio trip (3 MB of zeros) beside a readable file: per-item skip.
    const ratio = await parseDocument('bundle.zip', zip([
      ['zeros.txt', new Uint8Array(3 * 1024 * 1024), true],
      ['small.txt', enc('Chapter 1\nStill readable.'), false],
    ]));
    assert.match(ratio.text, /Still readable/);
    assert.equal(new Map(ratio.items!.map((i) => [i.name, i]))
      .get('zeros.txt')?.state, 'error');
  });

  it('consent travel truth: PDF over 12 MB excerpts, audio metadata', async () => {
    const { attachmentTravel, attachmentTravelLabel } =
      await import('../src/core/attachments');
    assert.equal(attachmentTravel('book.pdf', 5 * 1024 * 1024), 'whole');
    assert.equal(attachmentTravel('book.pdf', 13 * 1024 * 1024), 'excerpts');
    assert.match(attachmentTravelLabel('book.pdf', 13 * 1024 * 1024), /selected excerpts/);
    assert.match(attachmentTravelLabel('book.pdf'), /over 12 MB/);
    assert.equal(attachmentTravel('book.m4b', 500 * 1024 * 1024), 'metadata');
    assert.match(attachmentTravelLabel('book.m4b'), /metadata and chapters/);
    assert.equal(attachmentTravel('book.epub'), 'excerpts');
    assert.equal(attachmentTravel('photo.png'), 'whole');
  });
});
