import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  GENERIC_PHRASES, PERSONAL_PROMPTS, REWRITE_MODES, WRITING_DISCLAIMER,
  applyReplacements, buildPrompt, courseworkFlag, detectPhrases,
  diffWords, extractFacts, factCheck, readability, rhythm,
  splitSentences, writingReceipt,
} from '../../shared/domain/writing-desk';

const SLOP = 'In today\'s fast-paced world, it is important to note ' +
  'that we must delve into a wide range of tools in order to ' +
  'utilize them. Furthermore, this plays a crucial role. ' +
  'In conclusion, at the end of the day it matters.';

test('honesty banner: quality not evasion, coursework barred', () => {
  assert.match(WRITING_DISCLAIMER, /not AI-detector evasion/);
  assert.match(WRITING_DISCLAIMER, /Patristics/);
  assert.ok(courseworkFlag('my Patristics article review draft'));
  assert.equal(courseworkFlag('a note to a friend about lunch'), null);
});

test('detector: every ban names a replacement, hits counted', () => {
  assert.ok(GENERIC_PHRASES.length >= 60);
  for (const p of GENERIC_PHRASES) assert.ok(p.why.length > 3, p.phrase);
  const hits = detectPhrases(SLOP);
  const phrases = hits.map((h) => h.phrase);
  for (const want of ['delve into', 'in order to', 'utilize',
    'furthermore', 'in conclusion'])
    assert.ok(phrases.includes(want), want);
  assert.equal(detectPhrases('Plain words here. Nothing stock.').length, 0);
  // No substring false positives inside other words.
  assert.equal(detectPhrases('The robusta coffee is seamlessness.')
    .filter((h) => h.phrase === 'robust').length, 0);
});

test('cleanup swaps phrases, keeps facts, fixes capitalization', () => {
  const src = 'In conclusion, Mary Wanjiku paid $1,250 on March 3, 2026 ' +
    'in order to utilize the hall. Furthermore, it was crucial.';
  const {text, swaps} = applyReplacements(src);
  assert.ok(swaps >= 4);
  assert.ok(!/in conclusion|in order to|utilize|furthermore|crucial/i
    .test(text), text);
  assert.ok(text.startsWith('Mary Wanjiku'), text);
  assert.equal(factCheck(src, text).ok, true, text);
});

test('rhythm math + monotony verdict', () => {
  const mono = rhythm('One two three four five. Six seven eight nine ' +
    'ten. Red blue green gold grey. Cats dogs birds fish mice.');
  assert.deepEqual(mono.lengths, [5, 5, 5, 5]);
  assert.equal(mono.mean, 5); assert.equal(mono.variance, 0);
  assert.equal(mono.cv, 0); assert.match(mono.verdict, /Monotone/);
  const varied = rhythm('Short. A much longer sentence follows here ' +
    'with several more words inside it today. Mid length one here.');
  assert.ok(varied.cv > 0.45); assert.match(varied.verdict, /Good rhythm/);
  assert.equal(rhythm('').lengths.length, 0);
});

test('sentences survive abbreviations and decimals', () => {
  const s = splitSentences('Fr. Denis paid 3.5 dollars. Dr. Achieng ' +
    'agreed! Was it enough? Yes.');
  assert.equal(s.length, 4, JSON.stringify(s));
});

test('readability: plain beats dense', () => {
  const plain = readability('The cat sat. The dog ran. We ate rice. ' +
    'It was good.');
  const dense = readability('The institutional operationalization of ' +
    'interdisciplinary conceptualizations necessitates comprehensive ' +
    'reconceptualization of administrative infrastructural modalities.');
  assert.ok(plain.flesch > dense.flesch);
  assert.ok(plain.grade < dense.grade);
  assert.equal(readability('').words, 0);
});

test('fact check catches dropped number, date, name, quote, link', () => {
  const before = 'Mary Wanjiku paid $1,250 on March 3, 2026 and said ' +
    '"keep the hall open" — see https://example.org/hall for 40 seats.';
  const good = 'On March 3, 2026, Mary Wanjiku paid $1,250 for 40 ' +
    'seats, saying "keep the hall open" (https://example.org/hall).';
  assert.equal(factCheck(before, good).ok, true);
  const bad = 'She paid some money recently for seats.';
  const fc = factCheck(before, bad);
  assert.equal(fc.ok, false);
  assert.ok(fc.missing.some((m) => m.includes('$1,250')));
  assert.ok(fc.missing.some((m) => m.includes('March 3, 2026')));
  assert.ok(fc.missing.some((m) => m.includes('Mary Wanjiku')));
  assert.ok(fc.missing.some((m) => m.includes('keep the hall open')));
  const added = factCheck(before, good + ' It cost 99 more.');
  assert.ok(added.added.some((a) => a.includes('99')));
  assert.match(added.verdict, /CHECK/);
  const facts = extractFacts(before);
  assert.ok(facts.numbers.includes('40'));
});

test('seven modes, prompt carries facts + no-invention rule', () => {
  assert.equal(REWRITE_MODES.length, 7);
  assert.equal(new Set(REWRITE_MODES.map((m) => m.id)).size, 7);
  const p = buildPrompt('personal',
    'The hall opens March 3, 2026 for 40 people.',
    'I swept that hall every Saturday as a boy.');
  assert.match(p, /never invent experiences/i);
  assert.match(p, /March 3, 2026/);
  assert.match(p, /swept that hall/);
  const bare = buildPrompt('faithful', 'Simple text here.');
  assert.ok(!bare.includes('My true details'));
  assert.ok(PERSONAL_PROMPTS.length >= 4);
});

test('word diff marks add/del/same and reconstructs both sides', () => {
  const parts = diffWords('the quick brown fox', 'the slow brown fox runs');
  const before = parts.filter((p) => p.type !== 'add')
    .map((p) => p.text).join('');
  const after = parts.filter((p) => p.type !== 'del')
    .map((p) => p.text).join('');
  assert.equal(before, 'the quick brown fox');
  assert.equal(after, 'the slow brown fox runs');
  assert.ok(parts.some((p) => p.type === 'del' && p.text.includes('quick')));
});

test('receipt is honest and complete', () => {
  const r = writingReceipt(SLOP, applyReplacements(SLOP).text);
  assert.match(r, /not AI-detector evasion/);
  assert.match(r, /Fact check:/);
  assert.match(r, /Rhythm before:/);
});
