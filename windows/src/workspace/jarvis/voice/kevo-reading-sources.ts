/**
 * Kevo reading sources: a catalogue of places worth reading, plus a morning
 * briefing built only from feeds the user added themselves.
 *
 * Boundaries, by design:
 * - AnF bundles no article, essay or book content from any source below, and
 *   ships no default feed subscription. The catalogue names the feed pattern;
 *   the user pastes the exact feed they chose.
 * - No scraping and no paywall bypass: only the feed XML the user pointed
 *   AnF at is read, and only metadata plus a short excerpt from the feed's
 *   own description/summary. A feed's full-text field (`content:encoded`,
 *   Atom `content`) is deliberately never read, so a paid post stays a
 *   preview and a free post is still opened at its source.
 * - A user feed link can be private (for example an Instapaper list feed),
 *   so feed URLs live only in the OS credential store (session memory
 *   off-desktop) and are never spoken, logged or included in an export. Exports carry article metadata and links only.
 * - Desktop fetching goes through Rust `safe_fetch` (https, public hosts,
 *   capped), so no user feed host needs a CSP entry.
 */

import { bareRequest } from './kevo-fun';
import { hasSafeFetch, safeFetchText } from '../../safe-fetch';

export interface ReadingSource {
  id: 'aeon' | 'substack' | 'gutenberg' | 'instapaper';
  name: string;
  /** What it is, in one line. */
  what: string;
  /** Free, paid, or both — as the source itself charges. */
  access: string;
  /** The shape of a feed the user can add; placeholders are the user's to fill. */
  feedPattern: string;
  /** The terms that matter for using it from AnF. */
  terms: string;
  homepage: string;
}

export const READING_SOURCES: readonly ReadingSource[] = [
  {
    id: 'aeon',
    name: 'Aeon',
    what: 'A magazine of long essays on philosophy, science, society and culture, about one new essay each weekday.',
    access: 'Free to read; Aeon is reader-supported, with no paywall on its essays.',
    feedPattern: 'https://aeon.co/feed.rss (section feeds follow the same shape, for example https://aeon.co/science.rss)',
    terms: 'Essays stay Aeon\u2019s copyright: AnF shows the feed\u2019s own summary and links out to read, and never copies or redistributes the essay text.',
    homepage: 'https://aeon.co',
  },
  {
    id: 'substack',
    name: 'Substack',
    what: 'Independent newsletters and publications, each run by its own writer.',
    access: 'Mixed: each publication chooses free posts, paid subscriptions, or both.',
    feedPattern: 'https://<publication>.substack.com/feed, or https://<custom-domain>/feed for a publication on its own domain',
    terms: 'The public feed lists paid posts only as a preview that stops at the paywall. AnF reads that preview as-is and never tries to get past a paywall; paid reading stays in the user\u2019s email or the Substack app.',
    homepage: 'https://substack.com',
  },
  {
    id: 'gutenberg',
    name: 'Project Gutenberg',
    what: 'A library of free eBooks, mostly older works whose United States copyright has expired.',
    access: 'Free; no account needed.',
    feedPattern: 'OPDS catalogue feed https://www.gutenberg.org/ebooks/search.opds/ (per-book OPDS follows https://www.gutenberg.org/ebooks/<id>.opds)',
    terms: 'Most books are public domain in the USA, but a few are still in copyright and each book\u2019s rights line decides; public-domain status elsewhere is not guaranteed. Use the OPDS catalogue or a mirror for machine access instead of crawling the main site, and respect the Project Gutenberg name/trademark terms when sharing copies.',
    homepage: 'https://www.gutenberg.org',
  },
  {
    id: 'instapaper',
    name: 'Instapaper',
    what: 'A read-later service: the user saves articles from the web and reads them later as clean text.',
    access: 'Free plan, with an optional paid Premium plan for extras such as full-text search and a permanent archive.',
    feedPattern: 'No public pattern: in Instapaper on the web, open a list or folder, choose the three-dot menu, then Download \u2192 RSS, and paste the feed link it gives you. A whole-account CSV export is under Settings.',
    terms: 'That feed link is the user\u2019s own and can act like a key to their saved list, so AnF keeps it in the OS credential store, never speaks or exports it, and reads only the metadata of what the user saved. Saved articles remain their publishers\u2019 copyright.',
    homepage: 'https://www.instapaper.com',
  },
];

