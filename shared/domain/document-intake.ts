// Local-first document intake: books, documents, comics, archives, audio
// and images are read on this device, with no dependency and no network.
// Imported text stays local until the user explicitly chooses a provider
// for a question. Every parser is bounded (file, expanded archive,
// extracted text) and refuses content that does not match its type,
// DRM/encryption, external XML entities, archive traversal, macros and
// script-bearing markup. Audio/image/comic receipts carry real metadata;
// where no decoder/OCR/transcription truly ran, the receipt says so.

export type DocFormat = 'PDF' | 'MOBI' | 'AZW3' | 'AZW' | 'PRC' | 'TXT' | 'EPUB' | 'RTF' | 'FB2'
  | 'DOCX' | 'ODT' | 'HTML' | 'MD' | 'CBZ' | 'DJVU' | 'ZIP' | 'ZIM'
  | 'M4B' | 'MP3' | 'M4A' | 'OGG' | 'OPUS' | 'WAV' | 'FLAC'
  | 'JPG' | 'JPEG' | 'PNG' | 'WEBP';
export interface DocChapter { title: string; text: string; startSeconds?: number }
export interface ArchiveItem {
  name: string; state: 'read' | 'skipped' | 'error'; receipt?: string; error?: string;
}
export interface ParsedDocument {
  format: DocFormat; fileName: string; byteSize: number; contentHash: string;
  title: string; authors: string[]; language?: string;
  pageCount?: number; chapters: DocChapter[]; text: string; chars: number;
  kind?: 'document' | 'audio' | 'image' | 'archive' | 'comic';
  durationSeconds?: number; width?: number; height?: number;
  items?: ArchiveItem[]; note?: string;
  /** First-page / image bytes for an honest preview; never serialised. */
  preview?: { mime: string; bytes: Uint8Array };
}
export const MAX_DOC_BYTES = 50 * 1024 * 1024;
export const MAX_AUDIO_BYTES = 200 * 1024 * 1024;
export const MAX_DOC_TEXT = 2_000_000;
const MAX_EXPANDED = 32 * 1024 * 1024;
const MAX_ENTRY = 8 * 1024 * 1024;
const MAX_ENTRIES = 2000;
export const AUDIO_EXTS = ['m4b', 'mp3', 'm4a', 'ogg', 'opus', 'wav', 'flac'] as const;
export const IMAGE_EXTS = ['jpg', 'jpeg', 'png', 'webp'] as const;
export const DOCUMENT_EXTS = ['pdf', 'mobi', 'azw3', 'azw', 'prc', 'txt', 'epub', 'rtf', 'fb2',
  'docx', 'odt', 'html', 'htm', 'md', 'markdown', 'cbz', 'djvu', 'zip',
  ...AUDIO_EXTS, ...IMAGE_EXTS] as const;
/** Formats deliberately parked: refused honestly, never half-read. */
export const PARKED_EXTS: Record<string, string> = {
  cbr: 'CBR (RAR) comics', cb7: 'CB7 (7z) comics', chm: 'CHM help files',
  xps: 'XPS documents', oxps: 'OXPS documents', lit: 'LIT ebooks',
  pdb: 'PDB ebooks', doc: 'legacy DOC files (save as DOCX first)',
  kfx: 'KFX/DRM Kindle books', docm: 'macro-enabled DOCM files',
};
export const DOCUMENT_ACCEPT = DOCUMENT_EXTS.map((e) => '.' + e).join(',');
export function documentExt(name: string): string {
  return name.split('.').pop()?.toLowerCase() ?? '';
}
export function isDocumentName(name: string): boolean {
  return (DOCUMENT_EXTS as readonly string[]).includes(documentExt(name));
}
/** Dedupe fingerprint only (not a security hash): FNV-1a over all bytes. */
/** Dedupe identity of a parsed document: source bytes + extracted text,
 *  versioned. A copy saved by an older, partial read (e.g. a KF8 AZW3
 *  read as skeleton-only before skeleton/fragment reconstruction) has a
 *  different identity, so re-importing the same file adds the faithful
 *  read instead of being locked out as a duplicate of the bad copy. */
