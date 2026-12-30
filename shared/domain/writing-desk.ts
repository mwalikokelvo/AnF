// Writing Desk — anti-slop editing help, original implementation.
//
// Adopted Dec 30, 2026 from seven "humanize your writing" prompt cards:
// plainer tone, everyday words, friend-level clarity, generic-phrase
// removal, personal touch without invented experience, sentence rhythm,
// and rewrites that keep meaning/facts/intent.
//
// Honesty contract (shown in the UI, test-pinned):
//  - This improves writing quality. It is NOT AI-detector evasion and
//    makes no claim about how any detector will score the result.
//  - Never for coursework where AI help is barred (incl. Patristics).
//  - Personal touch comes only from details the user supplies as true;
//    the desk never invents experiences, opinions held, or examples
//    presented as real.
//  - The local cleanup is mechanical (phrase swaps + filler trims),
//    labelled as such; a real rewrite needs the local model / BYOK
//    route or the user's own hand.

export const WRITING_DISCLAIMER =
  'Writing quality only — this desk helps your own words read plainly ' +
  'and naturally. It is not AI-detector evasion and promises nothing ' +
  'about detector scores. Never use it for coursework where AI help ' +
  'is barred (including Patristics).';

export const MAX_TEXT = 20000;

// ---- Generic phrases: correction -> check. Every ban names its
// replacement; the detector is the lint, applyReplacements the fix.
export interface GenericPhrase {
  phrase: string;
  replacement: string; // '' = delete
  kind: 'filler' | 'inflated' | 'transition' | 'hedge' | 'closer';
  why: string;
}

