// Free Learning Desk: original local tools inspired by free-learning
// services, built without copying their code, content or look.
//
// Honesty contract:
// - Courses: a curated catalogue of links only. Courses live on the
//   provider's site (labelled external); AnF hosts no course content,
//   scrapes nothing and needs no account. Licence/free truth is stated
//   per provider and the course page is the final word.
// - Lecture notes: transcript text is handled on this device only.
//   Nothing is uploaded. Audio import records the file only — file
//   transcription is NOT run here (the native ears pipeline is a live
//   microphone feature, not a file transcriber), so that step is
//   labelled manual: paste/import a transcript instead.
// - Papers: Semantic Scholar's public Academic Graph API, called only
//   when the user taps Search; the query goes to Semantic Scholar and
//   nowhere else. No key is used: unauthenticated requests share one
//   rate-limit pool with every other keyless user, so 429s are normal
//   under load and are reported, never retried in a loop. Claim rows
//   come from abstracts only — not a full-text verdict.
// - Summarize: extractive and offline by default (sentences are picked
//   from the text, never rewritten). A local model / bring-your-own-key
//   route is optional, manual, and labelled where offered; this module
//   never sends text anywhere.

export interface Course {
  id: string; provider: string; title: string; subject: string;
  level: string; url: string; freeTruth: string; licence: string;
}
const MIT = {
  provider: 'MIT OpenCourseWare',
  freeTruth: 'Free, no account, no credit or certificate — published course materials.',
  licence: 'CC BY-NC-SA 4.0 (third-party readings excluded; check the course page).',
};
const HARVARD = {
  provider: 'Harvard (free catalogue)',
  freeTruth: 'Free to learn; some courses offer a paid certificate — the free route needs no payment.',
  licence: 'Varies by course — check the course page before reusing material.',
};
const YALE = {
  provider: 'Yale Open Courses',
  freeTruth: 'Free recorded lectures and materials, no account, no credit.',
  licence: 'Varies by course — check the course page before reusing material.',
};
const OPENLEARN = {
  provider: 'OpenLearn (Open University)',
  freeTruth: 'Free courses; an optional account tracks progress/badges, learning needs none.',
  licence: 'Mostly CC BY-NC-SA; proprietary exceptions are marked — check the course page.',
};
const KHAN = {
  provider: 'Khan Academy',
  freeTruth: 'Free lessons and practice; an account is optional (saves progress).',
  licence: 'Most content CC BY-NC-SA — check the page before reusing material.',
};
export const COURSES: Course[] = [
  {...MIT, id: 'mit-1806', title: '18.06 Linear Algebra', subject: 'Maths',
    level: 'Undergraduate', url: 'https://ocw.mit.edu/courses/18-06-linear-algebra-spring-2010/'},
  {...MIT, id: 'mit-60001', title: '6.0001 Introduction to Computer Science and Programming in Python',
    subject: 'Computer science', level: 'Introductory',
    url: 'https://ocw.mit.edu/courses/6-0001-introduction-to-computer-science-and-programming-in-python-fall-2016/'},
  {...MIT, id: 'mit-801', title: '8.01 Classical Mechanics', subject: 'Physics',
    level: 'Undergraduate', url: 'https://ocw.mit.edu/courses/8-01sc-classical-mechanics-fall-2016/'},
  {...MIT, id: 'mit-search', title: 'Search all MIT OCW courses', subject: 'All subjects',
    level: 'All levels', url: 'https://ocw.mit.edu/search/'},
  {...HARVARD, id: 'harv-cs50', title: 'CS50 Introduction to Computer Science',
    subject: 'Computer science', level: 'Introductory', url: 'https://cs50.harvard.edu/x/'},
  {...HARVARD, id: 'harv-free', title: 'Harvard free-course catalogue', subject: 'All subjects',
    level: 'All levels', url: 'https://pll.harvard.edu/catalog/free'},
  {...YALE, id: 'yale-phil176', title: 'PHIL 176 Death (Shelly Kagan)', subject: 'Philosophy',
    level: 'Undergraduate', url: 'https://oyc.yale.edu/philosophy/phil-176'},
  {...YALE, id: 'yale-econ251', title: 'ECON 251 Financial Theory', subject: 'Economics',
    level: 'Undergraduate', url: 'https://oyc.yale.edu/economics/econ-251'},
  {...YALE, id: 'yale-all', title: 'All Yale Open Courses', subject: 'All subjects',
    level: 'All levels', url: 'https://oyc.yale.edu/courses'},
  {...OPENLEARN, id: 'ol-catalogue', title: 'OpenLearn free-course catalogue',
    subject: 'All subjects', level: 'Introductory to advanced',
    url: 'https://www.open.edu/openlearn/free-courses/full-catalogue'},
  {...OPENLEARN, id: 'ol-maths', title: 'OpenLearn Maths & Statistics', subject: 'Maths',
    level: 'Introductory', url: 'https://www.open.edu/openlearn/science-maths-technology/mathematics-statistics'},
  {...KHAN, id: 'khan-algebra', title: 'Algebra', subject: 'Maths', level: 'School to early college',
    url: 'https://www.khanacademy.org/math/algebra'},
  {...KHAN, id: 'khan-biology', title: 'Biology', subject: 'Science', level: 'School to early college',
    url: 'https://www.khanacademy.org/science/biology'},
  {...KHAN, id: 'khan-history', title: 'World History', subject: 'History',
    level: 'School to early college', url: 'https://www.khanacademy.org/humanities/world-history'},
  {...KHAN, id: 'khan-econ', title: 'Economics', subject: 'Economics',
    level: 'School to early college', url: 'https://www.khanacademy.org/economics-finance-domain'},
];
export function searchCourses(query: string, subject = ''): Course[] {
  const q = query.trim().toLowerCase();
  return COURSES.filter((c) =>
    (!subject || c.subject === subject) &&
    (!q || `${c.provider} ${c.title} ${c.subject} ${c.level}`.toLowerCase().includes(q)));
}
export const COURSE_SUBJECTS = [...new Set(COURSES.map((c) => c.subject))].sort();
/** Default progress checklist for a saved course; user ticks honestly. */
export const COURSE_STEPS = ['Opened the course page', 'Read the syllabus / outline',
  'Finished the first unit', 'Halfway through', 'Finished the course'] as const;
