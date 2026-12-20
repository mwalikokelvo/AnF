import test from 'node:test';
import assert from 'node:assert/strict';
import {
  askCitedIndex,
  buildCitedIndex,
  compileSecondBrain,
  type InboxItem,
  type WikiPage,
} from '../src/workspace/second-brain.js';

// Instant cited answers (Dec 20, 2026): questions about the user's own
// notes are answered by a pre-computed sentence index — verbatim, cited,
// or refused — never by the slow local model. Sample notes only.
const NOW = '2026-12-20T20:00:00.000Z';
const inbox: InboxItem[] = [
  {
    name: 'garden-notes.md',
    text: '# Garden Notes\n\nTomatoes need full sun and weekly deep watering. See [[Compost Basics]] for soil feeding.\n\n## Summer Watering\n\nGive the beds a deep soak at dawn.',
  },
  {
    name: 'compost.txt',
    text: 'Compost Basics\n\nCompost feeds Garden Notes beds with nitrogen. Turn the pile monthly and keep it damp.',
  },
  {
    name: 'oracion.md',
    text: '# Oración\n\nLa oración de la mañana fortalece la paciencia y la gratitud.',
  },
];
const compiled = () => compileSecondBrain(inbox, { now: NOW });
const index = () => buildCitedIndex(compiled().pages);

test('answered verbatim with citation and provenance, strong coverage', () => {
  const answer = askCitedIndex(index(), 'how often do tomatoes need watering?');
  assert.equal(answer.status, 'answered');
  assert.equal(answer.confidence, 'strong');
  assert.equal(answer.citations[0].title, 'Garden Notes');
  assert.deepEqual(answer.citations[0].sources, ['garden-notes.md']);
  // Verbatim: the excerpt is a sentence of the original note, word for word.
  assert.ok(inbox[0].text.includes(answer.citations[0].excerpt), answer.citations[0].excerpt);
  assert.match(answer.text, /\[Garden Notes — source: garden-notes\.md\]/);
  assert.ok(answer.elapsedMs >= 0);
});

test('cite-or-refuse: scattered words and half matches never become answers', () => {
  const scattered = askCitedIndex(index(), 'tomatoes rocket fuel pricing');
  assert.equal(scattered.status, 'refused');
  assert.equal(scattered.citations.length, 0);
  assert.ok(scattered.missingTerms.includes('rocket'));
  assert.match(scattered.text, /never guessed/);
  assert.equal(askCitedIndex(index(), 'tomato spaceship').status, 'refused');
  assert.equal(askCitedIndex(index(), 'quantum chromodynamics lattice').status, 'refused');
  assert.equal(askCitedIndex(index(), 'what is it?').status, 'refused');
});

test('partial coverage answers honestly and names what is missing', () => {
  const answer = askCitedIndex(index(), 'tomatoes watering schedule');
  assert.equal(answer.status, 'answered');
  assert.equal(answer.confidence, 'partial');
  assert.deepEqual(answer.missingTerms, ['schedule']);
});

test('empty wiki refuses everything; drafts and rejected pages never answer', () => {
  assert.equal(askCitedIndex(buildCitedIndex([]), 'tomatoes watering').status, 'refused');
  const pages = compileSecondBrain([
    ...inbox,
    { name: 'decision.md', text: '# Big Decision\n\nThe zebra lantern route was chosen quietly.', sensitivity: 'decision', status: 'live' },
    { name: 'old.md', text: '# Old Plan\n\nThe zebra lantern route was abandoned loudly.', status: 'rejected' },
  ], { now: NOW }).pages;
  const answer = askCitedIndex(buildCitedIndex(pages), 'zebra lantern route');
  assert.equal(answer.status, 'refused', 'unapproved draft + rejected page must not leak into answers');
});

test('Spanish and diacritics: unaccented question meets accented note', () => {
  const answer = askCitedIndex(index(), 'que fortalece la oracion de la manana?');
  assert.equal(answer.status, 'answered');
  assert.equal(answer.citations[0].title, 'Oración');
  assert.match(answer.citations[0].excerpt, /paciencia/);
});