export const GENERIC_PHRASES: GenericPhrase[] = [
  {phrase: 'in today\'s fast-paced world', replacement: '', kind: 'filler', why: 'Empty scene-setting; start with the point.'},
  {phrase: 'in the realm of', replacement: 'in', kind: 'inflated', why: 'Say "in".'},
  {phrase: 'delve into', replacement: 'look at', kind: 'inflated', why: 'Plain verb wins.'},
  {phrase: 'delve deeper', replacement: 'look closer', kind: 'inflated', why: 'Plain verb wins.'},
  {phrase: 'it is important to note that', replacement: '', kind: 'filler', why: 'If it matters, just say it.'},
  {phrase: 'it\'s important to note that', replacement: '', kind: 'filler', why: 'If it matters, just say it.'},
  {phrase: 'it is worth noting that', replacement: '', kind: 'filler', why: 'Just say it.'},
  {phrase: 'when it comes to', replacement: 'for', kind: 'filler', why: 'Shorter and clearer.'},
  {phrase: 'at the end of the day', replacement: '', kind: 'filler', why: 'Cliche closer; cut or state the conclusion.'},
  {phrase: 'in conclusion', replacement: '', kind: 'closer', why: 'End; do not announce ending.'},
  {phrase: 'in summary', replacement: '', kind: 'closer', why: 'End; do not announce ending.'},
  {phrase: 'furthermore', replacement: 'also', kind: 'transition', why: 'Everyday transition.'},
  {phrase: 'moreover', replacement: 'also', kind: 'transition', why: 'Everyday transition.'},
  {phrase: 'nevertheless', replacement: 'still', kind: 'transition', why: 'Everyday transition.'},
  {phrase: 'nonetheless', replacement: 'still', kind: 'transition', why: 'Everyday transition.'},
  {phrase: 'utilize', replacement: 'use', kind: 'inflated', why: 'Use "use".'},
  {phrase: 'utilise', replacement: 'use', kind: 'inflated', why: 'Use "use".'},
  {phrase: 'leverage', replacement: 'use', kind: 'inflated', why: 'Use "use" unless it is real finance.'},
  {phrase: 'facilitate', replacement: 'help', kind: 'inflated', why: 'Plain verb wins.'},
  {phrase: 'a wide range of', replacement: 'many', kind: 'inflated', why: 'Count or say many.'},
  {phrase: 'a variety of', replacement: 'many', kind: 'inflated', why: 'Count or say many.'},
  {phrase: 'numerous', replacement: 'many', kind: 'inflated', why: 'Count or say many.'},
  {phrase: 'in order to', replacement: 'to', kind: 'filler', why: 'Two words saved, same meaning.'},
  {phrase: 'due to the fact that', replacement: 'because', kind: 'filler', why: 'Say because.'},
  {phrase: 'in spite of the fact that', replacement: 'although', kind: 'filler', why: 'Say although.'},
  {phrase: 'a testament to', replacement: 'proof of', kind: 'inflated', why: 'Plain words win.'},
  {phrase: 'plays a crucial role', replacement: 'matters', kind: 'inflated', why: 'Say how it matters.'},
  {phrase: 'plays a vital role', replacement: 'matters', kind: 'inflated', why: 'Say how it matters.'},
  {phrase: 'crucial', replacement: 'important', kind: 'inflated', why: 'Overused intensifier.'},
  {phrase: 'pivotal', replacement: 'important', kind: 'inflated', why: 'Overused intensifier.'},
  {phrase: 'game-changer', replacement: 'big change', kind: 'inflated', why: 'Name the change instead.'},
  {phrase: 'cutting-edge', replacement: 'new', kind: 'inflated', why: 'Name what is new.'},
  {phrase: 'state-of-the-art', replacement: 'newest', kind: 'inflated', why: 'Name what is new.'},
  {phrase: 'seamless', replacement: 'smooth', kind: 'inflated', why: 'Marketing word; be specific.'},
  {phrase: 'robust', replacement: 'strong', kind: 'inflated', why: 'Marketing word; be specific.'},
  {phrase: 'elevate', replacement: 'raise', kind: 'inflated', why: 'Plain verb wins.'},
  {phrase: 'unlock', replacement: 'open', kind: 'inflated', why: 'Unless a real lock, say open.'},
  {phrase: 'harness', replacement: 'use', kind: 'inflated', why: 'Plain verb wins.'},
  {phrase: 'foster', replacement: 'build', kind: 'inflated', why: 'Plain verb wins.'},
  {phrase: 'landscape', replacement: 'field', kind: 'inflated', why: 'Unless real land, name the field.'},
  {phrase: 'tapestry', replacement: 'mix', kind: 'inflated', why: 'Unless real cloth, say mix.'},
  {phrase: 'navigate the complexities', replacement: 'handle the hard parts', kind: 'inflated', why: 'Plain words win.'},
  {phrase: 'ever-evolving', replacement: 'changing', kind: 'inflated', why: 'Say what changed.'},
  {phrase: 'whether you\'re a beginner or', replacement: '', kind: 'filler', why: 'Audience flattery; address the reader directly.'},
  {phrase: 'look no further', replacement: '', kind: 'filler', why: 'Sales filler; cut.'},
  {phrase: 'needless to say', replacement: '', kind: 'filler', why: 'Then do not say it.'},
  {phrase: 'as we all know', replacement: '', kind: 'hedge', why: 'Either prove it or cut it.'},
  {phrase: 'it goes without saying', replacement: '', kind: 'hedge', why: 'Then do not say it.'},
  {phrase: 'in a nutshell', replacement: 'in short', kind: 'filler', why: 'Plain words win.'},
  {phrase: 'the bottom line is', replacement: '', kind: 'closer', why: 'State the conclusion plainly.'},
  {phrase: 'when all is said and done', replacement: '', kind: 'closer', why: 'Cliche closer; cut.'},
  {phrase: 'first and foremost', replacement: 'first', kind: 'filler', why: 'One word does it.'},
  {phrase: 'each and every', replacement: 'every', kind: 'filler', why: 'One word does it.'},
  {phrase: 'in the process of', replacement: '', kind: 'filler', why: 'Use the verb directly.'},
  {phrase: 'has the ability to', replacement: 'can', kind: 'filler', why: 'Say can.'},
  {phrase: 'is able to', replacement: 'can', kind: 'filler', why: 'Say can.'},
  {phrase: 'a large number of', replacement: 'many', kind: 'inflated', why: 'Count or say many.'},
  {phrase: 'the majority of', replacement: 'most', kind: 'inflated', why: 'Say most.'},
  {phrase: 'prior to', replacement: 'before', kind: 'inflated', why: 'Say before.'},
  {phrase: 'subsequent to', replacement: 'after', kind: 'inflated', why: 'Say after.'},
  {phrase: 'in the event that', replacement: 'if', kind: 'filler', why: 'Say if.'},
  {phrase: 'for the purpose of', replacement: 'to', kind: 'filler', why: 'Say to.'},
  {phrase: 'with regard to', replacement: 'about', kind: 'filler', why: 'Say about.'},
  {phrase: 'in terms of', replacement: 'for', kind: 'filler', why: 'Usually cuttable.'},
  {phrase: 'hope this email finds you well', replacement: '', kind: 'filler', why: 'Template greeting; greet the person.'},
  {phrase: 'please do not hesitate to', replacement: 'please', kind: 'filler', why: 'Just ask.'},
  {phrase: 'at this point in time', replacement: 'now', kind: 'filler', why: 'Say now.'},
];

