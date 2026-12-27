// Local-first document intake: PDF, MOBI, TXT, EPUB, RTF and FB2 are read
// on this device, with no dependency and no network. Imported text stays
// local until the user explicitly chooses a provider for a question.
// Every parser is bounded (file, expanded archive, extracted text) and
// refuses content that does not match its type, DRM/encryption, external
// XML entities, archive traversal and script-bearing markup.

export type DocFormat = 'PDF' | 'MOBI' | 'TXT' | 'EPUB' | 'RTF' | 'FB2';
export interface DocChapter { title: string; text: string }
export interface ParsedDocument {
  format: DocFormat; fileName: string; byteSize: number; contentHash: string;
  title: string; authors: string[]; language?: string;
  pageCount?: number; chapters: DocChapter[]; text: string; chars: number;
}
export const MAX_DOC_BYTES = 50 * 1024 * 1024;
export const MAX_DOC_TEXT = 2_000_000;
const MAX_EXPANDED = 32 * 1024 * 1024;
const MAX_ENTRY = 8 * 1024 * 1024;
const MAX_ENTRIES = 2000;
export const DOCUMENT_EXTS = ['pdf', 'mobi', 'txt', 'epub', 'rtf', 'fb2'] as const;
export const DOCUMENT_ACCEPT = DOCUMENT_EXTS.map((e) => '.' + e).join(',');
export function documentExt(name: string): string {
  return name.split('.').pop()?.toLowerCase() ?? '';
}
export function isDocumentName(name: string): boolean {
  return (DOCUMENT_EXTS as readonly string[]).includes(documentExt(name));
}
/** Dedupe fingerprint only (not a security hash): FNV-1a over all bytes. */
export function contentHash(bytes: Uint8Array): string {
  let h1 = 0x811c9dc5, h2 = 0x01000193 ^ bytes.length;
  for (let i = 0; i < bytes.length; i++) {
    h1 = Math.imul(h1 ^ bytes[i], 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (bytes[i] + i), 0x85ebca6b) >>> 0;
  }
  return bytes.length + ':' + h1.toString(16) + h2.toString(16);
}
export function receiptLine(doc: ParsedDocument): string {
  const bits = [doc.format, doc.title];
  if (doc.authors.length) bits.push('by ' + doc.authors.join(', '));
  if (doc.pageCount) bits.push(doc.pageCount + (doc.pageCount === 1 ? ' page' : ' pages'));
  if (doc.chapters.length > 1) bits.push(doc.chapters.length + ' chapters');
  bits.push(doc.chars.toLocaleString() + ' characters');
  bits.push('read locally, nothing uploaded');
  return bits.join(' · ');
}

function fail(msg: string): never { throw new Error(msg); }
function cleanTitle(raw: string | undefined, fallback: string): string {
  const t = (raw ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300);
  return t || fallback.replace(/\.[^.]+$/, '') || 'Untitled document';
}
function finish(format: DocFormat, name: string, bytes: Uint8Array, title: string,
  authors: string[], chapters: DocChapter[], extra: Partial<ParsedDocument> = {}): ParsedDocument {
  const kept = chapters.map((c) => ({ title: cleanTitle(c.title, 'Section'), text: c.text.trim() }))
    .filter((c) => c.text);
  if (!kept.length) fail('No readable text found in ' + name + '.');
  const text = kept.map((c) => (kept.length > 1 ? '## ' + c.title + '\n\n' : '') + c.text).join('\n\n');
  if (text.length > MAX_DOC_TEXT) fail('Extracted text exceeds 2 MB. Split the document first.');
  return {
    format, fileName: name, byteSize: bytes.length, contentHash: contentHash(bytes),
    title: cleanTitle(title, name),
    authors: [...new Set(authors.map((a) => cleanTitle(a, '')).filter(Boolean))].slice(0, 10),
    chapters: kept, text, chars: text.length, ...extra,
  };
}
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (m, body: string) => {
    if (body[0] === '#') {
      const n = body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    const named: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–', hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”' };
    return named[body] ?? m;
  });
}
function htmlToText(html: string): string {
  let s = html.replace(/<!--[\s\S]*?-->/g, ' ');
  for (const tag of ['script', 'style', 'iframe', 'object', 'noscript', 'svg', 'head']) {
    s = s.replace(new RegExp('<' + tag + '\\b[\\s\\S]*?</' + tag + '\\s*>', 'gi'), ' ');
  }
  s = s.replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|blockquote|tr|section|article)\s*>/gi, '\n\n')
    .replace(/<[^>]+>/g, ' ');
  return decodeEntities(s).replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
