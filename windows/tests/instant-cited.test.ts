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

test('review fixes: short facts, ordinary plurals, heading budget, picked coverage', () => {
  const ask = (items: InboxItem[], q: string, budgetChars?: number) =>
    askCitedIndex(buildCitedIndex(compileSecondBrain(items, { now: NOW }).pages), q, { budgetChars });
  // Short factual sentence is an answer, not an empty brain.
  assert.equal(ask([{ name: 'w.md', text: '# Watering\n\nWater daily.' }], 'watering').status, 'answered');
  // grapes meets grape.
  assert.equal(ask([{ name: 'g.md', text: '# Vines\n\nGrapes need weekly watering.' }], 'grape watering').status, 'answered');
  assert.equal(ask([{ name: 'a.md', text: '# Orchard\n\nApples ripen in September.' }], 'apple ripen').status, 'answered');
  // A 500-character heading counts against the hard budget.
  const long = ask([{ name: 'h.md', text: `# Note\n\n## ${'Watering '.repeat(55).trim()}\n\nTomatoes need deep watering.` }], 'tomatoes watering', 200);
  assert.ok(long.usedChars <= 200 && long.text.length <= 260, `used ${long.usedChars}, text ${long.text.length}, ${long.status}`);
  // Per-page limit can drop returned coverage below the rule: refuse, never dress it up.
  const dropped = ask([{ name: 'p.md', text: '# Beds\n\nTomatoes need weekly watering. Compost adds slow nitrogen. Pruning improves airflow greatly.' }],
    'tomatoes watering compost nitrogen pruning airflow');
  assert.equal(dropped.status, 'refused');
});

test('dashboard adapter path: frontmatter status carried, attachments inherit, no leak', async () => {
  const { inboxItemsForNote } = await import('../src/workspace/second-brain.js');
  const items = [
    ...inboxItemsForNote('Approved Plan', '---\nstatus: live\nsensitivity: decision\napproved: true\n---\n# Approved Plan\n\nThe harbor lantern route was approved for spring.'),
    ...inboxItemsForNote('Quiet Draft', '---\nstatus: draft\nsensitivity: decision\n---\n# Quiet Draft\n\nThe zebra lantern route was chosen quietly.',
      [{ name: 'attachment.txt', text: 'The zebra lantern route details live in this attachment.' }]),
    ...inboxItemsForNote('Sensitive Unapproved', '---\nstatus: live\nsensitivity: identity\n---\n# Sensitive\n\nThe cobalt lantern route names private matters.'),
    ...inboxItemsForNote('Plain Note', '# Plain Note\n\nTomatoes need weekly deep watering.'),
  ];
  const idx = buildCitedIndex(compileSecondBrain(items, { now: NOW }).pages);
  const approved = askCitedIndex(idx, 'harbor lantern route approved');
  assert.equal(approved.status, 'answered');
  assert.equal(approved.citations[0].title, 'Approved Plan');
  assert.deepEqual(approved.citations[0].sources, ['Approved Plan.md']);
  assert.ok(!approved.text.includes('status:'), 'frontmatter never quoted back');
  // Draft note, its attachment, and sensitive-unapproved: zero results.
  assert.equal(askCitedIndex(idx, 'zebra quietly chosen').citations.length, 0);
  assert.equal(askCitedIndex(idx, 'zebra lantern attachment details').status, 'refused');
  assert.equal(askCitedIndex(idx, 'cobalt private matters').citations.length, 0);
  // Unmarked own note still works, as the second brain always has.
  assert.equal(askCitedIndex(idx, 'tomatoes watering').status, 'answered');
});

test('privacy regression: sensitive-unapproved never answers, whatever the status', async () => {
  const { inboxItemsForNote } = await import('../src/workspace/second-brain.js');
  const items = [
    // Sensitivity only, no status: compile defaults it to distilled.
    ...inboxItemsForNote('Quiet Decision', '---\nsensitivity: decision\n---\n# Quiet Decision\n\nThe zebra lantern route was chosen quietly.',
      [{ name: 'decision-attachment.txt', text: 'The zebra lantern attachment hides a violet compass.' }]),
    // Explicitly distilled + sensitive, unapproved.
    ...inboxItemsForNote('Private Ledger', '---\nstatus: distilled\nsensitivity: identity\n---\n# Private Ledger\n\nThe cobalt meridian ledger names private matters.',
      [{ name: 'ledger-attachment.txt', text: 'The cobalt meridian attachment hides an amber cipher.' }]),
    // Approved sensitive still answers; unmarked own note still answers.
    ...inboxItemsForNote('Approved Psalter', '---\nstatus: distilled\nsensitivity: theology\napproved: true\n---\n# Approved Psalter\n\nThe harbor psalter opens with morning gratitude.'),
    ...inboxItemsForNote('Plain Note', '# Plain Note\n\nTomatoes need weekly deep watering.'),
  ];
  const pages = compileSecondBrain(items, { now: NOW }).pages;
  // The leak's precondition, pinned: both sensitive notes compile distilled,
  // so a status-only filter would index them and their attachments.
  assert.deepEqual(pages.filter((p) => p.sensitivity !== 'general' && !p.approved).map((p) => p.status),
    ['distilled', 'distilled', 'distilled', 'distilled']);
  const idx = buildCitedIndex(pages);
  assert.equal(idx.pageCount, 2, 'only the approved and unmarked pages may answer');
  assert.ok(!idx.concepts.some((c) => /Quiet Decision|Private Ledger/.test(c.label)), 'sensitive titles never become concepts');
  for (const q of ['zebra lantern route chosen', 'zebra lantern violet compass', 'cobalt meridian ledger private', 'cobalt meridian amber cipher']) {
    const answer = askCitedIndex(idx, q);
    assert.equal(answer.status, 'refused', q);
    assert.equal(answer.citations.length, 0, q);
  }
  assert.equal(askCitedIndex(idx, 'harbor psalter morning gratitude').status, 'answered');
  assert.equal(askCitedIndex(idx, 'tomatoes watering').status, 'answered');
  // The gate is the index itself: even a page handed in directly as live,
  // bypassing compile's demotion, cannot answer while unapproved.
  const direct: WikiPage = {
    title: 'Direct Page', slug: 'direct-page', status: 'live', sensitivity: 'decision', approved: false,
    body: '# Direct Page\n\nThe onyx lantern route was settled silently.', markdown: '', links: [], backlinks: [],
    provenance: [{ source: 'direct.md', hash: '00000000', chars: 0 }],
  };
  assert.equal(buildCitedIndex([direct]).pageCount, 0);
  assert.equal(askCitedIndex(buildCitedIndex([direct]), 'onyx lantern route settled').status, 'refused');
  assert.equal(askCitedIndex(buildCitedIndex([{ ...direct, approved: true }]), 'onyx lantern route settled').status, 'answered');
});