export interface PhraseHit {
  phrase: string; replacement: string; kind: string; why: string;
  count: number; indexes: number[];
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function phraseRegex(phrase: string): RegExp {
  // Word-boundary-ish match that tolerates curly apostrophes in text.
  const body = escapeRegExp(phrase).replace(/'/g, "['’]");
  return new RegExp(`(?<![A-Za-z])${body}(?![A-Za-z])`, 'gi');
}

export function detectPhrases(text: string): PhraseHit[] {
  const hits: PhraseHit[] = [];
  for (const p of GENERIC_PHRASES) {
    const re = phraseRegex(p.phrase);
    const indexes: number[] = [];
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      indexes.push(m.index);
      if (m[0].length === 0) re.lastIndex++;
    }
    if (indexes.length)
      hits.push({phrase: p.phrase, replacement: p.replacement,
        kind: p.kind, why: p.why, count: indexes.length, indexes});
  }
  return hits.sort((a, b) => b.count - a.count || a.phrase.localeCompare(b.phrase));
}

function matchCase(original: string, replacement: string): string {
  if (!replacement) return '';
  if (original === original.toUpperCase() && /[A-Z]/.test(original))
    return replacement.toUpperCase();
  if (/^[A-Z]/.test(original))
    return replacement[0].toUpperCase() + replacement.slice(1);
  return replacement;
}

/** Mechanical cleanup: phrase swaps + spacing/punctuation tidy.
 *  Honestly labelled — this is not a human rewrite. */
export function applyReplacements(text: string): {text: string; swaps: number} {
  let out = text;
  let swaps = 0;
  // Longest phrases first so "delve deeper" beats "delve into" overlaps.
  const ordered = [...GENERIC_PHRASES]
    .sort((a, b) => b.phrase.length - a.phrase.length);
  for (const p of ordered) {
    out = out.replace(phraseRegex(p.phrase), (m) => {
      swaps++;
      return matchCase(m, p.replacement);
    });
  }
  out = out
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ ([,.;:!?])/g, '$1')
    .replace(/^[,;]\s*/gm, '')
    .replace(/([.!?]\s+)[,;]\s*/g, '$1')
    .replace(/\n{3,}/g, '\n\n');
  // Re-capitalize sentence starts left lowercase by a deletion.
  out = out.replace(/(^|[.!?]\s+|\n\s*)([a-z])/g,
    (_m, pre: string, ch: string) => pre + ch.toUpperCase());
  return {text: out.trim(), swaps};
}

// ---- Sentences, rhythm, readability ----

const ABBREV = /\b(Mr|Mrs|Ms|Dr|Fr|St|Sr|Jr|Prof|Rev|vs|etc|e\.g|i\.e|U\.S|U\.K|No|Fig|approx)\./g;