/** One catalogue entry by id or name (case-insensitive), or null. */
export function readingSource(name: string): ReadingSource | null {
  const wanted = name.trim().toLowerCase();
  return READING_SOURCES.find((s) => s.id === wanted || s.name.toLowerCase() === wanted) ?? null;
}

/** Spoken catalogue: every source in one breath, or one source in detail. */
export function formatReadingSources(name?: string): string {
  if (name) {
    const source = readingSource(name);
    if (!source) {
      return `I do not have a reading source called ${name}, sir. I know ${READING_SOURCES.map((s) => s.name).join(', ')}.`;
    }
    return `${source.name}, sir. ${source.what} ${source.access} Feed to add: ${source.feedPattern}. ${source.terms}`;
  }
  const lines = READING_SOURCES.map((s) => `${s.name}: ${s.what} ${s.access}`);
  return (
    `Here are the reading sources, sir. ${lines.join(' ')} ` +
    'AnF bundles none of their content and subscribes to nothing by itself: add a feed you chose, ' +
    'for example by saying "add reading feed" followed by its https address, and I will brief you from it.'
  );
}

/** "reading sources", "what can i read", "where can i read essays", "reading catalogue". */
export function isReadingSourcesRequest(lower: string): boolean {
  const said = bareRequest(lower);
  return /^(?:(?:tell|give|show) me (?:the )?reading sources|(?:the )?reading (?:sources|catalogue|catalog)|what (?:can|should) i read|where can i read(?: essays| newsletters| books| articles)?|reading source (?:aeon|substack|gutenberg|project gutenberg|instapaper))$/.test(
    said,
  );
}

/** The named source in "reading source aeon", else undefined. */
export function readingSourceNameFromRequest(lower: string): string | undefined {
  const m = /^reading source (.+)$/.exec(bareRequest(lower));
  return m?.[1];
}

/** "morning reading briefing", "reading briefing", "top essay", "today's top essay". */
export function isReadingBriefingRequest(lower: string): boolean {
  const said = bareRequest(lower);
  return /^(?:(?:tell|give) me (?:the |my )?(?:morning reading briefing|reading briefing|top essay)|(?:the |my )?(?:morning reading briefing|reading briefing)|(?:today'?s )?top essay|what is (?:the |today'?s )?top essay)$/.test(
    said,
  );
}

// --- User-added feeds -------------------------------------------------------
//
// A feed address can be a credential (a private read-later list feed), so it
// is never persisted by the front end. On desktop the registry lives in the
// OS credential store behind native commands (`reading_feeds.rs`) and only
// feed names/ids cross back; elsewhere feeds are session-only memory and are
// gone when the app closes. Either way nothing is pre-subscribed.

/** What the front end may see of a saved feed: never its address. */
export interface UserReadingFeed {
  id: string;
  name: string;
}

export const MAX_USER_READING_FEEDS = 20;

interface ReadingFeedBackend {
  list(): Promise<UserReadingFeed[]>;
  add(url: string, name: string): Promise<UserReadingFeed>;
  remove(target: string): Promise<boolean>;
  fetchXml(feed: UserReadingFeed): Promise<string>;
}

/**
 * A feed URL AnF may fetch: https only, standard port, no embedded
 * credentials, a real dotted host, and never localhost or a
 * private/reserved IP literal. Rust safe_fetch re-checks the resolved
 * address on desktop; this keeps a bad paste out of the store.
 */
export function normalizeUserFeedUrl(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) return null;
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!host.includes('.') || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return null;
  if (isPrivateIpLiteral(host)) return null;
  u.hash = '';
  return u.toString();
}

function isPrivateIpLiteral(host: string): boolean {
  if (host.includes(':')) {
    // IPv6 literal: loopback, link-local and unique-local ranges.
    return host === '::1' || host.startsWith('fe8') || host.startsWith('fe9') || host.startsWith('fea') || host.startsWith('feb') || host.startsWith('fc') || host.startsWith('fd');
  }
  const parts = host.split('.');
  if (parts.length !== 4 || !parts.every((p) => /^\d{1,3}$/.test(p))) return false;
  const [a, b] = parts.map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || a >= 224;
}

