// Real OpenZIM (.zim) archive reader: header, MIME list, dirents (URL and
// title pointer lists), metadata entries, title search, and reading articles
// from uncompressed clusters. Compressed clusters (zlib/bzip2/lzma/zstd —
// what most Kiwix packs use) are reported honestly with the Kiwix-reader
// bridge steps; AnF never invents article text it could not decode.
//
// Format reference: openZIM ZIM file format (80-byte header, dirents,
// cluster pointer list). All integers little-endian.

export const ZIM_MAGIC = 0x044d495a;

export interface ZimHeader {
  major: number; minor: number; uuid: string;
  articleCount: number; clusterCount: number;
  mainPageIndex: number; // 0xffffffff when none
}

export interface ZimDirent {
  index: number;
  namespace: string;
  url: string;
  title: string;
  mimeType: string;
  redirectIndex?: number;
  clusterNumber?: number;
  blobNumber?: number;
}

export class ZimCompressedError extends Error {
  compression: string;
  constructor(compression: string) {
    super(`This article is in a ${compression}-compressed cluster, which AnF cannot decode yet. ` +
      'Open the same .zim file in the free Kiwix reader (Android/iOS/Desktop) to read it — ' +
      'the pack itself is fine and works fully offline there.');
    this.compression = compression;
  }
}

const COMPRESSION: Record<number, string> = {
  0: 'none', 1: 'none', 2: 'zlib', 3: 'bzip2', 4: 'lzma', 5: 'zstd',
};

function hex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Entry names must never escape a folder when a pack is unpacked/copied. */
export function safeEntryName(name: string): string | null {
  if (!name || name.includes('\0') || name.includes('\\')) return null;
  if (name.startsWith('/') || /^[a-zA-Z]:/.test(name)) return null;
  const parts = name.split('/');
  if (parts.some((p) => p === '..' || p === '')) return null;
  return name;
}

export class ZimArchive {
  readonly header: ZimHeader;
  readonly mimeTypes: string[];
  private bytes: Uint8Array;
  private view: DataView;
  private urlPtrPos: number;
  private titlePtrPos: number;
  private clusterPtrPos: number;
  private direntCache = new Map<number, ZimDirent>();