function guardXml(xml: string, what: string): void {
  if (/<!DOCTYPE[^>]*(\[|SYSTEM|PUBLIC)/i.test(xml) || /<!ENTITY/i.test(xml)) {
    fail(what + ' declares external XML entities, so it was not read.');
  }
}
function tagText(xml: string, tag: string): string | undefined {
  const m = xml.match(new RegExp('<(?:[\\w-]+:)?' + tag + '\\b[^>]*>([\\s\\S]*?)</(?:[\\w-]+:)?' + tag + '\\s*>', 'i'));
  return m ? decodeEntities(m[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim() : undefined;
}
async function inflate(bytes: Uint8Array, format: 'deflate' | 'deflate-raw', limit: number): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') fail('This device cannot expand compressed documents yet.');
  const stream = new Blob([bytes as BlobPart]).stream()
    .pipeThrough(new DecompressionStream(format));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = []; let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) { await reader.cancel().catch(() => {}); fail('This document expands beyond the safe limit.'); }
    chunks.push(value);
  }
  const out = new Uint8Array(total); let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

// ── TXT: UTF-8 / UTF-16 / UTF-32 BOMs, BOM-less UTF-16, legacy 1252 ────────
export function decodeTextBytes(bytes: Uint8Array): string {
  const bom = (a: number[]) => a.every((b, i) => bytes[i] === b);
  if (bom([0xef, 0xbb, 0xbf])) return new TextDecoder('utf-8').decode(bytes.subarray(3));
  if (bom([0xff, 0xfe, 0, 0]) || bom([0, 0, 0xfe, 0xff])) {
    const le = bytes[0] === 0xff; let out = '';
    for (let i = 4; i + 3 < bytes.length; i += 4) {
      const n = le ? bytes[i] | bytes[i + 1] << 8 | bytes[i + 2] << 16 | bytes[i + 3] << 24
        : bytes[i] << 24 | bytes[i + 1] << 16 | bytes[i + 2] << 8 | bytes[i + 3];
      if (n > 0 && n < 0x110000) out += String.fromCodePoint(n);
    }
    return out;
  }
  if (bom([0xff, 0xfe])) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  if (bom([0xfe, 0xff])) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  // BOM-less UTF-16: NULs concentrated on one side.
  let evenNul = 0, oddNul = 0; const sample = Math.min(bytes.length, 4096);
  for (let i = 0; i < sample; i++) if (bytes[i] === 0) (i % 2 ? oddNul++ : evenNul++);
  if (oddNul > sample / 8 && evenNul === 0) return new TextDecoder('utf-16le').decode(bytes);
  if (evenNul > sample / 8 && oddNul === 0) return new TextDecoder('utf-16be').decode(bytes);
  if (bytes.includes(0)) fail('That text file contains binary data, so it was not read.');
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { return new TextDecoder('windows-1252').decode(bytes); }
}
function splitChapters(text: string): DocChapter[] {
  const lines = text.split(/\r\n|\r|\n/);
  const chapters: DocChapter[] = []; let title = 'Main'; let buf: string[] = [];
  const flush = () => { if (buf.join('').trim()) chapters.push({ title, text: buf.join('\n') }); buf = []; };
  for (const line of lines) {
    const m = line.match(/^\s{0,3}(#{1,3}\s+.+|(?:chapter|part|book)\s+(?:\d+|[ivxlc]+)\b.*)$/i);
    if (m && line.trim().length < 120) { flush(); title = line.replace(/^#+\s*/, '').trim(); }
    else buf.push(line);
  }
  flush();
  // A lone title line before Chapter 1 is not a chapter of its own.
  if (chapters.length > 1 && chapters[0].title === 'Main'
    && chapters[0].text.trim().split('\n').filter(Boolean).length <= 1) chapters.shift();
  return chapters.length ? chapters : [{ title: 'Main', text }];
}
function parseTxt(name: string, bytes: Uint8Array): ParsedDocument {
  const text = decodeTextBytes(bytes).replace(/\u0000/g, '');
  const first = text.split('\n').map((l) => l.trim()).find(Boolean);
  return finish('TXT', name, bytes, first && first.length < 120 ? first : '', [], splitChapters(text));
}

// ── RTF: group/destination-aware tokenizer ─────────────────────────────────
const RTF_SKIP = new Set(['fonttbl', 'colortbl', 'stylesheet', 'info', 'pict', 'object', 'header', 'footer',
  'footnote', 'annotation', 'generator', 'themedata', 'colorschememapping', 'latentstyles', 'datastore']);
export function parseRtf(name: string, bytes: Uint8Array): ParsedDocument {
  const raw = new TextDecoder('windows-1252').decode(bytes);
  if (!/^\s*\{\\rtf/.test(raw)) fail('That file is not really RTF, so it was not read.');
  const title = raw.match(/\\title\s+([^{}\\]+)/)?.[1];
  const author = raw.match(/\\author\s+([^{}\\]+)/)?.[1];
  let out = ''; let ucSkip = 1; let pendingSkip = 0;
  const stack: { skip: boolean; uc: number }[] = [];
  let skip = false; let i = 0;
  while (i < raw.length) {
    const ch = raw[i];
    if (ch === '{') { stack.push({ skip, uc: ucSkip }); i++; continue; }
    if (ch === '}') { const s = stack.pop(); skip = s?.skip ?? false; ucSkip = s?.uc ?? 1; i++; continue; }
    if (ch === '\\') {
      const rest = raw.slice(i + 1);
      const hex = rest.match(/^'([0-9a-fA-F]{2})/);
      if (hex) {
        if (!skip && pendingSkip === 0) out += new TextDecoder('windows-1252').decode(new Uint8Array([parseInt(hex[1], 16)]));
        else if (pendingSkip > 0) pendingSkip--;
        i += 4; continue;
      }
      const word = rest.match(/^([a-zA-Z]+)(-?\d+)? ?/);
      if (word) {
        const [, w, arg] = word; i += 1 + word[0].length;
        if (RTF_SKIP.has(w)) { skip = true; continue; }
        if (skip) continue;
        if (w === 'par' || w === 'sect' || w === 'page') out += '\n\n';
        else if (w === 'line') out += '\n';
        else if (w === 'tab') out += '\t';
        else if (w === 'uc') ucSkip = Math.max(0, parseInt(arg ?? '1', 10));
        else if (w === 'u' && arg) {
          const n = parseInt(arg, 10);
          out += String.fromCharCode(n < 0 ? n + 65536 : n);
          pendingSkip = ucSkip;
        }
        continue;
      }
      const sym = rest[0];
      if (!skip && sym && '{}\\'.includes(sym)) out += sym;
      else if (!skip && sym === '~') out += ' ';
      else if (!skip && sym === '-') out += '';
      else if (sym === '*') skip = true; // ignorable destination
      i += 2; continue;
    }
    if (!skip && ch !== '\r' && ch !== '\n') {
      if (pendingSkip > 0) pendingSkip--; else out += ch;
    }
    i++;
  }
  const text = out.replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return finish('RTF', name, bytes, title ?? '', author ? [author.trim()] : [], splitChapters(text));
}

// ── FB2: FictionBook XML, nested sections, no external entities ────────────
export function parseFb2(name: string, bytes: Uint8Array): ParsedDocument {
  let xml = decodeTextBytes(bytes);
  const enc = xml.match(/<\?xml[^>]*encoding=["']([\w-]+)["']/i)?.[1];
  if (enc && !/utf-?8/i.test(enc)) {
    try { xml = new TextDecoder(enc).decode(bytes); } catch { /* keep first decode */ }
  }
  guardXml(xml, 'This FB2 book');
  if (!/<FictionBook[\s>]/i.test(xml)) fail('That file is not really FB2, so it was not read.');
  const title = tagText(xml, 'book-title') ?? '';
  const authors: string[] = [];
  for (const m of xml.matchAll(/<author>([\s\S]*?)<\/author>/gi)) {
    const full = [tagText(m[1], 'first-name'), tagText(m[1], 'middle-name'), tagText(m[1], 'last-name')]
      .filter(Boolean).join(' ') || tagText(m[1], 'nickname');
    if (full) authors.push(full);
    if (authors.length >= 10) break;
  }
  const language = tagText(xml, 'lang');
  const body = xml.match(/<body[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? xml;
  const chapters: DocChapter[] = [];
  interface Frame { title: string; paras: string[]; seq: number }
  const stack: Frame[] = [{ title: 'Main', paras: [], seq: 0 }]; let seq = 0;
  const ordered: { seq: number; chapter: DocChapter }[] = [];
  let skipDepth = 0;
  const tokens = body.split(/(<[^>]+>)/g);
  let mode: 'title' | 'p' | null = null; let buf = '';
  for (const tok of tokens) {
    if (tok.startsWith('<')) {
      const m = tok.match(/^<\s*(\/?)\s*([\w-]+)/);
      const closing = m?.[1] === '/'; const tag = (m?.[2] ?? '').toLowerCase();
      if (tag === 'binary' || tag === 'image') { skipDepth += closing ? -1 : 1; continue; }
      if (skipDepth > 0) continue;
      if (tag === 'section' && !closing) stack.push({ title: '', paras: [], seq: ++seq });
      else if (tag === 'section' && closing) {
        const frame = stack.pop() ?? { title: '', paras: [], seq: 0 };
        if (frame.paras.length) ordered.push({ seq: frame.seq, chapter: { title: frame.title || 'Chapter ' + frame.seq, text: frame.paras.join('\n\n') } });
      } else if ((tag === 'title' || tag === 'subtitle') && !closing) { mode = 'title'; buf = ''; }
      else if ((tag === 'title' || tag === 'subtitle') && closing) {
        if (mode === 'title' && buf.trim()) stack[stack.length - 1].title = buf.replace(/\s+/g, ' ').trim();
        mode = null;
      } else if (['p', 'v', 'text-author', 'epigraph'].includes(tag) && !closing && mode !== 'title') { mode = 'p'; buf = ''; }
      else if (['p', 'v', 'text-author'].includes(tag) && closing && mode === 'p') {
        if (buf.trim()) stack[stack.length - 1].paras.push(buf.replace(/[ \t]+/g, ' ').trim());
        mode = null;
      } else if (tag === 'empty-line') stack[stack.length - 1].paras.push('');
      continue;
    }
    if (skipDepth === 0 && mode) buf += decodeEntities(tok);
  }
  chapters.push(...ordered.sort((a, b) => a.seq - b.seq).map((o) => o.chapter));
  const root = stack[0];
  if (root.paras.length && !chapters.length) chapters.push({ title: root.title || 'Main', text: root.paras.join('\n\n') });
  return finish('FB2', name, bytes, title, authors, chapters, language ? { language } : {});
}

// ── ZIP container (EPUB): central directory, traversal + bomb guards ──────
interface ZipEntry { name: string; method: number; compressed: number; size: number; offset: number }
function zipEntries(bytes: Uint8Array): ZipEntry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65536); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) fail('That archive is damaged, so it was not read.');
  const count = view.getUint16(eocd + 10, true);
  if (count > MAX_ENTRIES) fail('This archive has too many files inside it.');
  let at = view.getUint32(eocd + 16, true);
  const entries: ZipEntry[] = []; let expanded = 0;
  for (let n = 0; n < count; n++) {
    if (at + 46 > bytes.length || view.getUint32(at, true) !== 0x02014b50) fail('That archive is damaged, so it was not read.');
    const flags = view.getUint16(at + 8, true);
    const method = view.getUint16(at + 10, true);
    const compressed = view.getUint32(at + 20, true);
    const size = view.getUint32(at + 24, true);
    const nameLen = view.getUint16(at + 28, true);
    const extraLen = view.getUint16(at + 30, true);
    const commentLen = view.getUint16(at + 32, true);
    const offset = view.getUint32(at + 42, true);
    const name = new TextDecoder('utf-8').decode(bytes.subarray(at + 46, at + 46 + nameLen));
    if (flags & 1) fail('This archive is encrypted, so it was not read.');
    if (name.startsWith('/') || name.includes('\\') || name.split('/').includes('..')) {
      fail('This archive contains an unsafe file path, so it was not read.');
    }
    if (size > MAX_ENTRY && /\.(xml|opf|xhtml|html|htm|txt)$/i.test(name)) fail('A section of this book is too large to read safely.');
    expanded += size;
    if (expanded > MAX_EXPANDED) fail('This archive expands beyond the safe limit (possible zip bomb).');
    if (size > 1024 * 1024 && compressed > 0 && size / compressed > 100) {
      fail('This archive expands beyond the safe limit (possible zip bomb).');
    }
    entries.push({ name, method, compressed, size, offset });
    at += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}
async function zipRead(bytes: Uint8Array, entry: ZipEntry): Promise<Uint8Array> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const at = entry.offset;
  if (at + 30 > bytes.length || view.getUint32(at, true) !== 0x04034b50) fail('That archive is damaged, so it was not read.');
  const start = at + 30 + view.getUint16(at + 26, true) + view.getUint16(at + 28, true);
  const data = bytes.subarray(start, start + entry.compressed);
  if (entry.method === 0) return data.slice();
  if (entry.method === 8) return inflate(data, 'deflate-raw', MAX_ENTRY);
  return fail('This archive uses a compression this device cannot read.');
}
function archivePath(base: string, ref: string): string {
  const clean = ref.split('#')[0];
  if (!clean || clean.startsWith('/') || /[:\\%]/.test(clean)) fail('This book references an unsafe resource path.');
  const parts = base.split('/').filter(Boolean);
  for (const p of decodeURIComponent(clean).split('/')) {
    if (p === '..') { if (!parts.pop()) fail('This book references a path outside itself.'); }
    else if (p && p !== '.') parts.push(p);
  }
  return parts.join('/');
}

// ── EPUB: container → OPF metadata + spine chapters ────────────────────────
export async function parseEpub(name: string, bytes: Uint8Array,
  onProgress?: (label: string) => void): Promise<ParsedDocument> {
  if (!(bytes[0] === 0x50 && bytes[1] === 0x4b)) fail('That file is not really EPUB, so it was not read.');
  const entries = zipEntries(bytes);
  const byName = new Map(entries.map((e) => [e.name, e]));
  const readText = async (path: string): Promise<string> => {
    const entry = byName.get(path);
    if (!entry) fail('This book is missing a section: ' + path);
    return decodeTextBytes(await zipRead(bytes, entry!));
  };
  const container = await readText('META-INF/container.xml');
  guardXml(container, 'This EPUB book');
  const rootfile = container.match(/<rootfile\b[^>]*full-path=["']([^"']+)["']/i)?.[1];
  if (!rootfile) fail('This EPUB book has no package file.');
  const opfPath = archivePath('', rootfile);
  const base = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/')) : '';
  const opf = await readText(opfPath);
  guardXml(opf, 'This EPUB book');
  const title = tagText(opf, 'title') ?? '';
  const authors = [...opf.matchAll(/<(?:[\w-]+:)?creator\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?creator\s*>/gi)]
    .map((m) => decodeEntities(m[1].replace(/<[^>]+>/g, ' ')).trim()).filter(Boolean);
  const language = tagText(opf, 'language');
  const manifest = new Map<string, string>();
  for (const m of opf.matchAll(/<item\b[^>]*>/gi)) {
    const id = m[0].match(/\bid=["']([^"']+)["']/i)?.[1];
    const href = m[0].match(/\bhref=["']([^"']+)["']/i)?.[1];
    if (id && href) manifest.set(id, href);
  }
  const spine = [...opf.matchAll(/<itemref\b[^>]*>/gi)]
    .filter((m) => !/linear=["']no["']/i.test(m[0]))
    .map((m) => m[0].match(/\bidref=["']([^"']+)["']/i)?.[1]).filter(Boolean) as string[];
  if (!spine.length || spine.length > 1000) fail('This EPUB book must contain 1–1,000 chapters.');
  const chapters: DocChapter[] = [];
  for (let i = 0; i < spine.length; i++) {
    onProgress?.('Reading chapter ' + (i + 1) + ' of ' + spine.length + '…');
    const href = manifest.get(spine[i]);
    if (!href) fail('This EPUB book references a missing chapter.');
    const html = await readText(archivePath(base, href));
    const text = htmlToText(html);
    if (!text) continue;
    const heading = html.match(/<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]\s*>/i)?.[1]
      ?? html.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i)?.[1];
    chapters.push({ title: heading ? htmlToText(heading) : 'Chapter ' + (chapters.length + 1), text });
  }
  return finish('EPUB', name, bytes, title, authors, chapters, language ? { language } : {});
}

// ── MOBI: PalmDB + PalmDOC (none / LZ77), EXTH metadata, DRM refused ──────
function palmdocDecompress(data: Uint8Array, limit: number): Uint8Array {
  const out: number[] = []; let i = 0;
  while (i < data.length) {
    const b = data[i++];
    if (b === 0) out.push(0);
    else if (b >= 1 && b <= 8) { for (let k = 0; k < b && i < data.length; k++) out.push(data[i++]); }
    else if (b <= 0x7f) out.push(b);
    else if (b <= 0xbf) {
      if (i >= data.length) break;
      const pair = (b << 8) | data[i++];
      const distance = (pair >> 3) & 0x7ff; const length = (pair & 7) + 3;
      if (!distance || distance > out.length) fail('This MOBI book is damaged, so it was not read.');
      for (let k = 0; k < length; k++) out.push(out[out.length - distance]);
    } else { out.push(0x20, b ^ 0x80); }
    if (out.length > limit) fail('This MOBI book expands beyond the safe limit.');
  }
  return new Uint8Array(out);
}
export function parseMobi(name: string, bytes: Uint8Array): ParsedDocument {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (o: number) => view.getUint16(o, false);
  const u32 = (o: number) => view.getUint32(o, false);
  const magic = new TextDecoder('latin1').decode(bytes.subarray(60, 68));
  if (bytes.length < 78 || magic !== 'BOOKMOBI') fail('That file is not really MOBI, so it was not read.');
  const recordCount = u16(76);
  if (!recordCount || recordCount > 10000 || 78 + recordCount * 8 > bytes.length) fail('This MOBI book is damaged, so it was not read.');
  const offsets: number[] = [];
  for (let i = 0; i < recordCount; i++) offsets.push(u32(78 + i * 8));
  const record = (i: number) => bytes.subarray(offsets[i], i + 1 < recordCount ? offsets[i + 1] : bytes.length);
  const r0 = record(0);
  if (r0.length < 16) fail('This MOBI book is damaged, so it was not read.');
  const compression = u16(offsets[0]);
  const textLength = u32(offsets[0] + 4);
  const textRecords = u16(offsets[0] + 8);
  const encryption = u16(offsets[0] + 12);
  if (encryption !== 0) fail('This MOBI book is DRM-protected, so it cannot be read here. Use a DRM-free copy.');
  if (compression === 17480) fail('This MOBI book uses HUFF/CDIC compression, which is not supported yet.');
  if (compression !== 1 && compression !== 2) fail('This MOBI book uses unsupported compression (' + compression + ').');
  if (textLength > MAX_DOC_TEXT * 2) fail('This MOBI book has too much text. Split it first.');
  let title = ''; const authors: string[] = []; let language: string | undefined;
  let encoding = 'windows-1252'; let extraFlags = 0;
  if (r0.length >= 132 && new TextDecoder('latin1').decode(r0.subarray(16, 20)) === 'MOBI') {
    const headerLen = u32(offsets[0] + 20);
    encoding = u32(offsets[0] + 28) === 65001 ? 'utf-8' : 'windows-1252';
    const nameOff = u32(offsets[0] + 84); const nameLen = u32(offsets[0] + 88);
    if (nameOff + nameLen <= r0.length && nameLen < 1000) {
      title = new TextDecoder(encoding).decode(r0.subarray(nameOff, nameOff + nameLen));
    }
    if (headerLen >= 228 && r0.length >= 244) extraFlags = u16(offsets[0] + 242);
    const exthAt = 16 + headerLen;
    if ((u32(offsets[0] + 128) & 0x40) && r0.length > exthAt + 12
      && new TextDecoder('latin1').decode(r0.subarray(exthAt, exthAt + 4)) === 'EXTH') {
      let at = exthAt + 12; const end = Math.min(r0.length, exthAt + u32(offsets[0] + exthAt + 4));
      while (at + 8 <= end) {
        const type = u32(offsets[0] + at); const len = u32(offsets[0] + at + 4);
        if (len < 8 || at + len > end) break;
        const value = new TextDecoder(encoding).decode(r0.subarray(at + 8, at + len)).trim();
        if (type === 100 && value) authors.push(value);
        else if (type === 503 && value) title = value;
        else if (type === 524 && value) language = value;
        at += len;
      }
    }
  }
  const chunks: Uint8Array[] = []; let total = 0;
  for (let i = 1; i <= textRecords && i < recordCount; i++) {
    let data = record(i).slice();
    // Strip trailing index entries described by the extra-data flags.
    let end = data.length;
    for (let bit = 15; bit >= 1; bit--) {
      if (!(extraFlags & (1 << bit))) continue;
      let size = 0; let shift = 0; let at = end - 1;
      while (at >= 0 && shift < 28) {
        const b = data[at--]; size |= (b & 0x7f) << shift; shift += 7;
        if (b & 0x80) break;
      }
      end -= size;
      if (end < 0) fail('This MOBI book is damaged, so it was not read.');
    }
    if (extraFlags & 1) end -= (data[end - 1] & 3) + 1;
    if (end < 0) fail('This MOBI book is damaged, so it was not read.');
    data = data.subarray(0, end);
    const plain = compression === 2 ? palmdocDecompress(data, MAX_DOC_TEXT * 2) : data;
    total += plain.length;
    if (total > MAX_DOC_TEXT * 2) fail('This MOBI book has too much text. Split it first.');
    chunks.push(plain);
  }
  const joined = new Uint8Array(total); let at = 0;
  for (const c of chunks) { joined.set(c, at); at += c.length; }
  const html = new TextDecoder(encoding).decode(joined.subarray(0, Math.min(total, textLength || total)));
  const parts = html.split(/<mbp:pagebreak\s*\/?>/i);
  const chapters = parts.map((part, i) => {
    const heading = part.match(/<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]\s*>/i)?.[1];
    return { title: heading ? htmlToText(heading) : 'Chapter ' + (i + 1), text: htmlToText(part) };
  }).filter((c) => c.text);
  return finish('MOBI', name, bytes, title, authors, chapters, language ? { language } : {});
}

// ── PDF: text layer + Info metadata; scanned/encrypted honestly refused ──
// On Windows the native reader (with OCR) is preferred for dropped PDFs;
// this reader serves Android fallback and metadata probes everywhere.
function pdfString(raw: string): string {
  if (raw.startsWith('<')) {
    const hex = raw.slice(1, -1).replace(/\s+/g, '');
    const bytes = new Uint8Array(hex.length / 2);
    for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.substr(i * 2, 2), 16);
    if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
    return new TextDecoder('windows-1252').decode(bytes);
  }
  return raw.slice(1, -1)
    .replace(/\\([nrtbf()\\])/g, (_, c) => ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' } as Record<string, string>)[c] ?? c)
    .replace(/\\(\d{1,3})/g, (_, o) => String.fromCharCode(parseInt(o, 8)));
}
export function pdfMetadata(bytes: Uint8Array): { title: string; authors: string[]; pageCount: number } {
  const raw = new TextDecoder('latin1').decode(bytes);
  const field = (key: string) => {
    const m = raw.match(new RegExp('/' + key + '\\s*(\\((?:\\\\.|[^\\\\()])*\\)|<[0-9a-fA-F\\s]+>)'));
    return m ? pdfString(m[1]).trim() : '';
  };
  const pages = (raw.match(/\/Type\s*\/Page(?![a-zA-Z])/g) ?? []).length;
  const count = Number(raw.match(/\/Type\s*\/Pages[^>]*?\/Count\s+(\d+)/)?.[1] ?? 0);
  return { title: field('Title'), authors: field('Author') ? [field('Author')] : [], pageCount: pages || count };
}
export async function parsePdf(name: string, bytes: Uint8Array,
  onProgress?: (label: string) => void): Promise<ParsedDocument> {
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 1024));
  if (!head.includes('%PDF-')) fail('That file is not really PDF, so it was not read.');
  const raw = new TextDecoder('latin1').decode(bytes);
  if (/\/Encrypt\b/.test(raw)) fail('This PDF is encrypted or DRM-protected, so it cannot be read here.');
  const meta = pdfMetadata(bytes);
  if (meta.pageCount > 600) fail('This PDF has ' + meta.pageCount + ' pages. AnF can read up to 600; split it first.');
  const cmap = new Map<number, string>();
  const chapters: DocChapter[] = [];
  const streamRe = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null; let streams = 0;
  const pending: string[] = [];
  while ((match = streamRe.exec(raw)) && streams < 2000) {
    streams++;
    const dict = raw.slice(Math.max(0, match.index - 600), match.index);
    let data: Uint8Array = new TextEncoder().encode(match[1]);
    // latin1 round-trip: re-read exact bytes from the source buffer.
    const start = match.index + match[0].indexOf(match[1]);
    data = bytes.subarray(start, start + match[1].length);
    try {
      if (/\/FlateDecode\b/.test(dict)) data = await inflate(data, 'deflate', MAX_ENTRY);
      else if (/\/Filter\b/.test(dict)) continue;
    } catch { continue; }
    const content = new TextDecoder('latin1').decode(data);
    if (/beginbfchar|beginbfrange/.test(content)) {
      for (const m of content.matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) {
        const code = parseInt(m[1], 16);
        let text = '';
        for (let i = 0; i + 3 < m[2].length + 1; i += 4) text += String.fromCharCode(parseInt(m[2].substr(i, 4), 16));
        if (text) cmap.set(code, text);
      }
      continue;
    }
    if (!/\b(Tj|TJ)\b/.test(content)) continue;
    onProgress?.('Reading PDF text…');
    let page = '';
    const show = (token: string) => {
      if (token.startsWith('<')) {
        const hex = token.slice(1, -1).replace(/\s+/g, '');
        let text = '';
        if (cmap.size && hex.length % 4 === 0) {
          for (let i = 0; i < hex.length; i += 4) text += cmap.get(parseInt(hex.substr(i, 4), 16)) ?? '';
        }
        if (!text) text = pdfString(token);
        page += text;
      } else page += pdfString(token);
    };
    for (const m of content.matchAll(/(\((?:\\.|[^\\()])*\)|<[0-9a-fA-F\s]+>|\[[\s\S]*?\])\s*(Tj|TJ|'|")|T\*|\bTd\b|\bTD\b/g)) {
      if (!m[1]) { page += '\n'; continue; }
      if (m[1].startsWith('[')) {
        for (const part of m[1].matchAll(/(\((?:\\.|[^\\()])*\)|<[0-9a-fA-F\s]+>)|(-?\d+(?:\.\d+)?)/g)) {
          if (part[1]) show(part[1]);
          else if (Number(part[2]) < -120) page += ' ';
        }
      } else show(m[1]);
      page += ' ';
    }
    const text = page.replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim();
    if (text) pending.push(text);
  }
  pending.forEach((text, i) => chapters.push({ title: 'Page ' + (i + 1), text }));
  if (!chapters.length) {
    fail('This PDF has no selectable text (it looks scanned). Open it with the Documents picker so OCR can read it.');
  }
  return finish('PDF', name, bytes, meta.title, meta.authors, chapters,
    { pageCount: meta.pageCount || chapters.length });
}

export async function parseDocument(name: string, bytes: Uint8Array,
  onProgress?: (label: string) => void): Promise<ParsedDocument> {
  if (bytes.length > MAX_DOC_BYTES) fail('Choose a file under 50 MB.');
  if (!bytes.length) fail('That file is empty.');
  switch (documentExt(name)) {
    case 'pdf': return parsePdf(name, bytes, onProgress);
    case 'mobi': case 'azw': return parseMobi(name, bytes);
    case 'epub': return parseEpub(name, bytes, onProgress);
    case 'rtf': return parseRtf(name, bytes);
    case 'fb2': return parseFb2(name, bytes);
    case 'txt': case 'md': case 'markdown': return parseTxt(name, bytes);
    default: return fail('AnF can read PDF, MOBI, TXT, EPUB, RTF and FB2 documents.');
  }
}

// ── Intake queue: many files, progress, cancel, retry, dedupe ─────────────
export type IntakeState = 'queued' | 'reading' | 'done' | 'error' | 'duplicate' | 'cancelled';
export interface IntakeItem {
  id: number; name: string; state: IntakeState; progress: string;
  doc?: ParsedDocument; error?: string; hash?: string;
}
export class IntakeQueue {
  items: IntakeItem[] = [];
  private nextId = 1;
  private cancelled = new Set<number>();
  private running = false;
  constructor(
    private read: (item: IntakeItem, isCancelled: () => boolean) => Promise<ParsedDocument>,
    private onChange: () => void,
    private knownHashes: () => Set<string> = () => new Set(),
  ) {}
  add(names: string[], prepare?: (items: IntakeItem[]) => void): IntakeItem[] {
    const added = names.map((name) => {
      const item: IntakeItem = { id: this.nextId++, name, state: 'queued', progress: 'Waiting…' };
      this.items.push(item); return item;
    });
    prepare?.(added);
    this.onChange(); void this.pump();
    return added;
  }
  cancel(id: number): void {
    this.cancelled.add(id);
    const item = this.items.find((i) => i.id === id);
    if (item && item.state === 'queued') { item.state = 'cancelled'; item.progress = 'Cancelled.'; }
    this.onChange();
  }
  retry(id: number): void {
    const item = this.items.find((i) => i.id === id);
    if (!item || (item.state !== 'error' && item.state !== 'cancelled')) return;
    this.cancelled.delete(id);
    item.state = 'queued'; item.error = undefined; item.progress = 'Waiting…';
    this.onChange(); void this.pump();
  }
  private async pump(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      for (;;) {
        const item = this.items.find((i) => i.state === 'queued');
        if (!item) break;
        item.state = 'reading'; item.progress = 'Reading locally…'; this.onChange();
        // Snapshot before reading: accepting a document registers its hash,
        // which must not then mark that same document as a duplicate.
        const knownBefore = new Set(this.knownHashes());
        try {
          const doc = await this.read(item, () => this.cancelled.has(item.id));
          item.hash = doc.contentHash;
          if (this.cancelled.has(item.id)) { item.state = 'cancelled'; item.progress = 'Cancelled.'; }
          else if (knownBefore.has(doc.contentHash)
            || this.items.some((i) => i !== item && i.state === 'done' && i.hash === doc.contentHash)) {
            item.state = 'duplicate'; item.doc = doc;
            item.progress = 'Already in your library — not added twice.';
          } else { item.state = 'done'; item.doc = doc; item.progress = receiptLine(doc); }
        } catch (err) {
          if (this.cancelled.has(item.id)) { item.state = 'cancelled'; item.progress = 'Cancelled.'; }
          else { item.state = 'error'; item.error = String(err).replace(/^Error:\s*/, ''); item.progress = item.error; }
        }
        this.onChange();
      }
    } finally { this.running = false; this.onChange(); }
  }
}