type Invoke = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;

function tauriInvoke(): Invoke | undefined {
  const internals = (globalThis as unknown as { __TAURI_INTERNALS__?: { invoke?: Invoke } }).__TAURI_INTERNALS__;
  return typeof internals?.invoke === 'function' ? internals.invoke.bind(internals) : undefined;
}

function nativeBackend(invoke: Invoke): ReadingFeedBackend {
  return {
    list: async () => (await invoke('reading_feed_list')) as UserReadingFeed[],
    add: async (url, name) => (await invoke('reading_feed_add', { name, url })) as UserReadingFeed,
    remove: async (target) => (await invoke('reading_feed_remove', { target })) as boolean,
    fetchXml: async (feed) => (await invoke('reading_feed_fetch', { id: feed.id })) as string,
  };
}

/** Session-only fallback where there is no credential store: memory, never disk. */
function memoryBackend(): ReadingFeedBackend {
  let feeds: Array<UserReadingFeed & { url: string }> = [];
  return {
    list: async () => feeds.map(({ id, name }) => ({ id, name })),
    add: async (url, name) => {
      const existing = feeds.find((f) => f.url === url);
      if (existing) {
        existing.name = name;
        return { id: existing.id, name };
      }
      if (feeds.length >= MAX_USER_READING_FEEDS) {
        throw new Error(`You already have ${MAX_USER_READING_FEEDS} reading feeds, sir. Remove one before adding another.`);
      }
      const next = Math.max(0, ...feeds.map((f) => Number(f.id.replace('feed-', '')) || 0)) + 1;
      const feed = { id: `feed-${next}`, name, url };
      feeds.push(feed);
      return { id: feed.id, name };
    },
    remove: async (target) => {
      const url = normalizeUserFeedUrl(target);
      const kept = feeds.filter(
        (f) => f.id !== target && f.url !== url && f.name.toLowerCase() !== target.trim().toLowerCase(),
      );
      const removed = kept.length !== feeds.length;
      feeds = kept;
      return removed;
    },
    fetchXml: async (feed) => {
      const stored = feeds.find((f) => f.id === feed.id);
      if (!stored) throw new Error('That reading feed is no longer saved.');
      return defaultFeedFetch(stored.url);
    },
  };
}

let backendOverride: ReadingFeedBackend | null = null;
let sessionBackend: ReadingFeedBackend | null = null;

function backend(): ReadingFeedBackend {
  if (backendOverride) return backendOverride;
  const invoke = tauriInvoke();
  if (invoke) return nativeBackend(invoke);
  sessionBackend ??= memoryBackend();
  return sessionBackend;
}

/** Test seam: inject a backend, or null to restore the real one. */
export function setReadingFeedBackendForTest(next: ReadingFeedBackend | null): void {
  backendOverride = next;
}

/** Feeds the user added. Empty on a fresh install — nothing is pre-subscribed. */
export async function userReadingFeeds(): Promise<UserReadingFeed[]> {
  return backend().list();
}

/** Add (or rename) a user-chosen feed. Rejects with a plain reason on a bad address. */
export async function addUserReadingFeed(urlInput: string, nameInput?: string): Promise<UserReadingFeed> {
  const url = normalizeUserFeedUrl(urlInput);
  if (!url) {
    throw new Error('That is not a feed address I can use, sir. Paste the full https feed address, for example https://aeon.co/feed.rss');
  }
  const name = (nameInput?.trim() || new URL(url).hostname).slice(0, 80);
  return backend().add(url, name);
}

/** Remove a feed by id, exact address, or name. True when one was removed. */
export async function removeUserReadingFeed(target: string): Promise<boolean> {
  return backend().remove(target);
}

/**
 * The request as it may be logged or shown: an "add reading feed" address can
 * be a private credential, so it is replaced before the command desk writes
 * its request/TTFS log lines or action history. Other text is untouched.
 */
export function redactReadingFeedAddress(text: string): string {
  if (!/add (?:a )?reading feed/i.test(text)) return text;
  return text.replace(/https:\/\/\S+/gi, '[private feed address]');
}

/**
 * "add reading feed https://…" from the original (not lower-cased) text, so a
 * case-sensitive feed path or private token survives. Null for anything else.
 */