export function parsedHash(bytes: Uint8Array, text: string): string {
  return contentHash(bytes) + ':r2:' + contentHash(new TextEncoder().encode(text));
}
export function contentHash(bytes: Uint8Array): string {
  let h1 = 0x811c9dc5, h2 = 0x01000193 ^ bytes.length;
  for (let i = 0; i < bytes.length; i++) {
    h1 = Math.imul(h1 ^ bytes[i], 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (bytes[i] + i), 0x85ebca6b) >>> 0;
  }
  return bytes.length + ':' + h1.toString(16) + h2.toString(16);
}
export function formatDuration(seconds: number): string {
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), sec = total % 60;
  return h ? h + 'h ' + String(m).padStart(2, '0') + 'm'
    : m + 'm ' + String(sec).padStart(2, '0') + 's';
}
export function receiptLine(doc: ParsedDocument): string {
  const bits = [doc.format, doc.title];
  if (doc.authors.length) bits.push('by ' + doc.authors.join(', '));
  if (doc.pageCount) bits.push(doc.pageCount + (doc.pageCount === 1 ? ' page' : ' pages'));
  if (doc.durationSeconds) bits.push(formatDuration(doc.durationSeconds));
  if (doc.width && doc.height) bits.push(doc.width + '×' + doc.height);
  if (doc.items) {
    const read = doc.items.filter((i) => i.state === 'read').length;
    bits.push(read + ' of ' + doc.items.length + ' items read');
  }
  if (doc.chapters.length > 1) {
    bits.push(doc.chapters.length + (doc.kind === 'audio' ? ' chapters/tracks' : ' chapters'));
  }
  if (doc.kind !== 'audio' && doc.kind !== 'image') {
    bits.push(doc.chars.toLocaleString() + ' characters');
  }
  if (doc.note) bits.push(doc.note);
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
  const kept = chapters.map((c) => ({ title: cleanTitle(c.title, 'Section'), text: c.text.trim(),
      ...(c.startSeconds !== undefined ? { startSeconds: c.startSeconds } : {}) }))
    .filter((c) => c.text);
  if (!kept.length) fail('No readable text found in ' + name + '.');
  const text = kept.map((c) => (kept.length > 1 ? '## ' + c.title + '\n\n' : '') + c.text).join('\n\n');
  if (text.length > MAX_DOC_TEXT) fail('Extracted text exceeds 2 MB. Split the document first.');
  return {
    format, fileName: name, byteSize: bytes.length, contentHash: parsedHash(bytes, text),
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
  for (const tag of ['script', 'style', 'iframe', 'object', 'noscript', 'svg', 'head', 'nav', 'header', 'footer', 'aside', 'form', 'button', 'select', 'textarea']) {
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
  const codepage = raw.match(/\\ansicpg(\d+)/)?.[1];
  let legacyDecoder = new TextDecoder('windows-1252');
  if (codepage) { try { legacyDecoder = new TextDecoder('windows-' + codepage); } catch { /* keep 1252 */ } }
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
        if (!skip && pendingSkip === 0) out += legacyDecoder.decode(new Uint8Array([parseInt(hex[1], 16)]));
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
interface ZipEntry {
  name: string; method: number; compressed: number; size: number; offset: number;
  encrypted: boolean; unsafePath: boolean; symlink: boolean;
  /** Lenient mode only: why this entry is skipped per-item instead of
   *  refusing the whole archive (oversize text section / ratio trip). */
  skipReason?: string;
}
/** Strict (book containers): any unsafe/encrypted entry refuses the file.
 *  Lenient (user ZIP/CBZ): such entries are listed per-item and skipped. */
function zipEntries(bytes: Uint8Array, lenient = false): ZipEntry[] {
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
    const externalAttrs = view.getUint32(at + 38, true);
    const name = new TextDecoder('utf-8').decode(bytes.subarray(at + 46, at + 46 + nameLen));
    const encrypted = !!(flags & 1);
    const unsafePath = name.startsWith('/') || /^[a-zA-Z]:/.test(name)
      || name.includes('\\') || name.split('/').includes('..') || name.includes('\0');
    const symlink = ((externalAttrs >> 16) & 0o170000) === 0o120000;
    if (!lenient && encrypted) fail('This archive is encrypted, so it was not read.');
    if (!lenient && unsafePath) {
      fail('This archive contains an unsafe file path, so it was not read.');
    }
    if (!lenient && symlink) fail('This archive contains a symbolic link, so it was not read.');
    let skipReason: string | undefined;
    if (size > MAX_ENTRY && /\.(xml|opf|xhtml|html|htm|txt)$/i.test(name)) {
      if (!lenient) fail('A section of this book is too large to read safely.');
      skipReason = 'Text section over 8 MB — skipped, the rest of the archive still reads.';
    }
    if (size > 1024 * 1024 && compressed > 0 && size / compressed > 100) {
      if (!lenient) fail('This archive expands beyond the safe limit (possible zip bomb).');
      skipReason = skipReason ?? 'Expands beyond the safe ratio (possible zip bomb) — skipped, the rest of the archive still reads.';
    }
    // Skipped entries are never inflated, so they do not count toward
    // the expanded-total guard in lenient mode.
    if (!skipReason) expanded += size;
    if (expanded > (lenient ? MAX_EXPANDED * 2 : MAX_EXPANDED)) fail('This archive expands beyond the safe limit (possible zip bomb).');
    entries.push({ name, method, compressed, size, offset, encrypted, unsafePath, symlink, skipReason });
    at += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}
async function zipRead(bytes: Uint8Array, entry: ZipEntry, limit = MAX_ENTRY): Promise<Uint8Array> {
  if (entry.size > limit) fail('A file inside this archive is too large to read safely.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const at = entry.offset;
  if (at + 30 > bytes.length || view.getUint32(at, true) !== 0x04034b50) fail('That archive is damaged, so it was not read.');
  const start = at + 30 + view.getUint16(at + 26, true) + view.getUint16(at + 28, true);
  const data = bytes.subarray(start, start + entry.compressed);
  if (entry.method === 0) return data.slice();
  if (entry.method === 8) return inflate(data, 'deflate-raw', limit);
  return fail('This archive uses a compression this device cannot read.');
}
function archivePath(base: string, ref: string): string {
  const clean = ref.split('#')[0];
  let decoded: string;
  try { decoded = decodeURIComponent(clean); } catch { return fail('This book references an unsafe resource path.'); }
  if (!decoded || decoded.startsWith('/') || /[:\\\0]/.test(decoded)) fail('This book references an unsafe resource path.');
  const parts = base.split('/').filter(Boolean);
  for (const p of decoded.split('/')) {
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
  const encryptionEntry = byName.get('META-INF/encryption.xml');
  if (encryptionEntry) {
    const encryption = decodeTextBytes(await zipRead(bytes, encryptionEntry));
    guardXml(encryption, 'This EPUB book');
    // Font-obfuscation entries alone are not DRM; encrypted content is.
    const encryptedContent = [...encryption.matchAll(/CipherReference\b[^>]*URI=["']([^"']+)["']/gi)]
      .some((m) => /\.(xhtml|html|htm|opf|xml)$/i.test(m[1]));
    const drmAlgorithm = /Algorithm=["'][^"']*(?:ns\.adobe\.com\/adept|drm|aes)/i.test(encryption);
    if (encryptedContent || drmAlgorithm) {
      fail('This EPUB book is DRM-protected, so it cannot be read here. Use a DRM-free copy.');
    }
  }
  const container = await readText('META-INF/container.xml');
  guardXml(container, 'This EPUB book');
  const rootfile = container.match(/<(?:[\w-]+:)?rootfile\b[^>]*full-path=["']([^"']+)["']/i)?.[1];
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
  for (const m of opf.matchAll(/<(?:[\w-]+:)?item\b[^>]*>/gi)) {
    const id = m[0].match(/\bid=["']([^"']+)["']/i)?.[1];
    const href = m[0].match(/\bhref=["']([^"']+)["']/i)?.[1];
    if (id && href) manifest.set(id, href);
  }
  const spine = [...opf.matchAll(/<(?:[\w-]+:)?itemref\b[^>]*>/gi)]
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
// ── KF8 (AZW3): skeleton + fragment INDX reconstruction, FDST flows ──────
// A genuine AZW3 stores each XHTML file as a skeleton in flow 0 with
// fragments inserted at recorded positions; reading the raw flow alone
// silently drops the fragments, so the book is rebuilt from its
// skeleton/fragment indexes or refused honestly — never half-read.
// Layout follows the documented MOBI/KF8 record structure; every offset
// is bounds-checked and every count capped.
interface IndxEntry { key: string; values: Record<number, number[]> }
function readVwi(bytes: Uint8Array, pos: number, end: number): { value: number; next: number } {
  let value = 0;
  for (let count = 0; count < 5 && pos < end; count++) {
    const b = bytes[pos++];
    value = value * 128 + (b & 0x7f);
    if (b & 0x80) return { value, next: pos };
  }
  return fail('This AZW3 book is damaged (bad index integer), so it was not read.');
}
function parseIndx(record: (i: number) => Uint8Array, base: number,
  indexRecord: number, recordCount: number): IndxEntry[] | null {
  const latin = (b: Uint8Array, a: number, z: number) =>
    new TextDecoder('latin1').decode(b.subarray(a, z));
  const u32 = (b: Uint8Array, o: number) =>
    new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(o, false);
  const u16 = (b: Uint8Array, o: number) =>
    new DataView(b.buffer, b.byteOffset, b.byteLength).getUint16(o, false);
  if (!Number.isFinite(indexRecord) || indexRecord === 0xffffffff
    || base + indexRecord >= recordCount) return null;
  const meta = record(base + indexRecord);
  if (meta.length < 192 || latin(meta, 0, 4) !== 'INDX') return null;
  const headerLen = u32(meta, 4);
  const entryRecords = u32(meta, 24);
  const totalEntries = u32(meta, 36);
  let tagxStart = meta.length >= 184 ? u32(meta, 180) : 0;
  if (!tagxStart || tagxStart + 12 > meta.length) tagxStart = headerLen;
  if (tagxStart + 12 > meta.length || latin(meta, tagxStart, tagxStart + 4) !== 'TAGX') return null;
  const tagxLen = u32(meta, tagxStart + 4);
  const controlBytes = u32(meta, tagxStart + 8);
  if (controlBytes < 1 || controlBytes > 8 || tagxLen < 12
    || tagxStart + tagxLen > meta.length) return null;
  const tags: { tag: number; values: number; mask: number; end: number }[] = [];
  for (let at = tagxStart + 12; at + 4 <= tagxStart + tagxLen; at += 4) {
    tags.push({ tag: meta[at], values: meta[at + 1], mask: meta[at + 2], end: meta[at + 3] });
  }
  if (!tags.length || entryRecords > 1000 || totalEntries > 100000) return null;
  const entries: IndxEntry[] = [];
  for (let r = 1; r <= entryRecords; r++) {
    if (base + indexRecord + r >= recordCount) return null;
    const rec = record(base + indexRecord + r);
    if (rec.length < 192 || latin(rec, 0, 4) !== 'INDX') return null;
    const idxtStart = u32(rec, 20);
    const count = u32(rec, 24);
    if (count > 10000 || idxtStart + 4 + count * 2 > rec.length
      || latin(rec, idxtStart, idxtStart + 4) !== 'IDXT') return null;
    for (let e = 0; e < count; e++) {
      const off = u16(rec, idxtStart + 4 + e * 2);
      if (off >= rec.length) return null;
      const keyLen = rec[off];
      const keyEnd = off + 1 + keyLen;
      if (keyEnd + controlBytes > rec.length) return null;
      const key = latin(rec, off + 1, keyEnd);
      let pos = keyEnd + controlBytes;
      let controlIdx = 0;
      const values: Record<number, number[]> = {};
      for (const t of tags) {
        if (t.end) { controlIdx++; continue; }
        if (controlIdx >= controlBytes) break;
        const masked = rec[keyEnd + controlIdx] & t.mask;
        if (!masked) continue;
        if (masked === t.mask && (t.mask & (t.mask - 1)) !== 0) {
          const byteCount = readVwi(rec, pos, rec.length);
          pos = byteCount.next;
          const valueEnd = pos + byteCount.value;
          if (valueEnd > rec.length) return null;
          const list: number[] = [];
          while (pos < valueEnd) {
            const v = readVwi(rec, pos, valueEnd);
            list.push(v.value); pos = v.next;
          }
          values[t.tag] = list;
          continue;
        }
        let shift = 0; let mask = t.mask;
        while (mask && !(mask & 1)) { mask >>= 1; shift++; }
        const groups = masked >> shift;
        const vals: number[] = [];
        for (let vi = 0; vi < groups * t.values; vi++) {
          const vv = readVwi(rec, pos, rec.length);
          vals.push(vv.value); pos = vv.next;
        }
        values[t.tag] = vals;
      }
      entries.push({ key, values });
      if (entries.length > 100000) return null;
    }
  }
  return entries;
}
function kf8Chapters(flow: Uint8Array, record: (i: number) => Uint8Array,
  base: number, recordCount: number,
  header: { fragmentIndex: number; skeletonIndex: number },
  encoding: string): DocChapter[] {
  const skeletons = parseIndx(record, base, header.skeletonIndex, recordCount);
  const fragments = parseIndx(record, base, header.fragmentIndex, recordCount);
  if (!skeletons || !skeletons.length || !fragments) {
    fail('This AZW3 book is missing its KF8 skeleton/fragment index, so it '
      + 'cannot be rebuilt faithfully and was not read. A DRM-free EPUB copy will work.');
  }
  if (skeletons!.length > 1000) fail('This AZW3 book has too many parts to read safely.');
  const fragByFile = new Map<number, IndxEntry[]>();
  for (const f of fragments!) {
    const fileNo = f.values[3]?.[0];
    if (fileNo === undefined) continue;
    const list = fragByFile.get(fileNo) ?? [];
    list.push(f); fragByFile.set(fileNo, list);
  }
  const chapters: DocChapter[] = [];
  let builtTotal = 0;
  skeletons!.forEach((skel, fileNo) => {
    const start = skel.values[6]?.[0];
    const len = skel.values[6]?.[1];
    if (start === undefined || len === undefined || start + len > flow.length) {
      fail('This AZW3 book is damaged (skeleton outside the text), so it was not read.');
    }
    // Rope of byte pieces: each fragment insertion splits one piece
    // instead of copying the whole rebuilt file every time.
    const pieces: Uint8Array[] = [flow.slice(start!, start! + len!)];
    let builtLen = len!;
    let scanIdx = 0; let scanAcc = 0; let lastAt = 0;
    for (const frag of fragByFile.get(fileNo) ?? []) {
      const fragStart = start! + len! + (frag.values[6]?.[0] ?? 0);
      const fragLen = frag.values[6]?.[1] ?? 0;
      const insertPos = parseInt(frag.key, 10);
      if (!Number.isFinite(insertPos) || fragStart + fragLen > flow.length) {
        fail('This AZW3 book is damaged (fragment outside the text), so it was not read.');
      }
      const at = insertPos - start!;
      if (at < 0 || at > builtLen) {
        fail('This AZW3 book is damaged (fragment insert position), so it was not read.');
      }
      const fragBytes = flow.slice(fragStart, fragStart + fragLen);
      if (at < lastAt) { scanIdx = 0; scanAcc = 0; }
      let acc = scanAcc; let idx = scanIdx;
      while (idx < pieces.length && acc + pieces[idx].length < at) {
        acc += pieces[idx].length; idx++;
      }
      if (idx >= pieces.length) {
        pieces.push(fragBytes); scanIdx = idx; scanAcc = acc;
      } else {
        const cut = at - acc;
        const piece = pieces[idx];
        pieces.splice(idx, 1, piece.slice(0, cut), fragBytes, piece.slice(cut));
        scanIdx = idx + 1; scanAcc = at;
      }
      lastAt = at;
      builtLen += fragLen;
      builtTotal += fragLen;
      if (builtTotal > MAX_DOC_TEXT * 2) fail('This AZW3 book expands beyond the safe limit.');
    }
    const built = new Uint8Array(builtLen);
    let off = 0;
    for (const piece of pieces) { built.set(piece, off); off += piece.length; }
    const html = new TextDecoder(encoding).decode(built);
    const text = htmlToText(html);
    if (!text) return;
    const heading = html.match(/<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]\s*>/i)?.[1]
      ?? html.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i)?.[1];
    chapters.push({
      title: heading ? htmlToText(heading) : 'Chapter ' + (chapters.length + 1),
      text,
    });
  });
  return chapters;
}
/** EXTH 121 in a MOBI6 record 0 names the BOUNDARY record of a dual
 *  MOBI6+KF8 file; 0 when this part is not a dual MOBI6 half. */
function mobiKf8Boundary(r0: Uint8Array): number {
  const latin = (a: number, b: number) => new TextDecoder('latin1').decode(r0.subarray(a, b));
  if (r0.length < 132 || latin(16, 20) !== 'MOBI') return 0;
  const view = new DataView(r0.buffer, r0.byteOffset, r0.byteLength);
  const u32 = (o: number) => view.getUint32(o, false);
  if (u32(36) >= 8) return 0; // already the KF8 part
  const exthAt = 16 + u32(20);
  if (!(u32(128) & 0x40) || r0.length <= exthAt + 12
    || latin(exthAt, exthAt + 4) !== 'EXTH') return 0;
  const end = Math.min(r0.length, exthAt + u32(exthAt + 4));
  let at = exthAt + 12;
  while (at + 8 <= end) {
    const type = u32(at); const len = u32(at + 4);
    if (len < 8 || at + len > end) break;
    if (type === 121 && len >= 12) return u32(at + 8);
    at += len;
  }
  return 0;
}
function parseMobiPart(name: string, bytes: Uint8Array, format: DocFormat,
  record: (i: number) => Uint8Array, recordCount: number,
  base: number): ParsedDocument {
  const r0 = record(base);
  if (r0.length < 16) fail('This ' + format + ' book is damaged, so it was not read.');
  const view = new DataView(r0.buffer, r0.byteOffset, r0.byteLength);
  const u16 = (o: number) => view.getUint16(o, false);
  const u32 = (o: number) => view.getUint32(o, false);
  const compression = u16(0);
  const textLength = u32(4);
  const textRecords = u16(8);
  const encryption = u16(12);
  // DRM/HUFF refusals come first and are never masked by any fallback.
  if (encryption !== 0) fail('This ' + format + ' book is DRM-protected, so it cannot be read here. Use a DRM-free copy.');
  if (compression === 17480) fail('This ' + format + ' book uses HUFF/CDIC compression, which is not supported yet.');
  if (compression !== 1 && compression !== 2) fail('This ' + format + ' book uses unsupported compression (' + compression + ').');
  if (textLength > MAX_DOC_TEXT * 2) fail('This ' + format + ' book has too much text. Split it first.');
  let title = ''; const authors: string[] = []; let language: string | undefined;
  let encoding = 'windows-1252'; let extraFlags = 0; let fileVersion = 0;
  const kf8 = { fdstRecord: 0xffffffff, fdstFlowCount: 0, fragmentIndex: 0xffffffff, skeletonIndex: 0xffffffff };
  if (r0.length >= 132 && new TextDecoder('latin1').decode(r0.subarray(16, 20)) === 'MOBI') {
    const headerLen = u32(20);
    encoding = u32(28) === 65001 ? 'utf-8' : 'windows-1252';
    fileVersion = u32(36); // MOBI file version: >= 8 is KF8/AZW3
    const nameOff = u32(84); const nameLen = u32(88);
    if (nameOff + nameLen <= r0.length && nameLen < 1000) {
      title = new TextDecoder(encoding).decode(r0.subarray(nameOff, nameOff + nameLen));
    }
    if (headerLen >= 228 && r0.length >= 244) extraFlags = u16(242);
    if (r0.length >= 256) {
      kf8.fdstRecord = u32(192); kf8.fdstFlowCount = u32(196);
      kf8.fragmentIndex = u32(248); kf8.skeletonIndex = u32(252);
    }
    const exthAt = 16 + headerLen;
    if ((u32(128) & 0x40) && r0.length > exthAt + 12
      && new TextDecoder('latin1').decode(r0.subarray(exthAt, exthAt + 4)) === 'EXTH') {
      let at = exthAt + 12; const end = Math.min(r0.length, exthAt + u32(exthAt + 4));
      while (at + 8 <= end) {
        const type = u32(at); const len = u32(at + 4);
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
  for (let i = 1; i <= textRecords && base + i < recordCount; i++) {
    let data = record(base + i).slice();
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
    if (extraFlags & 1) {
      if (end <= 0) fail('This MOBI book is damaged, so it was not read.');
      end -= (data[end - 1] & 3) + 1;
    }
    if (end < 0) fail('This MOBI book is damaged, so it was not read.');
    data = data.subarray(0, end);
    const plain = compression === 2 ? palmdocDecompress(data, MAX_DOC_TEXT * 2) : data;
    total += plain.length;
    if (total > MAX_DOC_TEXT * 2) fail('This MOBI book has too much text. Split it first.');
    chunks.push(plain);
  }
  const joined = new Uint8Array(total); let at = 0;
  for (const c of chunks) { joined.set(c, at); at += c.length; }
  const flowBytes = joined.subarray(0, Math.min(total, textLength || total));
  if (fileVersion >= 8) {
    // KF8: flow 0 is the XHTML (skeletons + fragments); later FDST
    // flows are CSS/SVG and never enter the text.
    let flow = flowBytes;
    if (kf8.fdstFlowCount > 1 && kf8.fdstRecord !== 0xffffffff
      && base + kf8.fdstRecord < recordCount) {
      const fdst = record(base + kf8.fdstRecord);
      if (fdst.length >= 20
        && new TextDecoder('latin1').decode(fdst.subarray(0, 4)) === 'FDST') {
        const fv = new DataView(fdst.buffer, fdst.byteOffset, fdst.byteLength);
        const flowStart = fv.getUint32(12, false);
        const flowEnd = fv.getUint32(16, false);
        if (flowStart <= flowEnd && flowEnd <= flowBytes.length) {
          flow = flowBytes.subarray(flowStart, flowEnd);
        }
      }
    }
    const chapters = kf8Chapters(flow, record, base, recordCount, kf8, encoding);
    return finish('AZW3', name, bytes, title, authors, chapters,
      language ? { language } : {});
  }
  const html = new TextDecoder(encoding).decode(flowBytes);
  const parts = html.split(/<mbp:pagebreak\s*\/?>/i);
  const chapters = parts.map((part, i) => {
    const heading = part.match(/<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]\s*>/i)?.[1];
    return { title: heading ? htmlToText(heading) : 'Chapter ' + (i + 1), text: htmlToText(part) };
  }).filter((c) => c.text);
  return finish(format, name, bytes, title, authors, chapters, language ? { language } : {});
}
export function parseMobi(name: string, bytes: Uint8Array,
  format: DocFormat = 'MOBI'): ParsedDocument {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (o: number) => view.getUint16(o, false);
  const u32 = (o: number) => view.getUint32(o, false);
  if (new TextDecoder('latin1').decode(bytes.subarray(0, 4)) === 'CONT') {
    fail('This is a KFX/DRM Kindle book, so it cannot be read here. Use a DRM-free MOBI, AZW3 or EPUB copy.');
  }
  const magic = new TextDecoder('latin1').decode(bytes.subarray(60, 68));
  // PRC ebooks are PalmDOC (TEXtREAd) or MOBI containers (BOOKMOBI).
  if (bytes.length < 78 || (magic !== 'BOOKMOBI' && magic !== 'TEXtREAd')) {
    fail('That file is not really ' + format + ', so it was not read.');
  }
  const recordCount = u16(76);
  if (!recordCount || recordCount > 10000 || 78 + recordCount * 8 > bytes.length) fail('This ' + format + ' book is damaged, so it was not read.');
  const offsets: number[] = [];
  for (let i = 0; i < recordCount; i++) offsets.push(u32(78 + i * 8));
  for (let i = 0; i < recordCount; i++) {
    if (offsets[i] < 78 + recordCount * 8 || offsets[i] > bytes.length
      || (i > 0 && offsets[i] < offsets[i - 1])) {
      fail('This ' + format + ' book is damaged, so it was not read.');
    }
  }
  const record = (i: number) => bytes.subarray(offsets[i], i + 1 < recordCount ? offsets[i + 1] : bytes.length);
  // Dual MOBI6+KF8: prefer the KF8 half after the BOUNDARY record
  // (its record numbers count from its own record 0); a damaged KF8
  // half falls back to the faithful MOBI6 read, but DRM/HUFF
  // refusals are never masked by the fallback.
  const boundary = mobiKf8Boundary(record(0));
  if (boundary > 0 && boundary + 1 < recordCount
    && new TextDecoder('latin1').decode(record(boundary).subarray(0, 8)) === 'BOUNDARY') {
    const kf8Rec0 = record(boundary + 1);
    if (kf8Rec0.length >= 40
      && new TextDecoder('latin1').decode(kf8Rec0.subarray(16, 20)) === 'MOBI'
      && new DataView(kf8Rec0.buffer, kf8Rec0.byteOffset, kf8Rec0.byteLength)
        .getUint32(36, false) >= 8) {
      try {
        return parseMobiPart(name, bytes, 'AZW3', record, recordCount, boundary + 1);
      } catch (err) {
        if (/DRM-protected|HUFF\/CDIC/.test(String(err))) throw err;
        // Damaged KF8 half: fall through to the MOBI6 half.
      }
    }
  }
  return parseMobiPart(name, bytes, format, record, recordCount, 0);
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
  const counts = [...raw.matchAll(/\/Type\s*\/Pages\b[^>]*?\/Count\s+(\d+)/g)]
    .map((m) => Number(m[1]));
  const count = counts.length ? Math.max(...counts) : 0;
  return { title: field('Title'), authors: field('Author') ? [field('Author')] : [], pageCount: Math.max(pages, count) };
}
export async function parsePdf(name: string, bytes: Uint8Array,
  onProgress?: (label: string) => void): Promise<ParsedDocument> {
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 1024));
  if (!head.includes('%PDF-')) fail('That file is not really PDF, so it was not read.');
  const raw = new TextDecoder('latin1').decode(bytes);
  // /Encrypt counts only in a trailer / xref-stream dictionary, never when
  // the word merely appears in page content.
  const trailer = [...raw.matchAll(/trailer\s*<<([\s\S]{0,2048}?)>>/g)]
    .map((m) => m[1]).join(' ');
  const xrefDicts = [...raw.matchAll(/<<?[^>]*\/Type\s*\/XRef\b[^>]*>>/g)].map((m) => m[0]).join(' ');
  if (/\/Encrypt\b/.test(trailer) || /\/Encrypt\b/.test(xrefDicts)) {
    fail('This PDF is encrypted or DRM-protected, so it cannot be read here.');
  }
  const meta = pdfMetadata(bytes);
  if (meta.pageCount > 600) fail('This PDF has ' + meta.pageCount + ' pages. AnF can read up to 600; split it first.');
  const cmap = new Map<number, string>();
  let objStmPages = 0; let objStmCount = 0;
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
    if (/\/ObjStm\b/.test(dict)) {
      // Pages hidden in object streams still count toward the guard.
      objStmPages += (content.match(/\/Type\s*\/Page(?![a-zA-Z])/g) ?? []).length;
      const counts = [...content.matchAll(/\/Type\s*\/Pages\b[^>]*?\/Count\s+(\d+)/g)]
        .map((m) => Number(m[1]));
      if (counts.length) objStmCount = Math.max(objStmCount, ...counts);
      continue;
    }
    if (/beginbfchar|beginbfrange/.test(content)) {
      const decodeDst = (hex: string) => {
        let text = '';
        for (let i = 0; i + 3 < hex.length + 1; i += 4) text += String.fromCharCode(parseInt(hex.substr(i, 4), 16));
        return text;
      };
      for (const section of content.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
        for (const m of section[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) {
          const text = decodeDst(m[2]);
          if (text) cmap.set(parseInt(m[1], 16), text);
        }
      }
      for (const section of content.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
        for (const m of section[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(?:<([0-9a-fA-F]+)>|\[([^\]]*)\])/g)) {
          const lo = parseInt(m[1], 16), hi = parseInt(m[2], 16);
          if (hi < lo || hi - lo > 65536) continue;
          if (m[3] !== undefined) {
            const base = decodeDst(m[3]);
            for (let code = lo; code <= hi; code++) {
              const last = base.charCodeAt(base.length - 1) + (code - lo);
              cmap.set(code, base.slice(0, -1) + String.fromCharCode(last));
            }
          } else {
            const dsts = [...(m[4] ?? '').matchAll(/<([0-9a-fA-F]+)>/g)].map((d) => decodeDst(d[1]));
            dsts.forEach((text, i) => { if (text && lo + i <= hi) cmap.set(lo + i, text); });
          }
        }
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
  const truePages = Math.max(meta.pageCount, objStmPages, objStmCount);
  if (truePages > 600) fail('This PDF has ' + truePages + ' pages. AnF can read up to 600; split it first.');
  pending.forEach((text, i) => chapters.push({ title: 'Page ' + (i + 1), text }));
  if (!chapters.length) {
    fail('This PDF has no selectable text (it looks scanned). Open it with the Documents picker so OCR can read it.');
  }
  return finish('PDF', name, bytes, meta.title, meta.authors, chapters,
    { pageCount: truePages || chapters.length });
}

// ── DOCX / ODT: bounded ZIP+XML, macros and external refs refused/ignored ──
function xmlParagraphs(xml: string, paraTag: string, textTag: string,
  headingOf: (para: string) => string | undefined): DocChapter[] {
  // Linear token walk (like the ODT walk): a regex over paragraphs
  // rescans quadratically on crafted unclosed <w:p> runs and freezes
  // the UI. One pass, depth-counted; an unclosed final paragraph is
  // discarded, exactly as a non-matching regex discarded it.
  const chapters: DocChapter[] = [];
  let title = 'Main'; let paras: string[] = [];
  const flush = () => {
    if (paras.join('').trim()) chapters.push({ title, text: paras.join('\n\n') });
    paras = [];
  };
  const local = (tag: string) => tag.split(':').pop()!.toLowerCase();
  let paraDepth = 0; let textDepth = 0; let buf = ''; let paraHead = '';
  for (const tok of xml.split(/(<[^>]+>)/g)) {
    if (!tok) continue;
    if (tok.startsWith('<')) {
      const m = tok.match(/^<\s*(\/?)\s*([\w:-]+)/);
      const closing = m?.[1] === '/';
      const tag = local(m?.[2] ?? '');
      const selfClosing = /\/>\s*$/.test(tok);
      if (tag === paraTag) {
        if (!closing && !selfClosing) {
          if (paraDepth === 0) { buf = ''; paraHead = tok; textDepth = 0; }
          paraDepth++;
        } else if (closing && paraDepth > 0) {
          paraDepth--;
          if (paraDepth === 0) {
            const text = buf.replace(/[ \t]+/g, ' ').trim();
            if (text) {
              if (headingOf(paraHead)) { flush(); title = text.slice(0, 300); }
              paras.push(text);
            }
            buf = ''; paraHead = ''; textDepth = 0;
          }
        }
        continue;
      }
      if (paraDepth > 0) {
        // Heading style lives in a child tag (w:pStyle), so keep the
        // paragraph's opening tokens for headingOf until text starts.
        if (!buf && paraHead.length < 4096) paraHead += tok;
        if (tag === textTag) {
          if (!closing && !selfClosing) textDepth++;
          else if (closing && textDepth > 0) textDepth--;
        } else if ((tag === 'tab' || tag === 'br') && textDepth === 0) buf += ' ';
      }
      continue;
    }
    if (paraDepth > 0 && textDepth > 0) buf += decodeEntities(tok);
  }
  flush();
  if (chapters.length > 1 && chapters[0].title === 'Main'
    && chapters[0].text.trim().split('\n').filter(Boolean).length <= 1) chapters.shift();
  return chapters;
}
async function zipTextEntry(bytes: Uint8Array, byName: Map<string, ZipEntry>,
  path: string): Promise<string | undefined> {
  const entry = byName.get(path);
  if (!entry) return undefined;
  const text = decodeTextBytes(await zipRead(bytes, entry));
  guardXml(text, 'This document');
  return text;
}
export async function parseDocx(name: string, bytes: Uint8Array): Promise<ParsedDocument> {
  if (!(bytes[0] === 0x50 && bytes[1] === 0x4b)) fail('That file is not really DOCX, so it was not read.');
  const entries = zipEntries(bytes);
  const byName = new Map(entries.map((e) => [e.name, e]));
  if (byName.has('word/vbaProject.bin') || entries.some((e) => /vbaProject/i.test(e.name))) {
    fail('This DOCX file contains macros, so it was not read. Save a macro-free copy first.');
  }
  const document = await zipTextEntry(bytes, byName, 'word/document.xml');
  if (!document) fail('That file is not really DOCX (no word/document.xml), so it was not read.');
  const core = await zipTextEntry(bytes, byName, 'docProps/core.xml');
  const title = core ? tagText(core, 'title') ?? '' : '';
  const author = core ? tagText(core, 'creator') : undefined;
  const chapters = xmlParagraphs(document!, 'p', 't', (para) => {
    const style = para.match(/pStyle\b[^>]*val=["']([^"']+)["']/i)?.[1] ?? '';
    return /^Heading[1-3]$/i.test(style.replace(/\s+/g, '')) ? style : undefined;
  });
  return finish('DOCX', name, bytes, title, author ? [author] : [], chapters);
}
export async function parseOdt(name: string, bytes: Uint8Array): Promise<ParsedDocument> {
  if (!(bytes[0] === 0x50 && bytes[1] === 0x4b)) fail('That file is not really ODT, so it was not read.');
  const entries = zipEntries(bytes);
  const byName = new Map(entries.map((e) => [e.name, e]));
  if (entries.some((e) => /^(Basic|Scripts)\//i.test(e.name))) {
    fail('This ODT file contains macros, so it was not read. Save a macro-free copy first.');
  }
  const mimetype = byName.get('mimetype');
  if (mimetype) {
    const type = decodeTextBytes(await zipRead(bytes, mimetype)).trim();
    if (!type.startsWith('application/vnd.oasis.opendocument.')) {
      fail('That file is not really ODT, so it was not read.');
    }
  }
  const content = await zipTextEntry(bytes, byName, 'content.xml');
  if (!content) fail('That file is not really ODT (no content.xml), so it was not read.');
  const meta = await zipTextEntry(bytes, byName, 'meta.xml');
  const title = meta ? tagText(meta, 'title') ?? '' : '';
  const author = meta ? tagText(meta, 'creator') : undefined;
  const bodyXml = content!.match(/<office:body[\s>][\s\S]*?<\/office:body\s*>/i)?.[0] ?? content!;
  const chapters: DocChapter[] = [];
  let chapterTitle = 'Main'; let paras: string[] = [];
  let mode: 'h' | 'p' | null = null; let buf = '';
  const flush = () => {
    if (paras.join('').trim()) chapters.push({ title: chapterTitle, text: paras.join('\n\n') });
    paras = [];
  };
  for (const tok of bodyXml.split(/(<[^>]+>)/g)) {
    if (tok.startsWith('<')) {
      const m = tok.match(/^<\s*(\/?)\s*([\w:-]+)/);
      const closing = m?.[1] === '/'; const tag = (m?.[2] ?? '').toLowerCase();
      if ((tag === 'text:h' || tag === 'text:p') && !closing && !tok.endsWith('/>')) {
        mode = tag === 'text:h' ? 'h' : 'p'; buf = '';
      } else if ((tag === 'text:h' || tag === 'text:p') && closing && mode) {
        const text = buf.replace(/[ \t]+/g, ' ').trim();
        if (text) {
          if (mode === 'h') { flush(); chapterTitle = text.slice(0, 300); }
          paras.push(text);
        }
        mode = null;
      } else if (tag === 'text:tab' && mode) buf += '\t';
      else if (tag === 'text:line-break' && mode) buf += '\n';
      continue;
    }
    if (mode) buf += decodeEntities(tok);
  }
  flush();
  if (chapters.length > 1 && chapters[0].title === 'Main'
    && chapters[0].text.trim().split('\n').filter(Boolean).length <= 1) chapters.shift();
  return finish('ODT', name, bytes, title, author ? [author] : [], chapters);
}

// ── HTML / Markdown ─────────────────────────────────────────────────────────
export function parseHtml(name: string, bytes: Uint8Array): ParsedDocument {
  const html = decodeTextBytes(bytes);
  if (!/<(?:html|body|head|p|div|article|section|h[1-6])\b/i.test(html)) {
    fail('That file is not really HTML, so it was not read.');
  }
  const title = htmlToText(html.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i)?.[1] ?? '');
  const author = html.match(/<meta\b[^>]*name=["']author["'][^>]*content=["']([^"']+)["']/i)?.[1]
    ?? html.match(/<meta\b[^>]*content=["']([^"']+)["'][^>]*name=["']author["']/i)?.[1];
  const body = html.match(/<body\b[^>]*>([\s\S]*?)<\/body\s*>/i)?.[1] ?? html;
  const chapters: DocChapter[] = [];
  const parts = body.split(/(?=<h[1-3]\b)/i);
  for (const part of parts) {
    const text = htmlToText(part);
    if (!text) continue;
    const heading = part.match(/<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]\s*>/i)?.[1];
    chapters.push({ title: heading ? htmlToText(heading) : 'Main', text });
  }
  return finish('HTML', name, bytes, title, author ? [decodeEntities(author)] : [],
    chapters.length ? chapters : [{ title: 'Main', text: htmlToText(body) }]);
}
export function parseMarkdown(name: string, bytes: Uint8Array): ParsedDocument {
  let text = decodeTextBytes(bytes).replace(/\0/g, '');
  let title = ''; const authors: string[] = [];
  const front = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (front) {
    title = front[1].match(/^title:\s*["']?(.+?)["']?\s*$/im)?.[1] ?? '';
    const author = front[1].match(/^author:\s*["']?(.+?)["']?\s*$/im)?.[1];
    if (author) authors.push(author);
    text = text.slice(front[0].length);
  }
  if (!title) title = text.match(/^#\s+(.+)$/m)?.[1] ?? '';
  return finish('MD', name, bytes, title, authors, splitChapters(text));
}

// ── CBZ comics: page images listed, ComicInfo metadata, first-page preview ─
const IMAGE_MIME: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
};
function naturalCompare(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}
export async function parseCbz(name: string, bytes: Uint8Array,
  onProgress?: (label: string) => void): Promise<ParsedDocument> {
  if (!(bytes[0] === 0x50 && bytes[1] === 0x4b)) fail('That file is not really CBZ, so it was not read.');
  const entries = zipEntries(bytes, true);
  const pages = entries.filter((e) => IMAGE_MIME[documentExt(e.name)] && !e.name.endsWith('/'))
    .sort((a, b) => naturalCompare(a.name, b.name));
  if (!pages.length) fail('No comic page images found in that CBZ file.');
  if (pages.length > 2000) fail('This comic has too many pages to read safely.');
  let title = ''; const authors: string[] = [];
  const info = entries.find((e) => /(^|\/)ComicInfo\.xml$/i.test(e.name) && !e.unsafePath && !e.encrypted && !e.skipReason);
  if (info) {
    const xml = decodeTextBytes(await zipRead(bytes, info));
    guardXml(xml, 'This comic');
    title = [tagText(xml, 'Series'), tagText(xml, 'Title')].filter(Boolean).join(' — ');
    const writer = tagText(xml, 'Writer');
    if (writer) authors.push(...writer.split(',').map((w) => w.trim()).filter(Boolean));
  }
  const items: ArchiveItem[] = [];
  let preview: ParsedDocument['preview'];
  for (let i = 0; i < pages.length; i++) {
    const page = pages[i];
    onProgress?.('Listing page ' + (i + 1) + ' of ' + pages.length + '…');
    if (page.unsafePath || page.symlink) {
      items.push({ name: page.name, state: 'error', error: 'Unsafe path inside the comic — skipped.' });
      continue;
    }
    if (page.encrypted) {
      items.push({ name: page.name, state: 'error', error: 'Encrypted page — skipped.' });
      continue;
    }
    if (page.skipReason) {
      items.push({ name: page.name, state: 'error', error: page.skipReason });
      continue;
    }
    items.push({ name: page.name, state: 'read', receipt: 'Page ' + (i + 1) });
    if (!preview && page.size <= MAX_ENTRY) {
      try {
        preview = { mime: IMAGE_MIME[documentExt(page.name)], bytes: await zipRead(bytes, page) };
      } catch { /* preview is a bonus; the receipt stands without it */ }
    }
  }
  const read = items.filter((i) => i.state === 'read').length;
  if (!read) fail('Every page in that CBZ file was unsafe or encrypted, so it was not read.');
  const text = items.map((i) => i.state === 'read'
    ? i.receipt + ': ' + i.name : i.name + ' — ' + i.error).join('\n');
  return finish('CBZ', name, bytes, title, authors,
    [{ title: 'Pages', text }], {
      kind: 'comic', pageCount: read, items, preview,
      note: 'page images listed; no OCR run',
    });
}

// ── DjVu: IFF structure, INFO dimensions, plain text layer when present ────
export function parseDjvu(name: string, bytes: Uint8Array): ParsedDocument {
  const latin = (a: number, b: number) => new TextDecoder('latin1').decode(bytes.subarray(a, b));
  if (bytes.length < 16 || latin(0, 4) !== 'AT&T' || latin(4, 8) !== 'FORM'
    || !['DJVU', 'DJVM', 'DJVI'].includes(latin(12, 16))) {
    fail('That file is not really DjVu, so it was not read.');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let width = 0, height = 0, pages = 0;
  let title = ''; const authors: string[] = []; const texts: string[] = [];
  const walk = (start: number, end: number, depth: number) => {
    let at = start;
    while (at + 8 <= end && at + 8 <= bytes.length) {
      const id = latin(at, at + 4);
      const size = view.getUint32(at + 4, false);
      const body = at + 8;
      if (size > bytes.length || body + size > bytes.length + 1) break;
      if (id === 'FORM' && depth < 4) {
        const type = latin(body, body + 4);
        if (type === 'DJVU') pages++;
        walk(body + 4, Math.min(bytes.length, body + size), depth + 1);
      } else if (id === 'INFO' && size >= 10) {
        width = view.getUint16(body, false); height = view.getUint16(body + 2, false);
      } else if (id === 'TXTa') {
        // Plain text zone: 24-bit length, then zone records; keep printable runs.
        const raw = latin(body, Math.min(bytes.length, body + size));
        const runs = raw.match(/[\x20-\x7e -ÿ]{4,}/g) ?? [];
        const text = runs.join(' ').replace(/\s+/g, ' ').trim();
        if (text) texts.push(text);
      } else if (id === 'ANTa') {
        const raw = latin(body, Math.min(bytes.length, body + size));
        title = raw.match(/\(title\s+"([^"]+)"/)?.[1] ?? title;
        const author = raw.match(/\(author\s+"([^"]+)"/)?.[1];
        if (author) authors.push(author);
      }
      at = body + size + (size % 2);
    }
  };
  walk(4, bytes.length, 0);
  if (!pages) pages = 1;
  const hasText = texts.join('').trim().length > 0;
  const summary = hasText ? texts.join('\n\n')
    : 'DjVu document, ' + pages + (pages === 1 ? ' page' : ' pages')
      + (width ? ', ' + width + '×' + height : '')
      + '. No plain text layer was extracted, so there is no text to ask about yet.';
  return finish('DJVU', name, bytes, title, authors,
    [{ title: 'DjVu', text: summary }], {
      kind: 'document', pageCount: pages,
      ...(width ? { width, height } : {}),
      note: hasText ? undefined : 'metadata only; no text layer extracted',
    });
}

// ── Audio metadata: ID3 / MP4 / Ogg / WAV / FLAC, chapters where present ───
interface AudioMeta {
  title: string; authors: string[]; album?: string; durationSeconds?: number;
  chapters: DocChapter[];
}
function audioFinish(format: DocFormat, name: string, bytes: Uint8Array, meta: AudioMeta): ParsedDocument {
  const lines = [
    'Title: ' + (meta.title || name.replace(/\.[^.]+$/, '')),
    ...(meta.authors.length ? ['Artist/Author: ' + meta.authors.join(', ')] : []),
    ...(meta.album ? ['Album: ' + meta.album] : []),
    ...(meta.durationSeconds ? ['Duration: ' + formatDuration(meta.durationSeconds)] : []),
    ...(meta.chapters.length > 1
      ? ['Chapters:\n' + meta.chapters.map((c) =>
        '- ' + (c.startSeconds !== undefined ? formatDuration(c.startSeconds) + ' ' : '') + c.title).join('\n')]
      : []),
    'Audio itself stays on this device. No transcript is included; '
      + 'transcription runs only through the local transcription engine when it is installed.',
  ];
  const chapters = meta.chapters.length > 1
    ? meta.chapters.map((c, i) => i === 0 ? { ...c, text: lines.join('\n') } : c)
    : [{ title: 'Audio', text: lines.join('\n') }];
  return finish(format, name, bytes, meta.title, meta.authors, chapters, {
    kind: 'audio', durationSeconds: meta.durationSeconds,
    note: 'metadata/chapters only; no transcript yet',
  });
}
function parseId3(bytes: Uint8Array): AudioMeta {
  const meta: AudioMeta = { title: '', authors: [], chapters: [] };
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let audioStart = 0;
  if (bytes.length > 10 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    const major = bytes[3];
    const size = ((bytes[6] & 0x7f) << 21) | ((bytes[7] & 0x7f) << 14)
      | ((bytes[8] & 0x7f) << 7) | (bytes[9] & 0x7f);
    audioStart = 10 + size;
    let at = 10;
    const end = Math.min(bytes.length, audioStart);
    const decode = (data: Uint8Array) => {
      if (!data.length) return '';
      const encByte = data[0];
      const body = data.subarray(1);
      try {
        if (encByte === 1) return new TextDecoder('utf-16').decode(body).replace(/\0/g, '').trim();
        if (encByte === 2) return new TextDecoder('utf-16be').decode(body).replace(/\0/g, '').trim();
        if (encByte === 3) return new TextDecoder('utf-8').decode(body).replace(/\0/g, '').trim();
      } catch { /* fall through */ }
      return new TextDecoder('windows-1252').decode(body).replace(/\0/g, '').trim();
    };
    while (at + 10 <= end) {
      const id = new TextDecoder('latin1').decode(bytes.subarray(at, at + 4));
      if (!/^[A-Z0-9]{4}$/.test(id)) break;
      const frameSize = major === 4
        ? ((bytes[at + 4] & 0x7f) << 21) | ((bytes[at + 5] & 0x7f) << 14)
          | ((bytes[at + 6] & 0x7f) << 7) | (bytes[at + 7] & 0x7f)
        : view.getUint32(at + 4, false);
      if (frameSize <= 0 || at + 10 + frameSize > end + 10) break;
      const data = bytes.subarray(at + 10, Math.min(end, at + 10 + frameSize));
      if (id === 'TIT2') meta.title = decode(data);
      else if (id === 'TPE1' || id === 'TPE2') meta.authors = decode(data).split(/\0|\//).filter(Boolean);
      else if (id === 'TALB') meta.album = decode(data);
      else if (id === 'TLEN') {
        const ms = Number(decode(data));
        if (ms > 0) meta.durationSeconds = ms / 1000;
      } else if (id === 'CHAP' && data.length > 16) {
        // element id (NUL-terminated), start/end ms, offsets, subframes.
        let p = 0; while (p < data.length && data[p] !== 0) p++;
        p++;
        if (p + 16 <= data.length) {
          const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
          const startMs = dv.getUint32(p, false);
          let title = 'Chapter ' + (meta.chapters.length + 1);
          const sub = data.subarray(p + 16);
          if (sub.length > 10 && new TextDecoder('latin1').decode(sub.subarray(0, 4)) === 'TIT2') {
            title = decode(sub.subarray(10)) || title;
          }
          meta.chapters.push({ title, text: title, startSeconds: startMs / 1000 });
        }
      }
      at += 10 + frameSize;
    }
  }
  // Duration estimate from the first MPEG audio frame bitrate.
  if (!meta.durationSeconds) {
    const bitrates = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
    for (let i = audioStart; i + 4 < Math.min(bytes.length, audioStart + 65536); i++) {
      if (bytes[i] === 0xff && (bytes[i + 1] & 0xe0) === 0xe0) {
        const kbps = bitrates[(bytes[i + 2] >> 4) & 0x0f];
        if (kbps) meta.durationSeconds = ((bytes.length - i) * 8) / (kbps * 1000);
        break;
      }
    }
  }
  meta.chapters.sort((a, b) => (a.startSeconds ?? 0) - (b.startSeconds ?? 0));
  return meta;
}
function parseMp4Audio(bytes: Uint8Array): AudioMeta {
  const meta: AudioMeta = { title: '', authors: [], chapters: [] };
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const latin = (a: number, b: number) => new TextDecoder('latin1').decode(bytes.subarray(a, b));
  if (bytes.length < 12 || latin(4, 8) !== 'ftyp') fail('That file is not really M4A/M4B audio, so it was not read.');
  const brand = latin(8, 12);
  if (!/^(M4A |M4B |M4P |mp42|mp41|isom|iso2|dash)/.test(brand)) {
    fail('That MP4 brand (' + brand.trim() + ') is not supported audio here.');
  }
  if (brand.startsWith('M4P')) fail('This audiobook is DRM-protected, so it cannot be read here. Use a DRM-free copy.');
  const walk = (start: number, end: number, depth: number) => {
    let at = start;
    while (at + 8 <= end && at + 8 <= bytes.length) {
      let size = view.getUint32(at, false);
      const type = latin(at + 4, at + 8);
      let header = 8;
      if (size === 1) { size = Number(view.getBigUint64(at + 8, false)); header = 16; }
      else if (size === 0) size = end - at;
      if (size < header || at + size > bytes.length + header) break;
      const body = at + header;
      const bodyEnd = Math.min(bytes.length, at + size);
      if (type === 'sinf' || type === 'schi' || type === 'drms'
        || type === 'enca' || type === 'encv') {
        fail('This audiobook is DRM-protected, so it cannot be read here. Use a DRM-free copy.');
      } else if (type === 'stsd') {
        // FairPlay nests sinf inside the sample entry
        // (stbl > stsd > mp4a/drms > sinf), after the entry's fixed
        // fields — a plain container walk never reaches it. Walk the
        // sample entries and bounded-scan each entry body for a
        // sinf/schi child atom header with a plausible size.
        let ep = body + 8; // version/flags + entry count
        while (ep + 8 <= bodyEnd) {
          let esize = view.getUint32(ep, false);
          const etype = latin(ep + 4, ep + 8);
          let eheader = 8;
          if (esize === 1) {
            if (ep + 16 > bodyEnd) break;
            esize = Number(view.getBigUint64(ep + 8, false)); eheader = 16;
          } else if (esize === 0) esize = bodyEnd - ep;
          if (esize < eheader || ep + esize > bodyEnd + 8) break;
          const eEnd = Math.min(bodyEnd, ep + esize);
          if (etype === 'drms' || etype === 'enca' || etype === 'encv') {
            fail('This audiobook is DRM-protected, so it cannot be read here. Use a DRM-free copy.');
          }
          const scanTo = Math.min(eEnd, ep + eheader + 262144);
          for (let sp = ep + eheader; sp + 8 <= scanTo; sp++) {
            const child = latin(sp + 4, sp + 8);
            if (child === 'sinf' || child === 'schi') {
              const ssize = view.getUint32(sp, false);
              if (ssize >= 8 && sp + ssize <= eEnd + 8) {
                fail('This audiobook is DRM-protected, so it cannot be read here. Use a DRM-free copy.');
              }
            }
          }
          ep += esize;
        }
      } else if (type === 'mvhd' && body + 20 <= bodyEnd) {
        const version = bytes[body];
        const timescale = version === 1 ? view.getUint32(body + 20, false) : view.getUint32(body + 12, false);
        const duration = version === 1
          ? Number(view.getBigUint64(body + 24, false)) : view.getUint32(body + 16, false);
        if (timescale > 0 && duration > 0) meta.durationSeconds = duration / timescale;
      } else if (type === 'chpl' && body + 9 <= bodyEnd) {
        let p = body + 5; // version/flags + reserved
        const count = view.getUint32(p, false); p += 4;
        for (let i = 0; i < Math.min(count, 1000) && p + 9 <= bodyEnd; i++) {
          const start100ns = Number(view.getBigUint64(p, false)); p += 8;
          const len = bytes[p]; p++;
          const title = new TextDecoder('utf-8').decode(bytes.subarray(p, Math.min(bodyEnd, p + len)));
          p += len;
          meta.chapters.push({
            title: title || 'Chapter ' + (i + 1), text: title || 'Chapter ' + (i + 1),
            startSeconds: start100ns / 10_000_000,
          });
        }
      } else if (['©nam', '©ART', 'aART', '©alb'].includes(type)) {
        // ilst item: nested 'data' atom (type flags + locale + utf8).
        let p = body;
        while (p + 8 <= bodyEnd) {
          const innerSize = view.getUint32(p, false);
          const innerType = latin(p + 4, p + 8);
          if (innerSize < 8 || p + innerSize > bodyEnd + 8) break;
          if (innerType === 'data' && p + 16 <= bodyEnd) {
            const value = new TextDecoder('utf-8')
              .decode(bytes.subarray(p + 16, Math.min(bodyEnd, p + innerSize))).replace(/\0/g, '').trim();
            if (type === '©nam') meta.title = value;
            else if (type === '©alb') meta.album = value;
            else if (value) meta.authors = [value];
          }
          p += innerSize;
        }
      } else if (depth < 6 && ['moov', 'trak', 'mdia', 'minf', 'stbl', 'udta', 'ilst'].includes(type)) {
        walk(body, bodyEnd, depth + 1);
      } else if (type === 'meta') {
        walk(body + 4, bodyEnd, depth + 1);
      }
      at += size;
    }
  };
  walk(0, bytes.length, 0);
  meta.chapters.sort((a, b) => (a.startSeconds ?? 0) - (b.startSeconds ?? 0));
  return meta;
}
function parseOggAudio(bytes: Uint8Array): AudioMeta {
  const meta: AudioMeta = { title: '', authors: [], chapters: [] };
  if (new TextDecoder('latin1').decode(bytes.subarray(0, 4)) !== 'OggS') {
    fail('That file is not really OGG/OPUS audio, so it was not read.');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let sampleRate = 0; let lastGranule = 0; let packets = 0;
  const chapterMarks: { start: string; title: string }[] = [];
  let at = 0;
  while (at + 27 <= bytes.length && packets < 4) {
    if (new TextDecoder('latin1').decode(bytes.subarray(at, at + 4)) !== 'OggS') break;
    const granule = Number(view.getBigInt64(at + 6, true));
    if (granule > 0) lastGranule = granule;
    const segments = bytes[at + 26];
    let size = 0;
    for (let i = 0; i < segments; i++) size += bytes[at + 27 + i];
    const packet = bytes.subarray(at + 27 + segments, at + 27 + segments + size);
    const head = new TextDecoder('latin1').decode(packet.subarray(0, 16));
    if (head.startsWith('\x01vorbis') && packet.length >= 16) {
      sampleRate = view.getUint32(at + 27 + segments + 12, true);
    } else if (head.startsWith('OpusHead')) {
      sampleRate = 48000;
    } else if (head.startsWith('\x03vorbis') || head.startsWith('OpusTags')) {
      const comments = new TextDecoder('utf-8').decode(packet);
      for (const m of comments.matchAll(/(TITLE|ARTIST|ALBUM|CHAPTER(\d+))=(.+)/gi)) {
        const value = m[3].split('\0')[0].trim();
        if (/^title$/i.test(m[1])) meta.title = value;
        else if (/^artist$/i.test(m[1])) meta.authors = [value];
        else if (/^album$/i.test(m[1])) meta.album = value;
        else if (m[2]) chapterMarks.push({ start: value, title: '' });
      }
      for (const m of comments.matchAll(/CHAPTER(\d+)NAME=(.+)/gi)) {
        const mark = chapterMarks[Number(m[1])];
        if (mark) mark.title = m[2].split('\0')[0].trim();
      }
    }
    packets++;
    at += 27 + segments + size;
  }
  // Last page granule for duration (scan the tail for the final OggS).
  const tail = Math.max(0, bytes.length - 65536);
  for (let i = bytes.length - 27; i >= tail; i--) {
    if (bytes[i] === 0x4f && bytes[i + 1] === 0x67 && bytes[i + 2] === 0x67 && bytes[i + 3] === 0x53) {
      const granule = Number(view.getBigInt64(i + 6, true));
      if (granule > lastGranule) lastGranule = granule;
      break;
    }
  }
  if (sampleRate > 0 && lastGranule > 0) meta.durationSeconds = lastGranule / sampleRate;
  meta.chapters = chapterMarks.map((mark, i) => {
    const parts = mark.start.split(':').map(Number);
    const startSeconds = parts.length === 3
      ? parts[0] * 3600 + parts[1] * 60 + parts[2] : undefined;
    return { title: mark.title || 'Chapter ' + (i + 1), text: mark.title || 'Chapter ' + (i + 1), startSeconds };
  });
  return meta;
}
function parseWavAudio(bytes: Uint8Array): AudioMeta {
  const meta: AudioMeta = { title: '', authors: [], chapters: [] };
  const latin = (a: number, b: number) => new TextDecoder('latin1').decode(bytes.subarray(a, b));
  if (bytes.length < 44 || latin(0, 4) !== 'RIFF' || latin(8, 12) !== 'WAVE') {
    fail('That file is not really WAV audio, so it was not read.');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let byteRate = 0; let dataBytes = 0;
  let at = 12;
  while (at + 8 <= bytes.length) {
    const id = latin(at, at + 4);
    const size = view.getUint32(at + 4, true);
    const body = at + 8;
    if (id === 'fmt ' && size >= 16) byteRate = view.getUint32(body + 8, true);
    else if (id === 'data') dataBytes = Math.min(size, bytes.length - body);
    else if (id === 'LIST' && latin(body, body + 4) === 'INFO') {
      let p = body + 4;
      while (p + 8 <= body + size && p + 8 <= bytes.length) {
        const subId = latin(p, p + 4);
        const subSize = view.getUint32(p + 4, true);
        const value = new TextDecoder('windows-1252')
          .decode(bytes.subarray(p + 8, Math.min(bytes.length, p + 8 + subSize))).replace(/\0/g, '').trim();
        if (subId === 'INAM') meta.title = value;
        else if (subId === 'IART') meta.authors = [value];
        else if (subId === 'IPRD') meta.album = value;
        p += 8 + subSize + (subSize % 2);
      }
    }
    if (size > bytes.length) break;
    at = body + size + (size % 2);
  }
  if (byteRate > 0 && dataBytes > 0) meta.durationSeconds = dataBytes / byteRate;
  return meta;
}
function parseFlacAudio(bytes: Uint8Array): AudioMeta {
  const meta: AudioMeta = { title: '', authors: [], chapters: [] };
  if (new TextDecoder('latin1').decode(bytes.subarray(0, 4)) !== 'fLaC') {
    fail('That file is not really FLAC audio, so it was not read.');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 4;
  while (at + 4 <= bytes.length) {
    const last = (bytes[at] & 0x80) !== 0;
    const type = bytes[at] & 0x7f;
    const size = (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3];
    const body = at + 4;
    if (body + size > bytes.length) break;
    if (type === 0 && size >= 18) {
      const sampleRate = (bytes[body + 10] << 12) | (bytes[body + 11] << 4) | (bytes[body + 12] >> 4);
      const totalSamples = Number(view.getBigUint64(body + 10, false) & 0xfffffffffn);
      if (sampleRate > 0 && totalSamples > 0) meta.durationSeconds = totalSamples / sampleRate;
    } else if (type === 4) {
      const comments = new TextDecoder('utf-8').decode(bytes.subarray(body, body + size));
      for (const m of comments.matchAll(/(TITLE|ARTIST|ALBUM)=([^\0]+)/gi)) {
        const value = m[2].trim();
        if (/^title$/i.test(m[1])) meta.title = value;
        else if (/^artist$/i.test(m[1])) meta.authors = [value];
        else meta.album = value;
      }
    }
    at = body + size;
    if (last) break;
  }
  return meta;
}
export function parseAudio(name: string, bytes: Uint8Array): ParsedDocument {
  const ext = documentExt(name);
  const format = ext.toUpperCase() as DocFormat;
  const meta = ext === 'mp3' ? parseId3(bytes)
    : ext === 'm4a' || ext === 'm4b' ? parseMp4Audio(bytes)
    : ext === 'ogg' || ext === 'opus' ? parseOggAudio(bytes)
    : ext === 'wav' ? parseWavAudio(bytes)
    : parseFlacAudio(bytes);
  if (ext === 'mp3' && !meta.title && !meta.durationSeconds
    && !(bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)) {
    fail('That file is not really MP3 audio, so it was not read.');
  }
  return audioFinish(format, name, bytes, meta);
}

// ── Images: dimensions + embedded title/author; OCR only where it truly ran ─
export async function parseImage(name: string, bytes: Uint8Array): Promise<ParsedDocument> {
  const ext = documentExt(name);
  const format = ext.toUpperCase() as DocFormat;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const latin = (a: number, b: number) => new TextDecoder('latin1').decode(bytes.subarray(a, b));
  let width = 0, height = 0, title = ''; const authors: string[] = [];
  if (ext === 'png') {
    if (latin(1, 4) !== 'PNG') fail('That file is not really PNG, so it was not read.');
    let at = 8;
    while (at + 12 <= bytes.length) {
      const size = view.getUint32(at, false);
      const type = latin(at + 4, at + 8);
      const body = at + 8;
      if (body + size > bytes.length) break;
      if (type === 'IHDR' && size >= 8) {
        width = view.getUint32(body, false); height = view.getUint32(body + 4, false);
      } else if (type === 'tEXt' || type === 'iTXt' || type === 'zTXt') {
        const chunk = bytes.subarray(body, body + size);
        const nul = chunk.indexOf(0);
        if (nul > 0) {
          const key = latin(body, body + nul);
          let value = '';
          if (type === 'tEXt') value = new TextDecoder('windows-1252').decode(chunk.subarray(nul + 1));
          else if (type === 'zTXt' && chunk[nul + 1] === 0) {
            try { value = new TextDecoder('windows-1252').decode(await inflate(chunk.subarray(nul + 2), 'deflate', 65536)); }
            catch { value = ''; }
          } else if (type === 'iTXt') {
            const rest = chunk.subarray(nul + 1);
            const parts = rest.indexOf(0);
            if (parts >= 0) {
              const rest2 = rest.subarray(parts + 1);
              const parts2 = rest2.indexOf(0);
              if (parts2 >= 0) value = new TextDecoder('utf-8').decode(rest2.subarray(parts2 + 1));
            }
          }
          value = value.replace(/\0/g, '').trim().slice(0, 500);
          if (/^title$/i.test(key)) title = value;
          else if (/^author$/i.test(key) && value) authors.push(value);
          else if (/^description$/i.test(key) && !title) title = value;
        }
      }
      at = body + size + 4;
      if (type === 'IEND') break;
    }
  } else if (ext === 'jpg' || ext === 'jpeg') {
    if (!(bytes[0] === 0xff && bytes[1] === 0xd8)) fail('That file is not really JPEG, so it was not read.');
    let at = 2;
    while (at + 4 <= bytes.length) {
      if (bytes[at] !== 0xff) break;
      const marker = bytes[at + 1];
      if (marker === 0xd9 || marker === 0xda) break;
      const size = view.getUint16(at + 2, false);
      if (size < 2 || at + 2 + size > bytes.length + 2) break;
      const body = at + 4;
      if ([0xc0, 0xc1, 0xc2].includes(marker) && size >= 7) {
        height = view.getUint16(body + 1, false); width = view.getUint16(body + 3, false);
      } else if (marker === 0xfe) {
        title = new TextDecoder('windows-1252')
          .decode(bytes.subarray(body, at + 2 + size)).replace(/\0/g, '').trim().slice(0, 500);
      } else if (marker === 0xe1 && latin(body, body + 6) === 'Exif\0\0') {
        // IFD0 ImageDescription (0x010e) / Artist (0x013b), ASCII only.
        const tiff = body + 6;
        const little = latin(tiff, tiff + 2) === 'II';
        const u16 = (o: number) => view.getUint16(o, little);
        const u32 = (o: number) => view.getUint32(o, little);
        if (tiff + 8 <= bytes.length) {
          const ifd = tiff + u32(tiff + 4);
          if (ifd + 2 <= bytes.length) {
            const count = Math.min(u16(ifd), 64);
            for (let i = 0; i < count; i++) {
              const entry = ifd + 2 + i * 12;
              if (entry + 12 > bytes.length) break;
              const tag = u16(entry); const type = u16(entry + 2); const n = u32(entry + 4);
              if (type !== 2 || n === 0 || n > 4096) continue;
              const valueAt = n <= 4 ? entry + 8 : tiff + u32(entry + 8);
              if (valueAt + n > bytes.length) continue;
              const value = new TextDecoder('windows-1252')
                .decode(bytes.subarray(valueAt, valueAt + n)).replace(/\0/g, '').trim();
              if (tag === 0x010e && value) title = value.slice(0, 500);
              if (tag === 0x013b && value) authors.push(value.slice(0, 300));
            }
          }
        }
      }
      at += 2 + size;
    }
  } else {
    if (latin(0, 4) !== 'RIFF' || latin(8, 12) !== 'WEBP') {
      fail('That file is not really WebP, so it was not read.');
    }
    let at = 12;
    while (at + 8 <= bytes.length) {
      const type = latin(at, at + 4);
      const size = view.getUint32(at + 4, true);
      const body = at + 8;
      if (body + size > bytes.length) break;
      if (type === 'VP8X' && size >= 10) {
        width = 1 + (bytes[body + 4] | bytes[body + 5] << 8 | bytes[body + 6] << 16);
        height = 1 + (bytes[body + 7] | bytes[body + 8] << 8 | bytes[body + 9] << 16);
      } else if (type === 'VP8 ' && size >= 10) {
        width = view.getUint16(body + 6, true) & 0x3fff;
        height = view.getUint16(body + 8, true) & 0x3fff;
      } else if (type === 'VP8L' && size >= 5) {
        const bits = view.getUint32(body + 1, true);
        width = 1 + (bits & 0x3fff); height = 1 + ((bits >> 14) & 0x3fff);
      } else if (type === 'XMP ') {
        const xmp = new TextDecoder('utf-8').decode(bytes.subarray(body, body + Math.min(size, 65536)));
        title = tagText(xmp, 'title') ?? title;
        const creator = tagText(xmp, 'creator');
        if (creator) authors.push(creator);
      }
      at = body + size + (size % 2);
    }
  }
  if (!width || !height) fail('That image is damaged, so it was not read.');
  const summary = [
    'Image: ' + name, 'Dimensions: ' + width + '×' + height,
    ...(title ? ['Title/description: ' + title] : []),
    ...(authors.length ? ['Author: ' + authors.join(', ')] : []),
    'No OCR text is included in this receipt.',
  ].join('\n');
  return finish(format, name, bytes, title, authors,
    [{ title: 'Image', text: summary }], {
      kind: 'image', width, height,
      preview: bytes.length <= MAX_ENTRY ? { mime: IMAGE_MIME[ext], bytes } : undefined,
      note: 'preview + metadata; no OCR run here',
    });
}

// ── ZIP of documents: safe in-memory extraction, per-item receipts ─────────
export async function parseZip(name: string, bytes: Uint8Array,
  onProgress?: (label: string) => void, depth = 0): Promise<ParsedDocument> {
  if (!(bytes[0] === 0x50 && bytes[1] === 0x4b)) fail('That file is not really ZIP, so it was not read.');
  const entries = zipEntries(bytes, true).filter((e) => !e.name.endsWith('/'));
  if (!entries.length) fail('That ZIP archive is empty.');
  if (entries.length > 500) fail('This archive has too many files inside it (500 maximum).');
  const items: ArchiveItem[] = [];
  const chapters: DocChapter[] = [];
  let totalText = 0;
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    onProgress?.('Reading archive item ' + (i + 1) + ' of ' + entries.length + '…');
    const base = entry.name.split('/').pop() ?? entry.name;
    const ext = documentExt(base);
    if (entry.unsafePath || entry.symlink) {
      items.push({ name: entry.name, state: 'error', error: 'Unsafe path inside the archive — skipped, never extracted.' });
      continue;
    }
    if (entry.encrypted) {
      items.push({ name: entry.name, state: 'error', error: 'Encrypted item — skipped.' });
      continue;
    }
    if (entry.skipReason) {
      items.push({ name: entry.name, state: 'error', error: entry.skipReason });
      continue;
    }
    if (PARKED_EXTS[ext]) {
      items.push({ name: entry.name, state: 'skipped', error: PARKED_EXTS[ext] + ' are not supported yet.' });
      continue;
    }
    if (!(DOCUMENT_EXTS as readonly string[]).includes(ext)) {
      items.push({ name: entry.name, state: 'skipped', error: 'Unsupported type inside the archive.' });
      continue;
    }
    if (ext === 'zip' && depth >= 1) {
      items.push({ name: entry.name, state: 'skipped', error: 'Nested archives deeper than one level are not opened.' });
      continue;
    }
    const cap = (AUDIO_EXTS as readonly string[]).includes(ext) ? MAX_AUDIO_BYTES : MAX_DOC_BYTES;
    if (entry.size > cap) {
      items.push({ name: entry.name, state: 'error', error: 'Item is too large to read safely.' });
      continue;
    }
    try {
      const data = await zipRead(bytes, entry, cap);
      const doc = ext === 'zip'
        ? await parseZip(base, data, onProgress, depth + 1)
        : await parseDocument(base, data, onProgress);
      if (totalText + doc.text.length > MAX_DOC_TEXT) {
        items.push({ name: entry.name, state: 'error', error: 'Archive text limit reached; this item was not added.' });
        continue;
      }
      totalText += doc.text.length;
      items.push({ name: entry.name, state: 'read', receipt: receiptLine(doc) });
      chapters.push({ title: base + ' — ' + doc.title, text: doc.text });
      if (doc.items) {
        for (const sub of doc.items) items.push({ ...sub, name: entry.name + ' / ' + sub.name });
      }
    } catch (err) {
      items.push({ name: entry.name, state: 'error', error: String(err).replace(/^Error:\s*/, '') });
    }
  }
  const read = items.filter((i) => i.state === 'read').length;
  if (!read || !chapters.length) {
    const first = items.find((i) => i.error)?.error;
    fail('No supported documents could be read in that ZIP archive.' + (first ? ' First problem: ' + first : ''));
  }
  return finish('ZIP', name, bytes, '', [], chapters, { kind: 'archive', items });
}

export async function parseDocument(name: string, bytes: Uint8Array,
  onProgress?: (label: string) => void): Promise<ParsedDocument> {
  const ext = documentExt(name);
  if (PARKED_EXTS[ext]) {
    fail(PARKED_EXTS[ext] + ' are not supported yet, so that file was not read.');
  }
  const cap = (AUDIO_EXTS as readonly string[]).includes(ext) ? MAX_AUDIO_BYTES : MAX_DOC_BYTES;
  if (bytes.length > cap) fail('Choose a file under ' + (cap / 1024 / 1024) + ' MB.');
  if (!bytes.length) fail('That file is empty.');
  switch (ext) {
    case 'pdf': return parsePdf(name, bytes, onProgress);
    case 'mobi': return parseMobi(name, bytes, 'MOBI');
    case 'azw3': return parseMobi(name, bytes, 'AZW3');
    case 'azw': return parseMobi(name, bytes, 'AZW');
    case 'prc': return parseMobi(name, bytes, 'PRC');
    case 'epub': return parseEpub(name, bytes, onProgress);
    case 'rtf': return parseRtf(name, bytes);
    case 'fb2': return parseFb2(name, bytes);
    case 'txt': return parseTxt(name, bytes);
    case 'docx': return parseDocx(name, bytes);
    case 'odt': return parseOdt(name, bytes);
    case 'html': case 'htm': return parseHtml(name, bytes);
    case 'md': case 'markdown': return parseMarkdown(name, bytes);
    case 'cbz': return parseCbz(name, bytes, onProgress);
    case 'djvu': return parseDjvu(name, bytes);
    case 'zip': return parseZip(name, bytes, onProgress);
    case 'm4b': case 'mp3': case 'm4a': case 'ogg': case 'opus': case 'wav': case 'flac':
      return parseAudio(name, bytes);
    case 'jpg': case 'jpeg': case 'png': case 'webp': return parseImage(name, bytes);
    default: return fail('AnF can read PDF, MOBI/AZW3/PRC, TXT, EPUB, RTF, FB2, DOCX, ODT, '
      + 'HTML, Markdown, CBZ, DjVu, ZIP archives, audio (M4B/MP3/M4A/OGG/OPUS/WAV/FLAC) '
      + 'and images (JPG/PNG/WebP).');
  }
}

/** Honest placeholder for PDF/PNG/JPG the page parser cannot read
 *  (scanned): the file is saved for the native OCR reader, and the
 *  receipt says exactly that instead of inventing text. */
export function savedForNativeReader(name: string, bytes: Uint8Array): ParsedDocument {
  const ext = documentExt(name);
  const text = 'Saved locally for the native reader (OCR for scanned pages). '
    + 'No text was extracted on this surface.';
  return {
    format: ext.toUpperCase() as DocFormat, fileName: name, byteSize: bytes.length,
    contentHash: parsedHash(bytes, text), title: name.replace(/\.[^.]+$/, ''),
    authors: [], chapters: [{ title: 'Saved', text }], text, chars: text.length,
    note: 'saved locally for the native reader',
  };
}
export const NATIVE_READER_EXTS = ['pdf', 'png', 'jpg', 'jpeg'] as const;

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
    /** Accept a fresh, non-duplicate document. May return an undo that the
     *  queue runs if the user cancels while accepting. Throwing leaves the
     *  item in error with its parsed document kept, so Retry re-accepts
     *  instead of re-reading or falsely reporting a duplicate. */
    private accept?: (doc: ParsedDocument, item: IntakeItem) =>
      Promise<void | (() => Promise<void>)>,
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
          const doc = item.doc && item.hash ? item.doc
            : await this.read(item, () => this.cancelled.has(item.id));
          item.doc = doc;
          item.hash = doc.contentHash;
          if (this.cancelled.has(item.id)) { item.state = 'cancelled'; item.progress = 'Cancelled.'; }
          else if (knownBefore.has(doc.contentHash)
            || this.items.some((i) => i !== item && i.state === 'done' && i.hash === doc.contentHash)) {
            item.state = 'duplicate';
            item.progress = 'Already in your library — not added twice.';
          } else {
            const undo = this.accept ? await this.accept(doc, item) : undefined;
            if (this.cancelled.has(item.id)) {
              if (undo) await undo().catch(() => {});
              item.state = 'cancelled'; item.progress = 'Cancelled.';
            } else { item.state = 'done'; item.progress = receiptLine(doc); }
          }
        } catch (err) {
          if (this.cancelled.has(item.id)) { item.state = 'cancelled'; item.progress = 'Cancelled.'; }
          else { item.state = 'error'; item.error = String(err).replace(/^Error:\s*/, ''); item.progress = item.error; }
        }
        this.onChange();
      }
    } finally { this.running = false; this.onChange(); }
  }
}
