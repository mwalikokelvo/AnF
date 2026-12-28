import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {
  COURSES, ankiTsv, claimTable, extractiveSummary, flashcards,
  isDirectFileUrl, notesOutline, parsePapers, planProgress, quizQuestions,
  searchCourses, semanticScholarUrl, setStep, togglePlan, toggleShelf,
} from '../../shared/domain/free-learning';

const LECTURE = [
  'Photosynthesis is the process by which green plants convert sunlight into chemical energy.',
  'Chlorophyll is the pigment that absorbs light most strongly in the blue and red parts of the spectrum.',
  'The light reactions split water molecules and release oxygen as a by-product of the reaction.',
  'The Calvin cycle is the set of reactions that fixes carbon dioxide into organic sugars.',
  'Temperature affects the rate of photosynthesis because enzymes work faster when warm.',
  'Stomata are small pores on the leaf surface that allow gas exchange with the air.',
].join(' ');

test('catalogue: five providers, https external links, licence/free truth each', () => {
  const providers = new Set(COURSES.map((c) => c.provider));
  assert.equal(providers.size, 5);
  for (const c of COURSES) {
    assert.match(c.url, /^https:\/\//, c.id);
    assert.ok(c.freeTruth.length > 20 && c.licence.length > 20, c.id);
  }
  assert.ok(COURSES.some((c) => c.licence.includes('CC BY-NC-SA 4.0')));
  assert.ok(searchCourses('linear').some((c) => c.id === 'mit-1806'));
  assert.ok(searchCourses('', 'Maths').every((c) => c.subject === 'Maths'));
  assert.equal(searchCourses('zzzznope').length, 0);
});

test('plan: save, tick checklist, progress counts, remove', () => {
  let plan = togglePlan([], 'mit-1806');
  assert.equal(planProgress(plan).total, 5);
  plan = setStep(plan, 'mit-1806', 0, true);
  plan = setStep(plan, 'mit-1806', 1, true);
  assert.equal(planProgress(plan).done, 2);
  plan = togglePlan(plan, 'mit-1806');
  assert.equal(plan.length, 0);
});

test('lecture: outline, flashcards, quiz, Anki TSV all from the text', () => {
  const outline = notesOutline(LECTURE);
  assert.match(outline, /Key terms:/);
  assert.match(outline, /photosynthesis/i);
  const cards = flashcards(LECTURE);
  assert.ok(cards.length >= 3);
  assert.ok(cards.some((c) => c.front === 'What is Photosynthesis?'));
  const tsv = ankiTsv(cards);
  for (const line of tsv.trim().split('\n')) assert.equal(line.split('\t').length, 2);
  assert.ok(!ankiTsv([{front: 'a\tb\nc', back: 'd\te'}]).includes('a\tb'));
  const quiz = quizQuestions(LECTURE);
  assert.ok(quiz.length >= 3 && quiz.every((q) => q.answer.length > 10));
});

test('summary: extractive, sentences copied verbatim, method labelled', () => {
  const s = extractiveSummary(LECTURE, 2);
  assert.equal(s.picked, 2);
  assert.ok(s.ofSentences >= 6);
  for (const sent of s.text.split(/(?<=\.)\s+/)) assert.ok(LECTURE.includes(sent.trim()));
  assert.match(s.method, /Extractive, offline/);
});

test('papers: URL shape, parsing, claim table from abstracts only', () => {
  const url = new URL(semanticScholarUrl('spaced repetition'));
  assert.equal(url.hostname, 'api.semanticscholar.org');
  assert.equal(url.pathname, '/graph/v1/paper/search');
  assert.match(url.searchParams.get('fields') ?? '', /abstract/);
  const papers = parsePapers({data: [
    {paperId: 'a', title: 'Memory study', year: 2024, citationCount: 12,
      authors: [{name: 'A. One'}], url: 'https://example.org/p',
      abstract: 'We studied recall over time. Results show spaced practice improves retention significantly.',
      openAccessPdf: {url: 'https://example.org/p.pdf'}},
    {paperId: 'b', title: 'No abstract paper', authors: [], abstract: null,
      openAccessPdf: {url: 'http://insecure.example/p.pdf'}},
    {abstract: 'titleless row is dropped'},
  ]});
  assert.equal(papers.length, 2);
  assert.equal(papers[0].citations, 12);
  assert.equal(papers[1].pdfUrl, ''); // non-https PDF never offered
  const rows = claimTable(papers);
  assert.match(rows[0].claim, /improves retention/);
  assert.match(rows[1].claim, /No abstract/);
  let shelf = toggleShelf([], papers[0]);
  assert.equal(shelf.length, 1);
  shelf = toggleShelf(shelf, papers[0]);
  assert.equal(shelf.length, 0);
  assert.deepEqual(parsePapers(null), []);
  assert.deepEqual(parsePapers({data: 'nope'}), []);
});

test('direct-file gate: https files only', () => {
  assert.ok(isDirectFileUrl('https://ocw.mit.edu/x/notes.pdf'));
  assert.ok(!isDirectFileUrl('https://ocw.mit.edu/courses/18-06/'));
  assert.ok(!isDirectFileUrl('http://example.org/notes.pdf'));
  assert.ok(!isDirectFileUrl('not a url'));
});

test('panel honesty labels and wiring are present, tracker-free', () => {
  const panel = readFileSync(new URL('../src/workspace/free-learning-panel.ts', import.meta.url), 'utf8');
  for (const label of ['external — the course lives there', 'Manual step, labelled',
    'Rate-limited (429)', 'CLAIM_TABLE_LABEL', 'Extractive',
    'nothing uploads except a papers query']) {
    assert.ok(panel.includes(label), label);
  }
  assert.ok(!/google-analytics|gtag|mixpanel|segment\.io/i.test(panel));
  const dash = readFileSync(new URL('../src/workspace/dashboard.ts', import.meta.url), 'utf8');
  assert.ok(dash.includes('createFreeLearningPanel'));
});
