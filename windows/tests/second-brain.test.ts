import test from 'node:test';
import assert from 'node:assert/strict';
import {
  answerFromWiki,
  compileSecondBrain,
  lintWiki,
  saveAnswerToInbox,
  wikiToMarkdownBundle,
  type InboxItem,
} from '../src/workspace/second-brain.js';

// Sample notes only — never the user's. Fresh-profile E2E for the #375 loop:
// inbox -> compiled wiki (backlinks/provenance) -> cited answer ->
// saved back -> recompile -> lint.
const NOW = '2026-12-13T18:35:00.000Z';
const sampleInbox: InboxItem[] = [
  {
    name: 'garden-notes.md',
    text: '# Garden Notes\n\nTomatoes need full sun and weekly deep watering. See [[Compost Basics]] for soil feeding.',
  },
  {
    name: 'compost.txt',
    text: 'Compost Basics\n\nCompost feeds Garden Notes beds with nitrogen. Turn the pile monthly and keep it damp.',
  },
  {
    name: 'lonely.md',
    text: '# Lonely Page\n\nNothing links here and it links nowhere. It mentions [[Missing Page]].',
  },
];

test('fresh install: empty inbox compiles to empty wiki, no personal data', () => {
  const result = compileSecondBrain([], { now: NOW });
  assert.equal(result.pages.length, 0);
  assert.match(result.indexMarkdown, /No pages yet/);
  assert.equal(result.lint.length, 0);
  const bundle = wikiToMarkdownBundle(result);
  assert.ok(!/kelvin|mwaliko|saint meinrad/i.test(bundle));
  const answer = answerFromWiki(result.pages, 'anything at all');
  assert.equal(answer.citations.length, 0);
});

test('compile: backlinks, provenance, frontmatter, index', () => {
  const { pages, indexMarkdown } = compileSecondBrain(sampleInbox, { now: NOW });
  assert.equal(pages.length, 3);
  const garden = pages.find((p) => p.title === 'Garden Notes')!;
  const compost = pages.find((p) => p.title === 'Compost Basics')!;
  assert.ok(garden.links.includes('Compost Basics'));
  assert.ok(compost.backlinks.includes('Garden Notes'), 'explicit link becomes backlink');
  assert.ok(garden.backlinks.includes('Compost Basics'), 'title mention becomes backlink');
  assert.match(garden.markdown, /status: distilled/);
  assert.match(garden.markdown, /## Backlinks/);
  assert.match(garden.markdown, /## Provenance\n\n- garden-notes\.md \(fnv1a:[0-9a-f]{8}, \d+ chars\)/);
  assert.match(indexMarkdown, /\[\[Garden Notes\]\]/);
  // Deterministic recompile.
  assert.equal(compileSecondBrain(sampleInbox, { now: NOW }).pages[0].markdown, pages[0].markdown);
});

test('lint catches orphan and broken link', () => {
  const { lint } = compileSecondBrain(sampleInbox, { now: NOW });
  assert.ok(lint.some((i) => i.kind === 'broken-link' && i.page === 'Lonely Page'));
  const orphan = compileSecondBrain(
    [...sampleInbox.slice(0, 2), { name: 'alone.md', text: '# Alone\n\nNo links at all here.' }],
    { now: NOW },
  );
  assert.ok(orphan.lint.some((i) => i.kind === 'orphan' && i.page === 'Alone'));
  assert.ok(!orphan.lint.some((i) => i.kind === 'orphan' && i.page === 'Garden Notes'));
});

test('sensitive pages stay draft until approved; lint flags hand-edited live', () => {
  const item: InboxItem = { name: 'decision.md', text: '# Big Decision\n\nWe chose the local route.', sensitivity: 'decision', status: 'live' };
  assert.equal(compileSecondBrain([item], { now: NOW }).pages[0].status, 'draft');
  assert.equal(compileSecondBrain([{ ...item, approved: true }], { now: NOW }).pages[0].status, 'live');
  const page = compileSecondBrain([item], { now: NOW }).pages[0];
  assert.ok(lintWiki([{ ...page, status: 'live' }]).some((i) => i.kind === 'unapproved-live'));
  // Draft sensitive pages do not answer questions yet.
  assert.equal(answerFromWiki([page], 'local route chosen').citations.length, 0);
});

test('answer cites provenance and respects the context budget', () => {
  const big: InboxItem[] = Array.from({ length: 20 }, (_, i) => ({
    name: `note-${i}.md`,
    text: `# Watering Note ${i}\n\n${'Tomatoes need weekly deep watering in full sun. '.repeat(40)}`,
  }));
  const { pages } = compileSecondBrain(big, { now: NOW });
  const answer = answerFromWiki(pages, 'how often do tomatoes need watering?', { budgetChars: 1000 });
  assert.ok(answer.citations.length > 0);
  assert.ok(answer.usedChars <= 1000, `used ${answer.usedChars} over budget`);
  assert.match(answer.text, /\[Watering Note \d+ — source: note-\d+\.md\]/);
  assert.equal(answerFromWiki(pages, 'quantum chromodynamics lattice').citations.length, 0);
});

test('E2E: saved answer recompiles into the wiki with links back', () => {
  const first = compileSecondBrain(sampleInbox, { now: NOW });
  const answer = answerFromWiki(first.pages, 'what do tomatoes need?');
  assert.ok(answer.citations.some((c) => c.title === 'Garden Notes'));
  const saved = saveAnswerToInbox('What do tomatoes need?', answer);
  assert.equal(saved.kind, 'answer');
  const second = compileSecondBrain([...sampleInbox, saved], { now: NOW });
  const answerPage = second.pages.find((p) => p.title.startsWith('Answer:'))!;
  assert.ok(answerPage, 'answer became a wiki page');
  assert.ok(answerPage.links.includes('Garden Notes'));
  const garden = second.pages.find((p) => p.title === 'Garden Notes')!;
  assert.ok(garden.backlinks.includes(answerPage.title), 'recompile adds backlink from saved answer');
  assert.ok(answerPage.provenance.some((p) => p.source === 'Garden Notes'));
  assert.match(wikiToMarkdownBundle(second), /<!-- file: wiki\/answer-what-do-tomatoes-need\.md -->/);
});

test('wiki preview contains exact synthetic draft text', () => {
  const inbox: InboxItem[] = [
    { name: 'packing-note.md', text: '# Packing note\n\nPrivate orchard draft 74\nTowels\nSunscreen' },
  ];
  const result = compileSecondBrain(inbox, { now: NOW });
  const bundle = wikiToMarkdownBundle(result);
  assert.match(bundle, /Private orchard draft 74/);
  assert.match(bundle, /Towels/);
  assert.match(bundle, /Sunscreen/);
  assert.ok(bundle.includes('<!-- file: index.md -->'));
});