test('named concepts and heading context carry coverage', () => {
  const concept = askCitedIndex(index(), 'what does Compost Basics say about nitrogen?');
  assert.equal(concept.status, 'answered');
  assert.ok(concept.concepts.includes('Compost Basics'));
  assert.equal(concept.citations[0].title, 'Compost Basics');

  const heading = askCitedIndex(index(), 'summer watering deep soak');
  assert.equal(heading.status, 'answered');
  assert.match(heading.citations[0].excerpt, /^Summer Watering: Give the beds a deep soak at dawn\.$/);
});

test('no single sentence covers it: three cited sentences together can', () => {
  const pages = compileSecondBrain([
    { name: 'one.md', text: '# Bed One\n\nTomatoes love deep watering every week.' },
    { name: 'two.md', text: '# Bed Two\n\nCompost adds slow nitrogen to tired soil.' },
    { name: 'three.md', text: '# Bed Three\n\nPruning tomatoes keeps air moving through leaves.' },
  ], { now: NOW }).pages;
  const answer = askCitedIndex(buildCitedIndex(pages), 'tomatoes watering compost nitrogen pruning');
  assert.equal(answer.status, 'answered');
  assert.equal(answer.citations.length, 3);
  assert.equal(new Set(answer.citations.map((c) => c.title)).size, 3);
  assert.deepEqual(answer.missingTerms, []);
});

test('budget is a hard cap, never exceeded', () => {
  const pages = compileSecondBrain(
    Array.from({ length: 12 }, (_, i) => ({
      name: `n-${i}.md`,
      text: `# Watering Note ${i}\n\nTomatoes need weekly deep watering in full sun and compost nitrogen feeding ${'plus steady mulch '.repeat(6)}every season.`,
    })),
    { now: NOW },
  ).pages;
  const answer = askCitedIndex(buildCitedIndex(pages), 'tomatoes watering compost nitrogen mulch', { budgetChars: 300 });
  assert.ok(answer.usedChars <= 300, `used ${answer.usedChars}`);
});

test('2,000 pages: needle found, retrieval stays instant (no model in the path)', () => {
  const words = 'harbor meadow ledger copper willow marble signal orchard velvet cinder topaz juniper quartz sable tundra umber'.split(' ');
  const page = (i: number, body: string): WikiPage => ({
    title: `Field Note ${i}`, slug: `field-note-${i}`, status: 'distilled', sensitivity: 'general',
    approved: false, body, markdown: '', links: [], backlinks: [],
    provenance: [{ source: `field-${i}.md`, hash: '00000000', chars: body.length }],
  });
  const pages = Array.from({ length: 2000 }, (_, i) => page(i,
    `# Field Note ${i}\n\n${Array.from({ length: 5 }, (_, s) =>
      `The ${words[(i + s) % words.length]} ${words[(i * 3 + s * 7) % words.length]} entry ${i} records steady ${words[(i + s * 5) % words.length]} observations.`).join(' ')}`));
  pages[1234] = page(1234, '# Field Note 1234\n\nThe zythum kettle descaling ritual uses warm vinegar.');
  const big = buildCitedIndex(pages);
  assert.equal(big.pageCount, 2000);
  assert.ok(big.passages.length >= 9000, `${big.passages.length} passages`);

  const needle = askCitedIndex(big, 'zythum kettle descaling vinegar');
  assert.equal(needle.status, 'answered');
  assert.equal(needle.citations[0].title, 'Field Note 1234');
  assert.deepEqual(needle.citations[0].sources, ['field-1234.md']);

  const times: number[] = [];
  for (let i = 0; i < 100; i++) {
    const q = i % 2 ? 'zythum kettle descaling vinegar' : `${words[i % words.length]} observations entry`;
    const started = performance.now();
    askCitedIndex(big, q);
    times.push(performance.now() - started);
  }
  times.sort((a, b) => a - b);
  const p95 = times[Math.floor(times.length * 0.95)];
  // Generous ceiling for shared CI; locally this is single-digit ms. The
  // point of the gate: a notes question is never a minutes-long model call.
  console.log(`2,000 pages / ${big.passages.length} passages: retrieval p95 ${p95.toFixed(2)} ms, max ${times[times.length-1].toFixed(2)} ms`);
  assert.ok(p95 < 100, `p95 retrieval ${p95.toFixed(1)} ms over 2,000 pages`);
});
