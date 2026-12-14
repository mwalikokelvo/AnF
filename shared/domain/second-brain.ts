/**
 * Second-brain compile loop — thin core (draft PR #375 design, unpaused
 * by Kelvin Dec 13, 2026).
 *
 * Raw inbox -> compiled local Markdown wiki with backlinks/provenance ->
 * answers from the wiki citing provenance -> good answers saved back to
 * the inbox -> recompile/lint. Local only, plain Markdown, no cloud.
 *
 * Privacy hard rule: every install starts empty. Nothing here ships with
 * seed/personal content; pages exist only from items the user dropped in.
 * Kelvin's memory/notes/vault are never bundled, committed, synced or
 * shipped — this module only transforms what it is handed, in memory.
 *
 * Context-budget guardrail: answers retrieve small cited slices under a
 * hard character budget, never the whole wiki.
 *
 * Smart allocation: this lives in shared/domain (platform-neutral, zero
 * dependencies) so AnFBooks can reuse the same core for book notes later;
 * each app ships only its own adapter/UI slice.
 */
import { references } from './knowledge-data';

export type PageStatus = 'draft' | 'distilled' | 'live' | 'rejected';
export type Sensitivity = 'general' | 'theology' | 'identity' | 'decision';

export interface InboxItem {
  /** File/note name as dropped in, e.g. "retreat-notes.md". */
  name: string;
  text: string;
  kind?: 'note' | 'file' | 'answer';
  sensitivity?: Sensitivity;
  /** Requested status; sensitive pages stay draft until approved. */
  status?: PageStatus;
  /** Kelvin/user approval — required before a sensitive page goes live. */
  approved?: boolean;
  /** Extra provenance (e.g. wiki pages an answer was saved from). */
  sources?: string[];
}

export interface Provenance {
  source: string;
  /** FNV-1a hash of the raw text — detects change, reveals nothing. */
  hash: string;
  chars: number;
}

export interface WikiPage {
  title: string;
  slug: string;
  status: PageStatus;
  sensitivity: Sensitivity;
  approved: boolean;
  /** Raw body, unchanged from the inbox item. */
  body: string;
  /** Full compiled Markdown: frontmatter + body + Links/Backlinks/Provenance. */
  markdown: string;
  /** Titles this page links to (explicit [[wikilinks]] + title mentions). */
  links: string[];
  /** Titles linking here, computed at compile time. */
  backlinks: string[];
  provenance: Provenance[];
}

export interface LintIssue {
  kind: 'orphan' | 'broken-link' | 'missing-provenance' | 'duplicate-title' | 'unapproved-live';
  page: string;
  detail: string;
}

export interface CompileResult {
  pages: WikiPage[];
  indexMarkdown: string;
  lint: LintIssue[];
}

export interface AnswerCitation {
  title: string;
  slug: string;
  /** Provenance source names behind the cited page. */
  sources: string[];
  excerpt: string;
}

export interface WikiAnswer {
  text: string;
  citations: AnswerCitation[];
  usedChars: number;
  budgetChars: number;
  truncated: boolean;
}

export const DEFAULT_ANSWER_BUDGET_CHARS = 4000;
const SENSITIVE: Sensitivity[] = ['theology', 'identity', 'decision'];
const STOPWORDS = new Set('the a an and or of to in is are was were what who when where why how do does did i my me we you it this that with for on at from as be been have has'.split(' '));

export function hashText(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

function slugify(title: string): string {
  const slug = title.toLocaleLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return slug || 'untitled';
}

function titleOf(item: InboxItem): string {
  const heading = /^#\s+(.+)$/m.exec(item.text)?.[1]?.trim();
  if (heading) return heading;
  const firstLine = item.text.split('\n').map((l) => l.trim()).find(Boolean);
  if (firstLine && firstLine.length <= 80 && !/[.!?]$/.test(firstLine)) return firstLine;
  return item.name.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ').trim() || 'Untitled';
}

function resolveStatus(item: InboxItem): PageStatus {
  const requested = item.status ?? 'distilled';
  // Theology/identity/decision pages need approval before becoming live.
  if (requested === 'live' && SENSITIVE.includes(item.sensitivity ?? 'general') && !item.approved) {
    return 'draft';
  }
  return requested;
}

function mentionsTitle(body: string, title: string): boolean {
  const escaped = title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'iu').test(body);
}