  private constructor(bytes: Uint8Array) {
    if (bytes.length < 80) {
      throw new Error('Invalid ZIM archive: file is smaller than the 80-byte header (truncated or not a .zim file).');
    }
    this.bytes = bytes;
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const magic = this.view.getUint32(0, true);
    if (magic !== ZIM_MAGIC) {
      throw new Error(`Invalid ZIM magic bytes: expected 0x${ZIM_MAGIC.toString(16)}, got 0x${magic.toString(16)}. This is not a .zim file.`);
    }
    const u64 = (off: number) => {
      const v = this.view.getBigUint64(off, true);
      if (v > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('Corrupt ZIM archive: pointer beyond file size.');
      return Number(v);
    };
    this.header = {
      major: this.view.getUint16(4, true),
      minor: this.view.getUint16(6, true),
      uuid: hex(bytes.subarray(8, 24)),
      articleCount: this.view.getUint32(24, true),
      clusterCount: this.view.getUint32(28, true),
      mainPageIndex: this.view.getUint32(64, true),
    };
    this.urlPtrPos = u64(32);
    this.titlePtrPos = u64(40);
    this.clusterPtrPos = u64(48);
    const mimeListPos = u64(56);
    for (const [label, pos] of [['URL pointer list', this.urlPtrPos],
      ['title pointer list', this.titlePtrPos], ['cluster pointer list', this.clusterPtrPos],
      ['MIME list', mimeListPos]] as const) {
      if (pos >= bytes.length) throw new Error(`Corrupt ZIM archive: ${label} points outside the file.`);
    }
    // MIME list: NUL-terminated strings, ended by an empty string.
    this.mimeTypes = [];
    let p = mimeListPos;
    for (;;) {
      const end = bytes.indexOf(0, p);
      if (end < 0) throw new Error('Corrupt ZIM archive: MIME list is not terminated.');
      if (end === p) break;
      this.mimeTypes.push(new TextDecoder().decode(bytes.subarray(p, end)));
      p = end + 1;
      if (this.mimeTypes.length > 4096) throw new Error('Corrupt ZIM archive: implausible MIME list.');
    }
  }

  static open(bytes: Uint8Array): ZimArchive {
    return new ZimArchive(bytes);
  }

  private cstring(pos: number): [string, number] {
    const end = this.bytes.indexOf(0, pos);
    if (end < 0) throw new Error('Corrupt ZIM archive: unterminated string in a dirent.');
    return [new TextDecoder().decode(this.bytes.subarray(pos, end)), end + 1];
  }

  dirent(index: number): ZimDirent {
    const cached = this.direntCache.get(index);
    if (cached) return cached;
    if (index < 0 || index >= this.header.articleCount) {
      throw new Error(`ZIM entry index ${index} is out of range (archive has ${this.header.articleCount} entries).`);
    }
    const ptrAt = this.urlPtrPos + index * 8;
    if (ptrAt + 8 > this.bytes.length) throw new Error('Corrupt ZIM archive: URL pointer list is truncated.');
    const pos = Number(this.view.getBigUint64(ptrAt, true));
    if (pos + 8 > this.bytes.length) throw new Error('Corrupt ZIM archive: dirent points outside the file.');
    const mimeIndex = this.view.getUint16(pos, true);
    const namespace = String.fromCharCode(this.bytes[pos + 3]);
    let p = pos + 8; // mime(2) + paramLen(1) + namespace(1) + revision(4)
    const dirent: ZimDirent = {index, namespace, url: '', title: '', mimeType: ''};
    if (mimeIndex === 0xffff) {
      dirent.redirectIndex = this.view.getUint32(p, true);
      p += 4;
    } else {
      dirent.mimeType = this.mimeTypes[mimeIndex] ?? '';
      if (p + 8 > this.bytes.length) throw new Error('Corrupt ZIM archive: truncated dirent.');
      dirent.clusterNumber = this.view.getUint32(p, true);
      dirent.blobNumber = this.view.getUint32(p + 4, true);
      p += 8;
    }
    [dirent.url, p] = this.cstring(p);
    [dirent.title, p] = this.cstring(p);
    if (!dirent.title) dirent.title = dirent.url;
    this.direntCache.set(index, dirent);
    return dirent;
  }

  /** Metadata entries (namespace M): Title, Creator, Publisher, Language… */
  metadata(): Record<string, string> {
    const out: Record<string, string> = {};
    const scan = Math.min(this.header.articleCount, 200000);
    for (let i = 0; i < scan; i++) {
      let d: ZimDirent;
      try { d = this.dirent(i); } catch { break; }
      if (d.namespace !== 'M' || d.redirectIndex !== undefined) continue;
      try {
        out[d.url] = new TextDecoder().decode(this.readBlob(d)).trim();
      } catch { /* compressed metadata: skip, never invent */ }
    }
    return out;
  }

  mainPage(): ZimDirent | null {
    const i = this.header.mainPageIndex;
    if (i === 0xffffffff || i >= this.header.articleCount) return null;
    try { return this.resolveRedirect(this.dirent(i)); } catch { return null; }
  }

  resolveRedirect(d: ZimDirent): ZimDirent {
    let cur = d;
    for (let hops = 0; cur.redirectIndex !== undefined; hops++) {
      if (hops > 16) throw new Error('Corrupt ZIM archive: redirect loop.');
      cur = this.dirent(cur.redirectIndex);
    }
    return cur;
  }

  /** Title search over the title pointer list (namespace A/C content). */
  searchTitles(query: string, limit = 25): {hits: ZimDirent[]; scanned: number; truncated: boolean} {
    const q = query.trim().toLowerCase();
    const hits: ZimDirent[] = [];
    // In-memory archives are small/medium; cap the scan and say so.
    const scan = Math.min(this.header.articleCount, 500000);
    let scanned = 0;
    for (let t = 0; t < scan && hits.length < limit; t++) {
      const ptrAt = this.titlePtrPos + t * 4;
      if (ptrAt + 4 > this.bytes.length) break;
      const index = this.view.getUint32(ptrAt, true);
      scanned++;
      let d: ZimDirent;
      try { d = this.dirent(index); } catch { continue; }
      if (d.namespace === 'M' || d.namespace === 'W' || d.namespace === 'X') continue;
      if (!q || d.title.toLowerCase().includes(q) || d.url.toLowerCase().includes(q)) hits.push(d);
    }
    return {hits, scanned, truncated: scan < this.header.articleCount};
  }

  findByUrl(url: string): ZimDirent | null {
    const want = url.replace(/^\/+/, '');
    const scan = Math.min(this.header.articleCount, 500000);
    for (let i = 0; i < scan; i++) {
      let d: ZimDirent;
      try { d = this.dirent(i); } catch { continue; }
      if (`${d.namespace}/${d.url}` === want || d.url === want) return d;
    }
    return null;
  }

  private clusterOffset(clusterNumber: number): number {
    if (clusterNumber >= this.header.clusterCount) {
      throw new Error('Corrupt ZIM archive: cluster number out of range.');
    }
    const ptrAt = this.clusterPtrPos + clusterNumber * 8;
    if (ptrAt + 8 > this.bytes.length) throw new Error('Corrupt ZIM archive: cluster pointer list is truncated.');
    const pos = Number(this.view.getBigUint64(ptrAt, true));
    if (pos >= this.bytes.length) throw new Error('Corrupt ZIM archive: cluster points outside the file.');
    return pos;
  }

  /** Compression name of a dirent's cluster ('none' when readable here). */
  clusterCompression(d: ZimDirent): string {
    const target = this.resolveRedirect(d);
    if (target.clusterNumber === undefined) return 'none';
    const pos = this.clusterOffset(target.clusterNumber);
    return COMPRESSION[this.bytes[pos] & 0x0f] ?? `unknown (${this.bytes[pos] & 0x0f})`;
  }

  readBlob(d: ZimDirent): Uint8Array {
    const target = this.resolveRedirect(d);
    if (target.clusterNumber === undefined || target.blobNumber === undefined) {
      throw new Error('This ZIM entry has no content blob.');
    }
    const pos = this.clusterOffset(target.clusterNumber);
    const typeByte = this.bytes[pos];
    const compression = COMPRESSION[typeByte & 0x0f] ?? 'unknown';
    if (compression !== 'none') throw new ZimCompressedError(compression);
    const extended = (typeByte & 0x10) !== 0;
    const width = extended ? 8 : 4;
    const table = pos + 1;
    const readOffset = (blob: number) => {
      const at = table + blob * width;
      if (at + width > this.bytes.length) throw new Error('Corrupt ZIM archive: blob offset table is truncated.');
      return extended ? Number(this.view.getBigUint64(at, true)) : this.view.getUint32(at, true);
    };
    const start = readOffset(target.blobNumber);
    const end = readOffset(target.blobNumber + 1);
    if (end < start || table + end > this.bytes.length) {
      throw new Error('Corrupt ZIM archive: blob offsets point outside the file.');
    }
    return this.bytes.subarray(table + start, table + end);
  }

  /** Read an article as sanitized plain text (no markup, no external loads). */
  readArticleText(d: ZimDirent): {title: string; mimeType: string; text: string} {
    const target = this.resolveRedirect(d);
    const data = this.readBlob(target);
    const raw = new TextDecoder().decode(data);
    const text = target.mimeType.includes('html') ? htmlToPlainText(raw) : raw.trim();
    return {title: target.title, mimeType: target.mimeType, text};
  }
}

const ENTITIES: Record<string, string> = {nbsp: ' ', lt: '<', gt: '>', quot: '"', amp: '&', apos: "'"};

/**
 * Single-pass tag scanner: drops tags and script/style contents, decodes a
 * few entities once. Output is text only, so article HTML can never run
 * script or load anything external in AnF.
 */
export function htmlToPlainText(raw: string): string {
  const lower = raw.toLowerCase();
  let out = '';
  let i = 0;
  while (i < raw.length) {
    const lt = raw.indexOf('<', i);
    if (lt < 0) { out += raw.slice(i); break; }
    out += raw.slice(i, lt);
    const head = lower.slice(lt + 1, lt + 8);
    const rawText = head.startsWith('script') ? 'script'
      : head.startsWith('style') ? 'style'
      : head.startsWith('iframe') ? 'iframe' : '';
    let next: number;
    if (rawText) {
      const close = lower.indexOf('</' + rawText, lt + 1);
      next = close < 0 ? raw.length : (raw.indexOf('>', close) + 1 || raw.length);
    } else {
      const gt = raw.indexOf('>', lt + 1);
      next = gt < 0 ? raw.length : gt + 1;
      // Block boundaries become line breaks so paragraphs stay readable.
      const tag = head.replace(/^\//, '').split(/[\s>]/)[0];
      if (['p', 'br', 'div', 'li', 'h1', 'h2', 'h3', 'h4', 'tr'].includes(tag)) out += '\n';
    }
    out += ' ';
    i = next;
  }
  return out
    .replace(/&(nbsp|lt|gt|quot|amp|apos);/g, (_m, name: string) => ENTITIES[name])
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n\n')
    .trim();
}

// ── Synthetic ZIM writer (test fixture builder, uncompressed clusters) ──────

export interface SyntheticArticle {
  namespace?: string; url: string; title: string; mimeType: string;
  content: string; redirectTo?: number;
}

/**
 * Builds a small valid ZIM (real header/dirents/clusters, uncompressed) so
 * import → search → read can be proven without downloading a real pack.
 * Test fixture only; not a general ZIM authoring tool.
 */
export function buildSyntheticZim(articles: SyntheticArticle[], mainPageIndex = 0): Uint8Array {
  const enc = new TextEncoder();
  const mimeTypes = [...new Set(articles.filter((a) => a.redirectTo === undefined).map((a) => a.mimeType))];
  const chunks: Uint8Array[] = [];
  let length = 0;
  const push = (b: Uint8Array) => { chunks.push(b); length += b.length; return length - b.length; };
  const u32 = (v: number) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, v, true); return b; };
  const u64 = (v: number) => { const b = new Uint8Array(8); new DataView(b.buffer).setBigUint64(0, BigInt(v), true); return b; };
  const cstr = (s: string) => enc.encode(s + '\0');