export interface PlanEntry { courseId: string; done: boolean[] }
export function togglePlan(plan: PlanEntry[], courseId: string): PlanEntry[] {
  return plan.some((p) => p.courseId === courseId)
    ? plan.filter((p) => p.courseId !== courseId)
    : [...plan, {courseId, done: COURSE_STEPS.map(() => false)}];
}
export function setStep(plan: PlanEntry[], courseId: string, step: number, done: boolean): PlanEntry[] {
  return plan.map((p) => p.courseId !== courseId ? p
    : {...p, done: p.done.map((d, i) => i === step ? done : d)});
}
export function planProgress(plan: PlanEntry[]): {done: number; total: number} {
  return {done: plan.reduce((n, p) => n + p.done.filter(Boolean).length, 0),
    total: plan.length * COURSE_STEPS.length};
}

// ---------- Local text engine (extractive, offline) ----------
const STOP = new Set(('the a an and or of to in is are was were be been being for on with as by at ' +
  'from that this it its we they you he she i not but have has had will would can could should may ' +
  'might than then there these those which who whom what when where why how all any each other some ' +
  'such only also into over under between about after before during out up down so if do does did').split(' '));
export function sentences(text: string): string[] {
  return text.replace(/\s+/g, ' ').trim()
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"“(])/)
    .map((s) => s.trim()).filter((s) => s.length >= 25);
}
const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ')
  .split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));