const yaml = (v: string) => `"${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

/**
 * Compile inbox items into a linked Markdown wiki. Deterministic for the
 * same input (pass `now` to pin the compiled date). Empty inbox compiles
 * to an empty wiki — a fresh install ships no personal data.
 */
export function compileSecondBrain(items: InboxItem[], opts: { now?: string } = {}): CompileResult {
  const now = opts.now ?? new Date().toISOString();
  const slugCounts = new Map<string, number>();
  const drafts = items.map((item) => {
    const title = titleOf(item);
    const base = slugify(title);
    const n = (slugCounts.get(base) ?? 0) + 1;
    slugCounts.set(base, n);
    return { item, title, slug: n === 1 ? base : `${base}-${n}` };
  });
  const titles = drafts.map((d) => d.title);

  const pages: WikiPage[] = drafts.map(({ item, title, slug }) => {
    const explicit = references(item.text).links;
    const mentioned = titles.filter((t) => t !== title && mentionsTitle(item.text, t));
    const links = [...new Set([...explicit, ...mentioned])];
    return {
      title,
      slug,
      status: resolveStatus(item),
      sensitivity: item.sensitivity ?? 'general',
      approved: !!item.approved,
      body: item.text,
      markdown: '',
      links,
      backlinks: [],
      provenance: [
        { source: item.name, hash: hashText(item.text), chars: item.text.length },
        ...(item.sources ?? []).map((s) => ({ source: s, hash: hashText(s), chars: 0 })),
      ],
    };
  });

  for (const page of pages) {
    page.backlinks = pages
      .filter((p) => p !== page && p.links.some((l) => l.toLocaleLowerCase() === page.title.toLocaleLowerCase()))
      .map((p) => p.title);
  }

  for (const page of pages) {
    const frontmatter = [
      '---',
      `title: ${yaml(page.title)}`,
      `status: ${page.status}`,
      `sensitivity: ${page.sensitivity}`,
      `compiled: ${yaml(now)}`,
      'sources:',
      ...page.provenance.map((p) => `  - ${yaml(p.source)} # fnv1a:${p.hash} chars:${p.chars}`),
      '---',
    ].join('\n');
    const links = page.links.length ? `\n\n## Links\n\n${page.links.map((l) => `- [[${l}]]`).join('\n')}` : '';
    const backlinks = page.backlinks.length ? `\n\n## Backlinks\n\n${page.backlinks.map((l) => `- [[${l}]]`).join('\n')}` : '';
    const provenance = `\n\n## Provenance\n\n${page.provenance.map((p) => `- ${p.source} (fnv1a:${p.hash}, ${p.chars} chars)`).join('\n')}`;
    page.markdown = `${frontmatter}\n\n# ${page.title}\n\n${page.body.trim()}${links}${backlinks}${provenance}\n`;
  }

  const visible = pages.filter((p) => p.status !== 'rejected');
  const indexMarkdown = visible.length
    ? `# Second brain index\n\nCompiled ${now}. ${visible.length} page(s), local only.\n\n${visible.map((p) => `- [[${p.title}]] — ${p.status}${p.backlinks.length ? ` · ${p.backlinks.length} backlink(s)` : ''}`).join('\n')}\n`
    : `# Second brain index\n\nCompiled ${now}. No pages yet — drop notes or files in the inbox and compile.\n`;

  return { pages, indexMarkdown, lint: lintWiki(pages) };
}

/** Lint a compiled wiki: orphans, broken links, missing provenance, duplicates, unapproved live sensitive pages. */
export function lintWiki(pages: WikiPage[]): LintIssue[] {
  const issues: LintIssue[] = [];
  const titleSet = new Set(pages.map((p) => p.title.toLocaleLowerCase()));
  const seen = new Set<string>();
  for (const page of pages) {
    const key = page.title.toLocaleLowerCase();
    if (seen.has(key)) issues.push({ kind: 'duplicate-title', page: page.title, detail: `Another page is already titled "${page.title}".` });
    seen.add(key);
    if (!page.provenance.length || page.provenance.every((p) => !p.source)) {
      issues.push({ kind: 'missing-provenance', page: page.title, detail: 'Page has no provenance source.' });
    }
    if (page.status === 'live' && SENSITIVE.includes(page.sensitivity) && !page.approved) {
      issues.push({ kind: 'unapproved-live', page: page.title, detail: `${page.sensitivity} page is live without approval.` });
    }
    for (const link of page.links) {
      if (!titleSet.has(link.toLocaleLowerCase())) {
        issues.push({ kind: 'broken-link', page: page.title, detail: `Links to missing page [[${link}]].` });
      }
    }
    const validOut = page.links.some((l) => titleSet.has(l.toLocaleLowerCase()) && l.toLocaleLowerCase() !== key);
    if (pages.length > 1 && page.status !== 'rejected' && !validOut && !page.backlinks.length) {
      issues.push({ kind: 'orphan', page: page.title, detail: 'No links in or out — connect it or reject it.' });
    }
  }
  return issues;
}

