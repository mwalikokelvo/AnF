/**
 * Second-brain compile loop — thin core (draft PR #375 design, unpaused
 * by the user, Dec 13, 2026).
 *
 * Raw inbox -> compiled local Markdown wiki with backlinks/provenance ->
 * answers from the wiki citing provenance -> good answers saved back to
 * the inbox -> recompile/lint. Local only, plain Markdown, no cloud.
 *
 * Privacy hard rule: every install starts empty. Nothing here ships with
 * seed/personal content; pages exist only from items the user dropped in.
 * The user's memory/notes/vault are never bundled, committed, synced or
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
  /** User approval — required before a sensitive page goes live. */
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


const PAGE_STATUSES: PageStatus[] = ['draft', 'distilled', 'live', 'rejected'];
const SENSITIVITIES: Sensitivity[] = ['general', 'theology', 'identity', 'decision'];

/**
 * Turn one real note (plus its attached sources) into inbox items, carrying
 * the note's own classification through. A note may declare in frontmatter:
 *
 *   ---
 *   status: draft            (draft | distilled | live | rejected)
 *   sensitivity: decision    (general | theology | identity | decision)
 *   approved: true
 *   ---
 *
 * Draft/rejected and sensitive-unapproved notes compile but never answer,
 * and attached sources inherit the note's classification, so an attachment
 * cannot leak a draft. An unmarked note is simply the user's own note,
 * compiled distilled exactly as the second brain always has — there is no
 * hidden classification to invent. Frontmatter itself never enters the wiki
 * body, so it can never be quoted back as an answer.
 */
export function inboxItemsForNote(
  name: string,
  text: string,
  sources: { name: string; text?: string }[] = [],
): InboxItem[] {
  let body = text;
  const fields: Record<string, string> = {};
  const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text);
  if (frontmatter && /^[A-Za-z0-9_-]+:/m.test(frontmatter[1])) {
    body = text.slice(frontmatter[0].length);
    for (const line of frontmatter[1].split('\n')) {
      const m = /^([A-Za-z0-9_-]+):\s*"?([^"\n]+?)"?\s*$/.exec(line.trim());
      if (m) fields[m[1].toLocaleLowerCase()] = m[2].trim().toLocaleLowerCase();
    }
  }
  const classification = {
    status: PAGE_STATUSES.includes(fields.status as PageStatus) ? fields.status as PageStatus : undefined,
    sensitivity: SENSITIVITIES.includes(fields.sensitivity as Sensitivity) ? fields.sensitivity as Sensitivity : undefined,
    approved: fields.approved === 'true' ? true : fields.approved === 'false' ? false : undefined,
  };
  return [
    { name: `${name}.md`, text: body, ...classification },
    ...sources.filter((s) => s.text).map((s) => ({ name: s.name, text: s.text!, kind: 'file' as const, ...classification })),
  ];
}

// ---------------------------------------------------------------------------
// Instant cited answers — the no-model path (Dec 20, 2026).
//
// Why: the routine local model is the slow part of AnF on a small laptop
// (generation paging, minutes under real load). A question about the user's
// own notes should never pay that cost. This engine pre-computes, once at
// compile time, a sentence-level inverted index plus the wiki's concepts
// (page titles, headings, wikilinks), then answers by retrieval alone:
// verbatim sentences from the user's own pages, each cited to its page and
// provenance source — or an honest refusal when the notes do not cover the
// question. No model call, no network, no invented wording, and nothing
// pre-loaded: an empty wiki indexes to nothing and refuses everything.
// ---------------------------------------------------------------------------

const ASK_STOPWORDS = new Set((
  'the a an and or of to in is are was were what who whom when where why how which do does did can could should would ' +
  'i my me we you your it its this that these those with for on at from as be been have has had not no yes if then than ' +
  'often much many any all about into over under again there here tell show give find please say said says note notes ' +
  'el la los las un una unos unas de del en y o que es son era como cuando donde por para con sin se su sus mi mis tu ' +
  'cual cuales quien quienes cuanto cuanta cuantos cuantas hay tiene tienen mas menos este esta estos estas eso'
).split(' '));