export function parseAddReadingFeed(text: string): { url: string } | null {
  const m = /^\s*(?:kevo[\s,]+)?add (?:a )?reading feed\s+(https:\/\/\S+)\s*[.!?]*\s*$/i.exec(text);
  return m ? { url: m[1] } : null;
}

// --- Feed XML: metadata and excerpt only ------------------------------------

export interface ReadingItem {
  title: string;
  /** https link to read at the source. */
  url: string;
  author?: string;
  /** Publication date as the feed stated it (ISO when it parses). */
  published?: string;
  /** Short excerpt from the feed's own description/summary, never full text. */
  excerpt?: string;
  /** Name of the user feed it came from. */
  source?: string;
}

export const MAX_READING_EXCERPT_CHARS = 280;
const MAX_FEED_XML_CHARS = 2_000_000;

const NAMED_XML_ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function decodeXmlEntities(text: string): string {
  // One pass: each entity is decoded exactly once, so `&amp;lt;` stays `&lt;`.
  return text.replace(/&(?:#x([0-9a-fA-F]+);|#(\d+);|(amp|lt|gt|quot|apos|nbsp);)/g, (m, hex: string, dec: string, named: string) => {
    try {
      if (hex) return String.fromCodePoint(Number.parseInt(hex, 16));
      if (dec) return String.fromCodePoint(Number.parseInt(dec, 10));
    } catch {
      return m;
    }
    return NAMED_XML_ENTITIES[named] ?? m;
  });
}

function tagText(block: string, tag: string): string {
  const m = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i').exec(block);
  if (!m) return '';
  return decodeXmlEntities(m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')).trim();
}

function cleanExcerpt(raw: string): string {
  const text = raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= MAX_READING_EXCERPT_CHARS) return text;
  const cut = text.slice(0, MAX_READING_EXCERPT_CHARS);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 0 ? cut.slice(0, lastSpace) : cut).trimEnd()}\u2026`;
}

function httpsLink(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' && !u.username && !u.password ? u.toString() : null;
  } catch {
    return null;
  }
}

function isoDate(raw: string): string | undefined {
  if (!raw) return undefined;
  const t = Date.parse(raw);
  return Number.isNaN(t) ? undefined : new Date(t).toISOString();
}

/**
 * Parse RSS `<item>` or Atom/OPDS `<entry>` blocks into metadata plus a
 * short excerpt. Full-text fields are never consulted. Items without a
 * title or an https link are skipped; duplicates by link collapse.
 */
export function parseReadingFeedXml(xml: string, sourceName?: string, limit = 10): ReadingItem[] {
  if (typeof xml !== 'string' || !xml) return [];
  // Full-text subtrees are removed before entries are even discovered, so
  // an <entry>/<item> example embedded in article content can never pose as
  // a feed item, and a <summary> inside XHTML content can never pose as the
  // feed's own excerpt.
  const capped = xml
    .slice(0, MAX_FEED_XML_CHARS)
    .replace(/<content:encoded(?:\s[^>]*)?>[\s\S]*?<\/content:encoded>/gi, '')
    .replace(/<content(?:\s[^>]*)?>[\s\S]*?<\/content>/gi, '');
  const blocks = [
    ...capped.matchAll(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi),
    ...capped.matchAll(/<entry(?:\s[^>]*)?>[\s\S]*?<\/entry>/gi),
  ]
    .map((m) => ({ block: m[0], at: m.index ?? 0 }))
    .sort((a, b) => a.at - b.at);

  const seen = new Set<string>();
  const items: ReadingItem[] = [];
  for (const { block } of blocks) {
    const title = tagText(block, 'title').replace(/\s+/g, ' ');
    // RSS link is element text; Atom/OPDS link is an href. Prefer the
    // human-readable alternate/html link over OPDS acquisition (download) links.
    const atomLinks = [...block.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]);
    const attr = (tag: string, name: string) =>
      new RegExp(`\\b${name}=(?:"([^"]*)"|'([^']*)')`, 'i').exec(tag)?.slice(1).find((v) => v !== undefined) ?? '';
    const preferred =
      atomLinks.find((l) => attr(l, 'rel') === 'alternate') ??
      atomLinks.find((l) => attr(l, 'type') === 'text/html') ??
      atomLinks.find((l) => !attr(l, 'rel').startsWith('http://opds-spec.org/acquisition')) ??
      atomLinks[0] ??
      '';
    const atomLink = attr(preferred, 'href');
    const url = httpsLink(tagText(block, 'link') || decodeXmlEntities(atomLink));
    if (!title || !url || seen.has(url)) continue;
    seen.add(url);
    const item: ReadingItem = { title, url };
    const author = tagText(block, 'dc:creator') || tagText(block, 'author') || tagText(block, 'name');
    // An Atom author block nests <name>; tagText(author) would carry its markup.
    const cleanAuthor = author.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    if (cleanAuthor) item.author = cleanAuthor.slice(0, 120);
    const published = isoDate(tagText(block, 'pubDate') || tagText(block, 'published') || tagText(block, 'updated') || tagText(block, 'dc:date'));
    if (published) item.published = published;
    const excerpt = cleanExcerpt(tagText(block, 'description') || tagText(block, 'summary'));
    if (excerpt) item.excerpt = excerpt;
    if (sourceName) item.source = sourceName;
    items.push(item);
  }
  // Newest first when dates exist; undated items keep feed order after them.
  items.sort((a, b) => (b.published ?? '').localeCompare(a.published ?? ''));
  return items.slice(0, Math.max(0, limit));
}