export function splitSentences(text: string): string[] {
  const guarded = text.replace(ABBREV, (m) => m.replace(/\./g, ''))
    .replace(/(\d)\.(\d)/g, '$1$2');
  return guarded.split(/(?<=[.!?…])\s+|\n{2,}/)
    .map((s) => s.replace(//g, '.').trim())
    .filter((s) => /[A-Za-z0-9]/.test(s));
}

export function wordsOf(text: string): string[] {
  return text.match(/[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'’-]*/g) ?? [];
}

export interface Rhythm {
  lengths: number[]; mean: number; variance: number; stdev: number;
  cv: number; min: number; max: number; verdict: string;
}

export function rhythm(text: string): Rhythm {
  const lengths = splitSentences(text).map((s) => wordsOf(s).length);
  if (!lengths.length)
    return {lengths, mean: 0, variance: 0, stdev: 0, cv: 0, min: 0,
      max: 0, verdict: 'No sentences yet — paste some text.'};
  const mean = lengths.reduce((a, b) => a + b, 0) / lengths.length;
  const variance = lengths.reduce((a, b) => a + (b - mean) ** 2, 0) /
    lengths.length;
  const stdev = Math.sqrt(variance);
  const cv = mean ? stdev / mean : 0;
  const verdict = lengths.length < 3
    ? 'Too few sentences to judge rhythm.'
    : cv < 0.25
      ? 'Monotone: sentences are near-identical length. Break one up, ' +
        'let one run long — varied length reads human.'
      : cv < 0.45
        ? 'Fair rhythm. One short sentence after a long one would lift it.'
        : 'Good rhythm: short and long sentences mix naturally.';
  return {lengths, mean: round2(mean), variance: round2(variance),
    stdev: round2(stdev), cv: round2(cv),
    min: Math.min(...lengths), max: Math.max(...lengths), verdict};
}

function syllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 0;
  if (w.length <= 3) return 1;
  const groups = w.replace(/e$/, '').match(/[aeiouy]+/g);
  return Math.max(1, groups ? groups.length : 1);
}

export interface Readability {
  words: number; sentences: number; flesch: number; grade: number;
  label: string;
}

export function readability(text: string): Readability {
  const words = wordsOf(text);
  const sentences = splitSentences(text).length;
  if (!words.length || !sentences)
    return {words: words.length, sentences, flesch: 0, grade: 0,
      label: 'Nothing to measure yet.'};
  const syl = words.reduce((a, w) => a + syllables(w), 0);
  const wps = words.length / sentences;
  const spw = syl / words.length;
  const flesch = round1(206.835 - 1.015 * wps - 84.6 * spw);
  const grade = round1(0.39 * wps + 11.8 * spw - 15.59);
  const label = flesch >= 80 ? 'Easy — plain everyday English.'
    : flesch >= 60 ? 'Fairly easy — most readers follow comfortably.'
    : flesch >= 40 ? 'Dense — shorter sentences would help.'
    : 'Very dense — simplify unless the audience is specialist.';
  return {words: words.length, sentences, flesch, grade, label};
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

// ---- Fact preservation ----

export interface Facts {
  numbers: string[]; dates: string[]; names: string[];
  quotes: string[]; links: string[];
}

const MONTHS = 'January|February|March|April|May|June|July|August|' +
  'September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|' +
  'Sep|Sept|Oct|Nov|Dec';

export function extractFacts(text: string): Facts {
  const dates = new Set<string>();
  const dateRes = [
    new RegExp(`\\b(?:${MONTHS})\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}\\b`, 'g'),
    new RegExp(`\\b\\d{1,2}\\s+(?:${MONTHS})\\.?\\s+\\d{4}\\b`, 'g'),
    /\b\d{4}-\d{2}-\d{2}\b/g,
    /\b(?:19|20)\d{2}\b/g,
  ];
  for (const re of dateRes)
    for (const m of text.matchAll(re)) dates.add(m[0]);
  const numbers = new Set<string>();
  for (const m of text.matchAll(
    /[$€£]?\d[\d,]*(?:\.\d+)?(?:\s?%|\s?(?:million|billion|thousand|k|m))?/gi))
    if (![...dates].some((d) => d.includes(m[0].trim())))
      numbers.add(m[0].trim());
  const names = new Set<string>();
  // Capitalized sequences that are not merely sentence-initial single words.
  for (const m of text.matchAll(
    /(?<![A-Za-z])[A-Z][a-z]+(?:\s+(?:[A-Z][a-z]+|of|the|de|van|von))+/g))
    names.add(m[0].replace(/\s+(of|the|de|van|von)$/, ''));
  for (const m of text.matchAll(/(?<=[a-z,;:]\s)[A-Z][a-z]{2,}\b/g))
    names.add(m[0]);
  const quotes = new Set<string>();
  for (const m of text.matchAll(/[“"]([^”"]{3,})[”"]/g)) quotes.add(m[1]);
  const links = new Set<string>();
  for (const m of text.matchAll(/https?:\/\/[^\s)]+|[\w.+-]+@[\w-]+\.[\w.]+/g))
    links.add(m[0]);
  const sorted = (s: Set<string>) => [...s].sort();
  // Drop month words and single names already inside a fuller name,
  // so "Mary Wanjiku" at a new sentence start is not a lost "Mary".
  const monthWords = new Set(MONTHS.split('|'));
  const cleanNames = [...names].filter((n) => !monthWords.has(n) &&
    (n.includes(' ') ||
     ![...names].some((o) => o !== n && o.split(' ').includes(n))));
  return {numbers: sorted(numbers), dates: sorted(dates),
    names: cleanNames.sort(), quotes: sorted(quotes),
    links: sorted(links)};
}

export interface FactCheck {
  ok: boolean; missing: string[]; added: string[]; verdict: string;
}

export function factCheck(before: string, after: string): FactCheck {
  const a = extractFacts(before);
  const b = extractFacts(after);
  const missing: string[] = [];
  const added: string[] = [];
  const kinds: [keyof Facts, string][] = [
    ['numbers', 'number'], ['dates', 'date'], ['names', 'name'],
    ['quotes', 'quote'], ['links', 'link'],
  ];
  for (const [k, label] of kinds) {
    for (const v of a[k]) if (!b[k].includes(v)) missing.push(`${label}: ${v}`);
    for (const v of b[k]) if (!a[k].includes(v)) added.push(`${label}: ${v}`);
  }
  const ok = missing.length === 0;
  return {ok, missing, added,
    verdict: ok
      ? (added.length
        ? 'CHECK — nothing lost, but new facts appeared; confirm each is true.'
        : 'PASS — every number, date, name, quote and link survived.')
      : 'CHECK — facts were lost in the rewrite; restore them before use.'};
}

// ---- Seven rewrite modes (original prompt pack) ----

export interface RewriteMode {
  id: string; title: string; aim: string; instruction: string;
}

export const REWRITE_MODES: RewriteMode[] = [
  {id: 'plain-tone', title: '1 · Plain tone',
   aim: 'Strip the polished, robotic surface.',
   instruction: 'Rewrite the text below the way a person actually ' +
     'writes. Cut stiff, generic wording and over-polished sentences. ' +
     'Keep it clear and conversational.'},
  {id: 'everyday', title: '2 · Everyday words',
   aim: 'Sound like a human, not a brochure.',
   instruction: 'Rewrite the text below in everyday language with ' +
     'natural expressions, varied sentence lengths and a friendly ' +
     'tone. Nothing that reads machine-made.'},
  {id: 'friend', title: '3 · Explain to a friend',
   aim: 'Simple words, relaxed flow.',
   instruction: 'Rewrite the text below as if explaining it to a ' +
     'friend. Simple words, natural transitions, relaxed style. No ' +
     'formal or complicated language unless the subject needs it.'},
  {id: 'generic', title: '4 · Cut generic phrases',
   aim: 'Remove stock transitions and predictable framing.',
   instruction: 'Rewrite the text below, replacing stock phrases, ' +
     'repetitive transitions, throat-clearing introductions and ' +
     'predictable conclusions with direct wording.'},
  {id: 'personal', title: '5 · Personal touch (true details only)',
   aim: 'Relatable without inventing a life.',
   instruction: 'Rewrite the text below so it feels authentic and ' +
     'relatable. Use ONLY the true details I supply under "My true ' +
     'details" — never invent experiences, memories, opinions I have ' +
     'not stated, or examples presented as real. If no details are ' +
     'supplied, keep it warm but general.'},
  {id: 'rhythm', title: '6 · Sentence rhythm',
   aim: 'Mix short and long; remove awkward wording.',
   instruction: 'Rewrite the text below with natural rhythm: mix ' +
     'short and long sentences, remove awkward wording, and let each ' +
     'sentence flow into the next.'},
  {id: 'faithful', title: '7 · Faithful rewrite',
   aim: 'New wording, same message, facts and intent.',
   instruction: 'Rewrite the text below so it reads like a thoughtful ' +
     'person wrote it. Keep the original message, every fact, and the ' +
     'intent unchanged. Make it engaging and easy to read.'},
];

export const PERSONAL_PROMPTS = [
  'One true detail only you could say (a place, a moment, a person)?',
  'What do you actually think about this — in one honest sentence?',
  'A real example from your own work or life that proves the point?',
  'Who are you writing to, and what should they feel or do after?',
];

export function buildPrompt(modeId: string, text: string,
  trueDetails = ''): string {
  const mode = REWRITE_MODES.find((m) => m.id === modeId) ??
    REWRITE_MODES[REWRITE_MODES.length - 1];
  const facts = extractFacts(text);
  const factList = [...facts.numbers, ...facts.dates, ...facts.names,
    ...facts.quotes.map((q) => `"${q}"`), ...facts.links];
  return [
    mode.instruction,
    '',
    'Hard rules:',
    '- Keep every fact exactly: ' +
      (factList.length ? factList.join('; ') : '(none detected — still change no facts)'),
    '- Never invent experiences, memories, statistics, quotes or ' +
      'examples presented as real.',
    '- Keep the meaning and intent; change wording and flow only.',
    '- Return only the rewritten text.',
    ...(trueDetails.trim()
      ? ['', 'My true details (use only these for personal touch):',
         trueDetails.trim()]
      : []),
    '',
    'Text:',
    text.trim(),
  ].join('\n');
}

// ---- Coursework guard ----

export function courseworkFlag(text: string): string | null {
  if (/\b(patristics|church fathers|benedict xvi|article review|homily for class|coursework|my essay|my assignment|homework)\b/i
      .test(text))
    return 'This looks like coursework. If AI help is barred for it ' +
      '(Patristics is), do not rewrite it here — write it yourself; ' +
      'the desk can still check rhythm/readability of your own draft ' +
      'only where your syllabus allows.';
  return null;
}

// ---- Word diff (LCS, capped) ----

export interface DiffPart {type: 'same' | 'add' | 'del'; text: string}

export function diffWords(before: string, after: string): DiffPart[] {
  const a = before.split(/(\s+)/).filter((t) => t.length);
  const b = after.split(/(\s+)/).filter((t) => t.length);
  if (a.length > 4000 || b.length > 4000)
    return [{type: 'del', text: before}, {type: 'add', text: after}];
  const dp: number[][] = Array.from({length: a.length + 1},
    () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1
        : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const parts: DiffPart[] = [];
  const push = (type: DiffPart['type'], text: string) => {
    const last = parts[parts.length - 1];
    if (last && last.type === type) last.text += text;
    else parts.push({type, text});
  };
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { push('same', a[i]); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { push('del', a[i]); i++; }
    else { push('add', b[j]); j++; }
  }
  while (i < a.length) push('del', a[i++]);
  while (j < b.length) push('add', b[j++]);
  return parts;
}

export function writingReceipt(before: string, after: string): string {
  const hits = detectPhrases(before);
  const r0 = rhythm(before), r1 = rhythm(after);
  const read = readability(after);
  const fc = factCheck(before, after);
  return [
    'Writing Desk receipt',
    WRITING_DISCLAIMER,
    `Generic phrases in original: ${hits.reduce((a, h) => a + h.count, 0)}` +
      (hits.length ? ` (${hits.map((h) => `"${h.phrase}"→"${h.replacement || '∅'}"×${h.count}`).join(', ')})` : ''),
    `Rhythm before: mean ${r0.mean} words, CV ${r0.cv}. After: mean ${r1.mean}, CV ${r1.cv}. ${r1.verdict}`,
    `Readability after: Flesch ${read.flesch}, grade ${read.grade}. ${read.label}`,
    `Fact check: ${fc.verdict}`,
    ...(fc.missing.length ? [`Missing: ${fc.missing.join('; ')}`] : []),
    ...(fc.added.length ? [`Added: ${fc.added.join('; ')}`] : []),
  ].join('\n');
}