function queryTerms(query: string): string[] {
  return [...new Set(query.toLocaleLowerCase().split(/[^\p{L}\p{N}]+/u).filter((t) => t.length > 2 && !STOPWORDS.has(t)))];
}

function excerptFor(page: WikiPage, terms: string[], maxChars: number): string {
  const sentences = page.body.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/);
  const hits = sentences.filter((s) => terms.some((t) => s.toLocaleLowerCase().includes(t)));
  const picked = (hits.length ? hits : sentences.slice(0, 2)).join(' ').trim();
  return picked.length > maxChars ? `${picked.slice(0, maxChars - 1)}…` : picked;
}

/**
 * Answer from the wiki with cited provenance, under a hard character
 * budget: small relevant slices only, never the whole wiki in context.
 * Extractive (no model call) — the local brain can rephrase these slices,
 * but citations always trace to a page and its provenance sources.
 */
export function answerFromWiki(pages: WikiPage[], query: string, opts: { budgetChars?: number } = {}): WikiAnswer {
  const budgetChars = Math.max(200, opts.budgetChars ?? DEFAULT_ANSWER_BUDGET_CHARS);
  const terms = queryTerms(query);
  const scored = pages
    .filter((p) => p.status === 'live' || p.status === 'distilled')
    .map((page) => {
      const title = page.title.toLocaleLowerCase();
      const body = page.body.toLocaleLowerCase();
      let score = 0;
      for (const t of terms) {
        if (title.includes(t)) score += 3;
        score += Math.min(5, body.split(t).length - 1);
      }
      return { page, score };
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score || a.page.title.localeCompare(b.page.title));

  if (!terms.length || !scored.length) {
    return { text: 'Nothing in your second brain answers that yet. Drop a note in the inbox and compile.', citations: [], usedChars: 0, budgetChars, truncated: false };
  }

  const citations: AnswerCitation[] = [];
  let usedChars = 0;
  let truncated = false;
  for (const { page } of scored) {
    const remaining = budgetChars - usedChars;
    if (remaining < 120) { truncated = true; break; }
    const sources = page.provenance.map((p) => p.source);
    const overhead = page.title.length + sources.join(', ').length + 16;
    const excerpt = excerptFor(page, terms, Math.max(60, Math.min(remaining - overhead, 900)));
    citations.push({ title: page.title, slug: page.slug, sources, excerpt });
    usedChars += excerpt.length + overhead;
    if (citations.length >= 5) { truncated = scored.length > 5; break; }
  }
  const text = citations.map((c) => `${c.excerpt} [${c.title} — source: ${c.sources.join(', ')}]`).join('\n\n');
  return { text, citations, usedChars, budgetChars, truncated };
}

/** Save a good answer back to the inbox so the next compile links it in. */
export function saveAnswerToInbox(question: string, answer: WikiAnswer): InboxItem {
  const title = `Answer: ${question.trim().replace(/\?+$/, '')}`.slice(0, 90);
  const sources = answer.citations.map((c) => c.title);
  const text = `# ${title}\n\n**Q:** ${question.trim()}\n\n${answer.text}\n\n## Sources\n\n${sources.map((s) => `- [[${s}]]`).join('\n') || '- (none)'}\n`;
  return { name: `${slugify(title)}.md`, text, kind: 'answer', sources };
}

/** One-file Markdown export of the whole wiki (index + pages), for the user to keep/move. */
export function wikiToMarkdownBundle(result: CompileResult): string {
  const parts = [`<!-- file: index.md -->\n\n${result.indexMarkdown}`];
  for (const page of result.pages) parts.push(`<!-- file: wiki/${page.slug}.md -->\n\n${page.markdown}`);
  if (result.lint.length) {
    parts.push(`<!-- file: lint.md -->\n\n# Lint\n\n${result.lint.map((i) => `- ${i.kind}: ${i.page} — ${i.detail}`).join('\n')}\n`);
  }
  return parts.join('\n---\n\n');
}