/** Lowercase + strip diacritics, so "oración" and "oracion" are one term. */
function fold(text: string): string {
  return text.toLocaleLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
}

/**
 * Light suffix stemming for English and Spanish plurals/verb endings —
 * enough that "tomatoes/watering" meets "tomato/water", never so much that
 * unrelated words collide ("note" and "nothing" stay apart).
 */
function stem(word: string): string {
  if (word.length > 6 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  for (const suffix of ['iendo', 'ando', 'ados', 'adas', 'ado', 'ada', 'ing', 'ed']) {
    if (word.length > suffix.length + 3 && word.endsWith(suffix)) return word.slice(0, -suffix.length);
  }
  if (word.endsWith('iones')) return word.slice(0, -2); // oraciones -> oracion
  // Only true -es plurals lose both letters (tomatoes, classes, churches);
  // grapes/apples/notes lose just the s, meeting their singulars.
  if (word.length > 4 && /(?:ses|xes|zes|ches|shes|oes)$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s')) return word.slice(0, -1);
  return word;
}

function askTokens(text: string): string[] {
  return fold(text).split(/[^\p{L}\p{N}]+/u)
    .filter((t) => (t.length > 2 || /^\d+$/.test(t)) && !ASK_STOPWORDS.has(t))
    .map(stem);
}

interface CitedPassage {
  page: WikiPage;
  /** Heading the sentence sat under, '' for the page opening. */
  heading: string;
  /** The sentence, verbatim (Markdown link syntax unwrapped, words untouched). */
  text: string;
  tokens: string[];
  /** Title + heading terms: they count for coverage, weighted below body hits. */
  contextTerms: Set<string>;
  /** Folded text, pre-computed so dedupe never re-folds at ask time. */
  key: string;
}

export interface CitedConcept {
  label: string;
  /** Folded token sequence matched against a question. */
  tokens: string[];
  slugs: string[];
}

export interface CitedIndex {
  passages: CitedPassage[];
  /** term -> passage index -> term frequency in that sentence. */
  postings: Map<string, Map<number, number>>;
  concepts: CitedConcept[];
  /** Concepts by first token, so a question never scans the whole wiki. */
  conceptsByFirstToken: Map<string, CitedConcept[]>;
  pageCount: number;
  averageLength: number;
}

export interface InstantCitedAnswer extends WikiAnswer {
  status: 'answered' | 'refused';
  /** Plain reason on a refusal; '' when answered. */
  reason: string;
  /** 'strong' when the cited sentences cover (almost) every content term. */
  confidence: 'strong' | 'partial' | 'none';
  /** Content terms of the question no cited sentence covers. */
  missingTerms: string[];
  /** Wiki concepts (titles/headings/links) the question named. */
  concepts: string[];
  /** Measured retrieval time. No model ran, so this is the whole answer. */
  elapsedMs: number;
}

/** Split one page into cited sentences, tracking the heading above each. */
function passagesOf(page: WikiPage): CitedPassage[] {
  const passages: CitedPassage[] = [];
  let heading = '';
  for (const rawLine of page.body.split('\n')) {
    const line = rawLine.trim();
    const headingMatch = /^#{1,6}\s+(.+)$/.exec(line);
    if (headingMatch) { heading = headingMatch[1].trim(); continue; }
    if (!line || /^[-*_]{3,}$/.test(line) || line.startsWith('```')) continue;
    const clean = line
      .replace(/^\s*(?:[-*+]|\d+[.)])\s+/, '')
      .replace(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .trim();
    for (const sentence of clean.split(/(?<=[.!?])\s+(?=[\p{Lu}\d"“¿¡])/u)) {
      const text = sentence.trim();
      if (text.length < 3) continue; // short facts count: "Water daily." is an answer
      const tokens = askTokens(text);
      if (!tokens.length) continue;
      passages.push({
        page, heading: heading === page.title ? '' : heading, text, tokens,
        contextTerms: new Set([...askTokens(page.title), ...askTokens(heading)]), key: fold(text),
      });
    }
  }
  return passages;
}

/**
 * Pre-compute the retrieval index once, at compile time. Only live/distilled
 * pages enter it, and a sensitive page enters only when approved — whatever
 * its status. Status alone is not the gate: compile defaults a missing
 * status to distilled and only demotes unapproved sensitive pages that asked
 * to go live, so a note marked only `sensitivity: decision` (or distilled +
 * sensitive) is distilled in the user's own wiki yet must still never answer.
 * Checking sensitivity here, at the one answering gate, also covers pages
 * handed in directly rather than compiled, and attachments, which inherit
 * the note's classification. Drafts and rejected pages never answer either.
 */
export function buildCitedIndex(pages: WikiPage[]): CitedIndex {
  const visible = pages.filter((p) =>
    (p.status === 'live' || p.status === 'distilled') && !(SENSITIVE.includes(p.sensitivity) && !p.approved));
  const passages = visible.flatMap(passagesOf);
  const postings = new Map<string, Map<number, number>>();
  passages.forEach((passage, i) => {
    const counts = new Map<string, number>();
    for (const t of passage.tokens) counts.set(t, (counts.get(t) ?? 0) + 1);
    // Context terms are findable too (frequency 0 marks "title/heading only").
    for (const t of passage.contextTerms) if (!counts.has(t)) counts.set(t, 0);
    for (const [term, tf] of counts) {
      let posting = postings.get(term);
      if (!posting) postings.set(term, posting = new Map());
      posting.set(i, tf);
    }
  });

  const conceptMap = new Map<string, CitedConcept>();
  const addConcept = (label: string, slug: string) => {
    const tokens = askTokens(label);
    if (!tokens.length) return;
    const key = tokens.join(' ');
    const existing = conceptMap.get(key);
    if (existing) { if (!existing.slugs.includes(slug)) existing.slugs.push(slug); }
    else conceptMap.set(key, { label, tokens, slugs: [slug] });
  };
  for (const page of visible) {
    addConcept(page.title, page.slug);
    for (const link of page.links) addConcept(link, page.slug);
    for (const m of page.body.matchAll(/^#{2,6}\s+(.+)$/gm)) addConcept(m[1].trim(), page.slug);
  }

  const concepts = [...conceptMap.values()];
  const conceptsByFirstToken = new Map<string, CitedConcept[]>();
  for (const concept of concepts) {
    const list = conceptsByFirstToken.get(concept.tokens[0]) ?? [];
    list.push(concept);
    conceptsByFirstToken.set(concept.tokens[0], list);
  }
  return {
    passages, postings, concepts, conceptsByFirstToken, pageCount: visible.length,
    averageLength: passages.length ? passages.reduce((n, p) => n + p.tokens.length, 0) / passages.length : 0,
  };
}

/** BM25 over the sentence index, with phrase and named-concept bonuses. */
function scorePassages(index: CitedIndex, terms: string[], conceptSlugs: Set<string>) {
  const total = index.passages.length;
  const scores = new Map<number, { score: number; matched: Set<string> }>();
  const present = terms.filter((t) => index.postings.has(t));
  // A term in a fifth of all sentences cannot pick an answer by itself, so
  // it never creates candidates -- it only adds coverage to sentences a
  // discriminating term already found. That keeps common-word questions
  // instant on a large wiki and stops "entry observations" outvoting content.
  const discriminating = present.filter((t) => index.postings.get(t)!.size <= Math.max(50, total * 0.2));
  const seeds = discriminating.length ? discriminating
    : present.slice().sort((a, b) => index.postings.get(a)!.size - index.postings.get(b)!.size).slice(0, 1);
  const add = (term: string, i: number, tf: number) => {
    const posting = index.postings.get(term)!;
    const idf = Math.log(1 + (total - posting.size + 0.5) / (posting.size + 0.5));
    const passage = index.passages[i];
    const entry = scores.get(i) ?? { score: 0, matched: new Set<string>() };
    entry.matched.add(term);
    // A title/heading-only hit proves relevance, a body hit proves content.
    entry.score += tf === 0 ? idf * 0.4 : idf * (tf * 2.2) / (tf + 1.2 * (0.25 + 0.75 * passage.tokens.length / (index.averageLength || 1)));
    scores.set(i, entry);
  };
  for (const term of seeds) for (const [i, tf] of index.postings.get(term)!) add(term, i, tf);
  for (const term of present) {
    if (seeds.includes(term)) continue;
    const posting = index.postings.get(term)!;
    for (const i of scores.keys()) { const tf = posting.get(i); if (tf !== undefined) add(term, i, tf); }
  }
  const phrase = terms.join(' ');
  return [...scores.entries()].map(([i, entry]) => {
    const passage = index.passages[i];
    let { score } = entry;
    if (terms.length > 1 && entry.matched.size === terms.length && passage.tokens.join(' ').includes(phrase)) score += 3;
    if (conceptSlugs.has(passage.page.slug)) score += 1.5;
    return { passage, score, matched: entry.matched, at: i };
  }).sort((a, b) => b.score - a.score || a.at - b.at); // index tie-break: deterministic, no localeCompare over thousands of hits
}

/**
 * Answer a question from the pre-computed index, or refuse.
 *
 * Cite-or-refuse rule: an answer needs one sentence covering at least 60%
 * of the question's content terms, or up to three sentences that together
 * cover at least 80% (each matching two or more terms). One shared common
 * word is never an answer. Everything returned is verbatim from the user's
 * pages with its citation; the local model is not consulted, so the answer
 * cannot hallucinate and cannot take minutes.
 */
export function askCitedIndex(index: CitedIndex, query: string, opts: { budgetChars?: number } = {}): InstantCitedAnswer {
  const started = performance.now();
  const budgetChars = Math.max(200, opts.budgetChars ?? DEFAULT_ANSWER_BUDGET_CHARS);
  const done = (partial: Partial<InstantCitedAnswer> & Pick<InstantCitedAnswer, 'status' | 'text'>): InstantCitedAnswer => ({
    citations: [], usedChars: 0, budgetChars, truncated: false, reason: '', confidence: 'none',
    missingTerms: [], concepts: [], ...partial, elapsedMs: performance.now() - started,
  });
  const refuse = (reason: string, missingTerms: string[] = [], concepts: string[] = []) => done({
    status: 'refused', reason, missingTerms, concepts,
    text: `Your notes do not answer that yet — ${reason} Add a note and compile again, or ask the local model instead.`,
  });

  const terms = [...new Set(askTokens(query))];
  if (!index.passages.length) return refuse('your second brain is empty, so there is nothing to cite.');
  if (!terms.length) return refuse('that question has no content words to look up.');

  const queryTokens = askTokens(query);
  const padded = ` ${queryTokens.join(' ')} `;
  const named = [...new Set(queryTokens.flatMap((t) => index.conceptsByFirstToken.get(t) ?? []))]
    .filter((c) => c.tokens.length <= queryTokens.length && padded.includes(` ${c.tokens.join(' ')} `));
  const concepts = named.map((c) => c.label);
  const ranked = scorePassages(index, terms, new Set(named.flatMap((c) => c.slugs)));
  if (!ranked.length) return refuse('none of its words appear in your notes.', terms, concepts);

  const bestCoverage = ranked.reduce((n, r) => Math.max(n, r.matched.size), 0) / terms.length;
  const combined = new Set(ranked.filter((r) => r.matched.size >= 2).slice(0, 3).flatMap((r) => [...r.matched]));
  if (bestCoverage < 0.6 && combined.size / terms.length < 0.8) {
    const found = new Set(ranked.flatMap((r) => [...r.matched]));
    return refuse(
      'only scattered words match, no sentence actually covers it, and a cited answer is never guessed.',
      terms.filter((t) => !found.has(t)), concepts,
    );
  }

  // Greedy pick: most new coverage first, score breaks ties; at most two
  // sentences per page, no duplicate sentence, hard character budget.
  const picked: typeof ranked = [];
  const covered = new Set<string>();
  const perPage = new Map<string, number>();
  const seenText = new Set<string>();
  let usedChars = 0;
  let truncated = false;
  // Top 100 by score is far more than four citations need, and keeps a
  // question made of very common words instant on a large wiki.
  const pool = ranked.filter((r) => r.matched.size >= (terms.length === 1 ? 1 : 2) || r.matched.size / terms.length >= 0.6).slice(0, 100);
  while (picked.length < 4) {
    const next = pool
      .filter((r) => !picked.includes(r) && !seenText.has(r.passage.key) && (perPage.get(r.passage.page.slug) ?? 0) < 2)
      .sort((a, b) => {
        const gain = (r: typeof a) => [...r.matched].filter((t) => !covered.has(t)).length;
        return gain(b) - gain(a) || b.score - a.score;
      })[0];
    if (!next) break;
    if (picked.length && ![...next.matched].some((t) => !covered.has(t)) && covered.size >= terms.length) break;
    const overhead = next.passage.page.title.length + next.passage.page.provenance.map((p) => p.source).join(', ').length + 16
      + (next.passage.heading ? next.passage.heading.length + 2 : 0) + (picked.length ? 2 : 0);
    if (usedChars + next.passage.text.length + overhead > budgetChars) { truncated = true; break; }
    picked.push(next);
    seenText.add(next.passage.key);
    perPage.set(next.passage.page.slug, (perPage.get(next.passage.page.slug) ?? 0) + 1);
    for (const t of next.matched) covered.add(t);
    usedChars += next.passage.text.length + overhead;
    if (covered.size >= terms.length && picked.length >= 2) break;
  }
  if (!picked.length) return refuse('the matching sentences do not fit the answer budget.', terms, concepts);
  // The rule applies to what is actually returned, after dedupe, per-page
  // limits and budget — not to the ranked pool it was chosen from.
  const pickedBest = picked.reduce((n, r) => Math.max(n, r.matched.size), 0) / terms.length;
  if (pickedBest < 0.6 && covered.size / terms.length < 0.8) {
    return refuse('the sentences that fit do not together cover it, and a cited answer is never guessed.',
      terms.filter((t) => !covered.has(t)), concepts);
  }

  const citations: AnswerCitation[] = picked.map(({ passage }) => ({
    title: passage.page.title, slug: passage.page.slug,
    sources: passage.page.provenance.map((p) => p.source),
    excerpt: passage.heading ? `${passage.heading}: ${passage.text}` : passage.text,
  }));
  const missingTerms = terms.filter((t) => !covered.has(t));
  return done({
    status: 'answered', citations, usedChars, truncated, missingTerms, concepts,
    confidence: covered.size / terms.length >= 0.85 ? 'strong' : 'partial',
    text: citations.map((c) => `${c.excerpt} [${c.title} — source: ${c.sources.join(', ')}]`).join('\n\n'),
  });
}

/**
 * Answer from the wiki with cited provenance, under a hard character
 * budget. Convenience wrapper that builds the index on the spot — callers
 * that ask more than once should keep a `buildCitedIndex` result and call
 * `askCitedIndex`, which is the instant path.
 */
export function answerFromWiki(pages: WikiPage[], query: string, opts: { budgetChars?: number } = {}): InstantCitedAnswer {
  return askCitedIndex(buildCitedIndex(pages), query, opts);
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