export function keywords(text: string, n = 8): string[] {
  const freq = new Map<string, number>();
  for (const w of words(text)) freq.set(w, (freq.get(w) ?? 0) + 1);
  return [...freq.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, n).map(([w]) => w);
}
export interface Summary { text: string; picked: number; ofSentences: number; method: string }
/** Extractive summary: highest keyword-density sentences, original order. */
export function extractiveSummary(text: string, maxSentences = 5): Summary {
  const sents = sentences(text);
  const keys = new Set(keywords(text, 20));
  const scored = sents.map((s, i) => {
    const ws = words(s);
    const hits = ws.filter((w) => keys.has(w)).length;
    return {s, i, score: ws.length ? hits / Math.sqrt(ws.length) : 0};
  });
  const picked = scored.sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, maxSentences)).sort((a, b) => a.i - b.i);
  return {text: picked.map((p) => p.s).join(' '), picked: picked.length,
    ofSentences: sents.length,
    method: 'Extractive, offline: sentences copied from your text, never rewritten. ' +
      'It can miss nuance — check against the original.'};
}
/** Notes outline: heading lines kept, key sentences grouped under them. */
export function notesOutline(text: string): string {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const heads = lines.filter((l) => l.length <= 70 && !/[.!?]$/.test(l) &&
    (/^#{1,6}\s/.test(l) || /^[A-Z][A-Za-z0-9 ,:;()'’-]+$/.test(l)));
  const sum = extractiveSummary(text, 8);
  const out = ['Lecture notes (extractive outline — your words, picked on this device)', ''];
  if (heads.length) out.push('Headings found:', ...heads.slice(0, 20).map((h) => `- ${h.replace(/^#+\s*/, '')}`), '');
  const keys = keywords(text, 10);
  if (keys.length) out.push(`Key terms: ${keys.join(', ')}`, '');
  out.push('Key sentences:', ...sentences(sum.text).map((s) => `- ${s}`));
  return out.join('\n');
}
export interface Card { front: string; back: string }
/** Flashcards from definition-shaped sentences, else cloze on a key term. */
export function flashcards(text: string, max = 20): Card[] {
  const cards: Card[] = [];
  const seen = new Set<string>();
  for (const s of sentences(text)) {
    if (cards.length >= max) break;
    const def = s.match(/^([A-Z][A-Za-z0-9 ,()'’-]{2,60}?)\s+(?:is|are|means|refers to)\s+(.{15,})$/);
    if (def && !seen.has(def[1].toLowerCase())) {
      seen.add(def[1].toLowerCase());
      cards.push({front: `What is ${def[1].trim()}?`, back: s});
      continue;
    }
    const key = keywords(s, 3).find((k) => s.toLowerCase().includes(k) && !seen.has('cloze:' + k));
    if (key && s.length <= 220) {
      seen.add('cloze:' + key);
      cards.push({front: s.replace(new RegExp(key, 'i'), '_____'),
        back: `${key} — ${s}`});
    }
  }
  return cards;
}
export interface QuizItem { question: string; answer: string }
/** Extractive quiz: fill-the-blank from the text itself, answers included. */
export function quizQuestions(text: string, max = 10): QuizItem[] {
  return flashcards(text, max).map((c) => c.front.includes('_____')
    ? {question: `Fill the blank: ${c.front}`, answer: c.back}
    : {question: c.front, answer: c.back});
}
/** Anki-importable TSV: one card per line, tabs/newlines escaped out. */
export function ankiTsv(cards: Card[]): string {
  const clean = (s: string) => s.replace(/[\t\r\n]+/g, ' ').trim();
  return cards.map((c) => `${clean(c.front)}\t${clean(c.back)}`).join('\n') +
    (cards.length ? '\n' : '');
}

// ---------- Papers (Semantic Scholar public API) ----------
export interface Paper {
  id: string; title: string; year: number | null; authors: string[];
  abstract: string; citations: number; url: string; pdfUrl: string;
}
export const SEMANTIC_SCHOLAR_NOTE =
  'Semantic Scholar public API, no key: unauthenticated requests share one ' +
  'rate-limit pool with every other keyless user, so a 429 (too many ' +
  'requests) is normal under load — wait and tap Search again. Your query ' +
  'is sent to Semantic Scholar only when you tap Search.';
export function semanticScholarUrl(query: string, limit = 10): string {
  const u = new URL('https://api.semanticscholar.org/graph/v1/paper/search');
  u.searchParams.set('query', query.trim());
  u.searchParams.set('limit', String(Math.min(25, Math.max(1, limit))));
  u.searchParams.set('fields', 'title,year,authors,abstract,citationCount,url,openAccessPdf');
  return u.toString();
}
export function parsePapers(json: unknown): Paper[] {
  const data = (json as {data?: unknown[]})?.data;
  if (!Array.isArray(data)) return [];
  return data.flatMap((raw) => {
    const p = raw as Record<string, unknown>;
    if (typeof p.title !== 'string' || !p.title) return [];
    const authors = Array.isArray(p.authors)
      ? p.authors.map((a) => (a as {name?: string}).name ?? '').filter(Boolean) : [];
    const pdf = (p.openAccessPdf as {url?: string} | null)?.url ?? '';
    return [{id: String(p.paperId ?? p.title), title: p.title,
      year: typeof p.year === 'number' ? p.year : null, authors,
      abstract: typeof p.abstract === 'string' ? p.abstract : '',
      citations: typeof p.citationCount === 'number' ? p.citationCount : 0,
      url: typeof p.url === 'string' ? p.url : '',
      pdfUrl: /^https:\/\//.test(pdf) ? pdf : ''}];
  });
}
const CLAIM_CUES = /\b(we (find|show|demonstrate|propose|present|report)|results? (show|indicate|suggest)|conclude|evidence|significantly|improv\w+|reduc\w+|increas\w+|outperform\w*)\b/i;
export interface ClaimRow { paper: string; year: number | null; citations: number; claim: string }
/** Elicit/Consensus-style table — from abstracts only, labelled as such. */
export function claimTable(papers: Paper[]): ClaimRow[] {
  return papers.map((p) => {
    const sents = sentences(p.abstract);
    const claim = sents.find((s) => CLAIM_CUES.test(s)) ?? sents[0] ??
      'No abstract returned by Semantic Scholar — no claim can be read from it.';
    return {paper: p.title, year: p.year, citations: p.citations, claim};
  });
}
export const CLAIM_TABLE_LABEL =
  'Claim table from abstracts only — not a full-text verdict. Read the paper before relying on a row.';
export function toggleShelf(shelf: Paper[], paper: Paper): Paper[] {
  return shelf.some((p) => p.id === paper.id)
    ? shelf.filter((p) => p.id !== paper.id) : [...shelf, paper];
}
/** Only https direct-file links may be downloaded in-app. */
export function isDirectFileUrl(url: string): boolean {
  try {
    const u = new URL(url.trim());
    return u.protocol === 'https:' &&
      /\.(pdf|zip|txt|md|mp3|mp4|epub|docx?|pptx?|csv|json)$/i.test(u.pathname);
  } catch { return false; }
}