/** Spoken morning briefing: the top essay first, then the rest by title. */
export function formatReadingBriefing(items: ReadingItem[]): string {
  if (!items.length) {
    return 'No reading in your feeds yet, sir. Add a feed you chose, for example by saying "add reading feed" followed by its https address.';
  }
  const [top, ...rest] = items;
  const topLine =
    `Your top essay, sir: ${top.title}` +
    `${top.author ? ` by ${top.author}` : ''}${top.source ? `, from ${top.source}` : ''}.` +
    `${top.excerpt ? ` ${top.excerpt}` : ''}`;
  if (!rest.length) return topLine;
  return `${topLine} Also in your reading: ${rest.map((it, i) => `${i + 2}. ${it.title}`).join('. ')}.`;
}

/** Test seam: fetch one saved feed's XML by its summary (id + name, never a URL). */
export type ReadingFeedFetch = (feed: UserReadingFeed) => Promise<string>;

async function defaultFeedFetch(url: string): Promise<string> {
  if (!hasSafeFetch()) {
    throw new Error('Reading feeds are fetched in the desktop app, sir, where the fetch can be kept to https public hosts.');
  }
  return (await safeFetchText(url, 'feed')).body;
}

export interface ReadingBriefingResult {
  ok: boolean;
  speech: string;
  items: ReadingItem[];
  /** Feed names that did not answer (names only, never their URLs). */
  failedFeeds: string[];
}

/**
 * Fetch every user-added feed (or one user-supplied feed URL for this
 * request, fetched once and not stored) and shape the briefing. One feed
 * failing never hides the rest.
 */
export async function fetchReadingBriefing(
  options: { feedUrl?: string; limit?: number; fetchText?: ReadingFeedFetch } = {},
): Promise<ReadingBriefingResult> {
  let feeds: UserReadingFeed[];
  let fetchXml: ReadingFeedFetch;
  if (options.feedUrl) {
    const url = normalizeUserFeedUrl(options.feedUrl);
    if (!url) {
      return { ok: false, speech: 'That is not a feed address I can use, sir. It needs to be a full https address.', items: [], failedFeeds: [] };
    }
    feeds = [{ id: 'one-off', name: new URL(url).hostname }];
    fetchXml = options.fetchText ?? (() => defaultFeedFetch(url));
  } else {
    feeds = await userReadingFeeds();
    fetchXml = options.fetchText ?? ((feed) => backend().fetchXml(feed));
  }
  if (!feeds.length) {
    return { ok: false, speech: formatReadingBriefing([]), items: [], failedFeeds: [] };
  }
  const limit = options.limit ?? 5;
  const perFeed = await Promise.all(
    feeds.map(async (feed) => {
      try {
        return { feed, items: parseReadingFeedXml(await fetchXml(feed), feed.name, limit) };
      } catch {
        return { feed, items: null as ReadingItem[] | null };
      }
    }),
  );
  const failedFeeds = perFeed.filter((r) => r.items === null).map((r) => r.feed.name);
  const seen = new Set<string>();
  const items = perFeed
    .flatMap((r) => r.items ?? [])
    .filter((it) => (seen.has(it.url) ? false : (seen.add(it.url), true)))
    .sort((a, b) => (b.published ?? '').localeCompare(a.published ?? ''))
    .slice(0, limit);
  if (!items.length) {
    const speech = failedFeeds.length
      ? `I could not reach your reading feed${failedFeeds.length > 1 ? 's' : ''} (${failedFeeds.join(', ')}), sir. Check the connection and try again.`
      : 'Your reading feeds answered, sir, but with nothing I can brief you on yet.';
    return { ok: false, speech, items, failedFeeds };
  }
  const note = failedFeeds.length ? ` One feed did not answer: ${failedFeeds.join(', ')}.` : '';
  return { ok: true, speech: formatReadingBriefing(items) + note, items, failedFeeds };
}