  push(new Uint8Array(80)); // header, patched at the end
  const mimeListPos = length;
  for (const m of mimeTypes) push(cstr(m));
  push(new Uint8Array([0]));

  // One uncompressed cluster holding every non-redirect blob.
  const blobs = articles.filter((a) => a.redirectTo === undefined).map((a) => enc.encode(a.content));
  const clusterPos = length;
  push(new Uint8Array([1])); // compression: none
  let blobOffset = (blobs.length + 1) * 4;
  for (const blob of blobs) { push(u32(blobOffset)); blobOffset += blob.length; }
  push(u32(blobOffset));
  for (const blob of blobs) push(blob);

  const direntPositions: number[] = [];
  let blobNumber = 0;
  for (const a of articles) {
    direntPositions.push(length);
    const head = new Uint8Array(8);
    const hv = new DataView(head.buffer);
    hv.setUint16(0, a.redirectTo !== undefined ? 0xffff : mimeTypes.indexOf(a.mimeType), true);
    head[3] = (a.namespace ?? 'A').charCodeAt(0);
    push(head);
    if (a.redirectTo !== undefined) push(u32(a.redirectTo));
    else { push(u32(0)); push(u32(blobNumber++)); }
    push(cstr(a.url));
    push(cstr(a.title === a.url ? '' : a.title));
  }
  const urlPtrPos = length;
  for (const pos of direntPositions) push(u64(pos));
  const titleOrder = articles.map((_, i) => i)
    .sort((x, y) => articles[x].title.localeCompare(articles[y].title));
  const titlePtrPos = length;
  for (const i of titleOrder) push(u32(i));
  const clusterPtrPos = length;
  push(u64(clusterPos));
  const checksumPos = length;
  push(new Uint8Array(16));

  const out = new Uint8Array(length);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  const v = new DataView(out.buffer);
  v.setUint32(0, ZIM_MAGIC, true);
  v.setUint16(4, 6, true); v.setUint16(6, 3, true);
  out.set(enc.encode('anf-synthetic-zim!').subarray(0, 16), 8);
  v.setUint32(24, articles.length, true);
  v.setUint32(28, 1, true);
  v.setBigUint64(32, BigInt(urlPtrPos), true);
  v.setBigUint64(40, BigInt(titlePtrPos), true);
  v.setBigUint64(48, BigInt(clusterPtrPos), true);
  v.setBigUint64(56, BigInt(mimeListPos), true);
  v.setUint32(64, mainPageIndex, true);
  v.setUint32(68, 0xffffffff, true);
  v.setBigUint64(72, BigInt(checksumPos), true);
  return out;
}