// --- Send-to-AnFBooks queue export ------------------------------------------

export type ReadingQueueFormat = 'opml' | 'csv' | 'json';

export interface ReadingQueueExport {
  format: ReadingQueueFormat;
  filename: string;
  mimeType: string;
  content: string;
  count: number;
}

function escapeXmlAttr(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function csvCell(text: string): string {
  // Neutralise spreadsheet formula injection from feed-supplied text.
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * The send-to-AnFBooks queue: article metadata, excerpt and source link
 * only — no full text and no user feed URL — as OPML, CSV or JSON for the
 * user to import on the AnFBooks side.
 */
export function buildReadingQueueExport(items: ReadingItem[], format: ReadingQueueFormat): ReadingQueueExport {
  const clean = items.filter((it) => it.title && httpsLink(it.url));
  if (format === 'json') {
    return {
      format,
      filename: 'anf-reading-queue.json',
      mimeType: 'application/json',
      count: clean.length,
      content: `${JSON.stringify(
        {
          version: 1,
          exportedFrom: 'AnF',
          kind: 'reading-queue',
          items: clean.map((it) => ({
            title: it.title,
            url: it.url,
            ...(it.author ? { author: it.author } : {}),
            ...(it.published ? { published: it.published } : {}),
            ...(it.excerpt ? { excerpt: it.excerpt } : {}),
            ...(it.source ? { source: it.source } : {}),
          })),
        },
        null,
        2,
      )}\n`,
    };
  }
  if (format === 'csv') {
    const rows = clean.map((it) =>
      [it.title, it.url, it.author ?? '', it.published ?? '', it.excerpt ?? '', it.source ?? ''].map(csvCell).join(','),
    );
    return {
      format,
      filename: 'anf-reading-queue.csv',
      mimeType: 'text/csv',
      count: clean.length,
      content: `${['title,url,author,published,excerpt,source', ...rows].join('\r\n')}\r\n`,
    };
  }
  const outlines = clean
    .map(
      (it) =>
        `    <outline text="${escapeXmlAttr(it.title)}" title="${escapeXmlAttr(it.title)}" type="link" htmlUrl="${escapeXmlAttr(it.url)}"` +
        `${it.excerpt ? ` description="${escapeXmlAttr(it.excerpt)}"` : ''}` +
        `${it.published ? ` created="${escapeXmlAttr(it.published)}"` : ''}/>` ,
    )
    .join('\n');
  return {
    format,
    filename: 'anf-reading-queue.opml',
    mimeType: 'text/x-opml',
    count: clean.length,
    content:
      `<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0">\n  <head>\n    <title>AnF reading queue</title>\n  </head>\n  <body>\n${outlines}${outlines ? '\n' : ''}  </body>\n</opml>\n`,
  };
}

/** Offer the export as a file download where the platform supports it. */
export function downloadReadingQueueExport(queue: ReadingQueueExport): boolean {
  try {
    if (typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') return false;
    const url = URL.createObjectURL(new Blob([queue.content], { type: `${queue.mimeType};charset=utf-8` }));
    const a = document.createElement('a');
    a.href = url;
    a.download = queue.filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
    return true;
  } catch {
    return false;
  }
}
