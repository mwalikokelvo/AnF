import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  applyPlan,
  applyProposedEdit,
  diffLines,
  exportVault,
  planImport,
  proposeEdit,
  renderTemplate,
  VAULT_TEMPLATES,
  type VaultFact,
  type VaultNote,
} from '../src/workspace/markdown-vault.js';

// Synthetic notes only — never the user's. The hasher is the real SHA-256 an
// adapter must inject, not a change hint.
const hasher = (text: string) => createHash('sha256').update(text).digest('hex');
const NOW = '2026-12-17T12:00:00.000Z';
const out = (input: Parameters<typeof exportVault>[0], scope?: Parameters<typeof exportVault>[1]['scope']) =>
  exportVault(input, { now: NOW, hasher, scope });

const garden: VaultNote = {
  id: 'a'.repeat(64), name: 'Garden Notes',
  draft: '# Garden\n\nTomatoes in full sun. See [[Compost Basics]] and [[Daily · 2026-12-17]]. #garden/soil\n\n- [ ] Water\n\n```\n[[Not A Link]] #notatag\n```\n',
  sources: [{ name: 'almanac.pdf', text: 'SOURCE-SENTINEL full text' }],
  historyText: 'HISTORY-SENTINEL chat turns',
};
const compost: VaultNote = {
  id: 'b'.repeat(64), name: 'Compost Basics',
  draft: '---\nmood: calm\nshelf:\n  - top\n---\nTurn the pile monthly. Back to [[Garden Notes]].\n',
};
const daily: VaultNote = {
  id: 'c'.repeat(64), name: 'Daily · 2026-12-17', draft: '## 08:00\n\nWatered the beds. #habit/read\n',
};
const fact: VaultFact = {
  id: 'fact-1', fact: 'Watering day is Saturday.', category: 'home',
  created_at: NOW, source: 'user said so', origin: 'user-said',
};

test('empty install: index only, zero counts, plaintext warning present', () => {
  const result = out({});
  assert.deepEqual(result.files.map((f) => f.path), ['AnF Vault.md']);
  assert.equal(result.counts.notes + result.counts.facts, 0);
  assert.match(result.warning, /anyone who has the files can read them/);
  assert.match(result.files[0].text, /sources: left out/);
  const templatesOnly = out({}, { templates: true });
  assert.ok(templatesOnly.files.every((f) => !f.text.includes('anf_id')));
});

test('round trip: byte-identical drafts, same ids, links resolve by basename or alias', () => {
  const { files } = out({ notes: [garden, compost, daily] });
  assert.ok(files.some((f) => f.path === 'Notes/Garden Notes.md'));
  assert.ok(files.some((f) => f.path === 'Daily/2026-12-17.md'));
  const targets = new Set(files.map((f) => f.path.split('/').pop()!.replace(/\.md$/, '')));
  for (const f of files) for (const m of f.text.matchAll(/ {2}- "([^"]+)"/g)) targets.add(m[1]);
  for (const link of ['Compost Basics', 'Garden Notes', 'Daily · 2026-12-17']) {
    assert.ok(targets.has(link), `${link} resolves`);
  }
  const plan = planImport(files, {}, { hasher });
  assert.equal(plan.counts.create, 3);
  assert.equal(plan.counts.skip, 1); // the index
  const writes = applyPlan(plan, Object.fromEntries(plan.entries.map((e) => [e.path, 'approve'])));
  for (const original of [garden, compost, daily]) {
    const back = writes.notes.find((n) => n.id === original.id)!;
    assert.equal(back.draft, original.draft, `${original.name} draft identical`);
    assert.equal(back.name, original.name);
  }
  // Code-fence contents never became tags or links in frontmatter.
  const gardenFile = files.find((f) => f.path.includes('Garden'))!;
  assert.match(gardenFile.text, /"garden\/soil"/);
  assert.ok(!gardenFile.text.split('---\n')[1].includes('notatag'));
});

test('collisions, illegal chars, unicode: distinct files, aliases keep the target', () => {
  const notes: VaultNote[] = [
    { id: '1'.repeat(64), name: 'Garden', draft: 'one' },
    { id: '2'.repeat(64), name: 'Garden', draft: 'two' },
    { id: '3'.repeat(64), name: 'A: B/C?', draft: 'three' },
    { id: '4'.repeat(64), name: '庭 café 🌱', draft: 'four' },
    { id: '5'.repeat(64), name: 'CON', draft: 'five' },
  ];
  const { files } = out({ notes });
  const paths = files.map((f) => f.path);
  assert.equal(new Set(paths.map((p) => p.toLocaleLowerCase())).size, paths.length);
  assert.ok(paths.includes('Notes/Garden (2).md'));
  assert.ok(paths.includes('Notes/庭 café 🌱.md'));
  assert.match(files.find((f) => f.path.includes('A- B-C-'))!.text, /aliases:\n {2}- "A: B\/C\?"/);
  const plan = planImport(files, {}, { hasher });
  assert.equal(plan.counts.create, 5);
});

test('unknown frontmatter verbatim; thematic break is not frontmatter', () => {
  const breakNote: VaultNote = { id: 'd'.repeat(64), name: 'Break', draft: '---\n\nHello there\n\n---\nMore.\n' };
  const { files } = out({ notes: [compost, breakNote] });
  assert.match(files.find((f) => f.path.includes('Compost'))!.text, /mood: calm\nshelf:\n {2}- top\n/);
  const plan = planImport(files, {}, { hasher });
  const writes = applyPlan(plan, Object.fromEntries(plan.entries.map((e) => [e.path, 'approve'])));
  assert.equal(writes.notes.find((n) => n.id === breakNote.id)!.draft, breakNote.draft);
  assert.equal(writes.notes.find((n) => n.id === compost.id)!.draft, compost.draft);
});

test('scope: default leaves out facts, history and source text; opt-ins add exactly their slice', () => {
  const base = out({ notes: [garden], facts: [fact] });
  const all = base.files.map((f) => f.text).join('\n');
  assert.ok(!all.includes('SOURCE-SENTINEL') && !all.includes('HISTORY-SENTINEL'));
  assert.ok(!all.includes('Watering day is Saturday'));
  const full = out({ notes: [garden], facts: [fact] }, { memory: true, sources: true, history: true, templates: true });
  assert.deepEqual(
    [full.counts.facts, full.counts.sources, full.counts.history, full.counts.templates],
    [1, 1, 1, Object.keys(VAULT_TEMPLATES).length]);
  // Opted-in slices are their own files; the note body is untouched, and
  // re-import skips them instead of turning them into notes.
  assert.ok(!full.files.find((f) => f.path === 'Notes/Garden Notes.md')!.text.includes('SENTINEL'));
  const plan = planImport(full.files, {}, { hasher });
  assert.ok(plan.entries.filter((e) => e.path.startsWith('Sources/') || e.path.startsWith('History/') || e.path.startsWith('Templates/'))
    .every((e) => e.action === 'skip'));
});

test('fact provenance survives the round trip; old fact without it gains none invented', () => {
  const bare: VaultFact = { id: 'fact-2', fact: 'Old fact.', category: 'general' };
  const { files } = out({ facts: [fact, bare] }, { memory: true });
  assert.ok(files.some((f) => f.path === 'Memory/home/fact-1.md'));
  assert.match(files.find((f) => f.path.includes('fact-2'))!.text, /anf_provenance: \[\]/);
  const plan = planImport(files, {}, { hasher });
  const writes = applyPlan(plan, Object.fromEntries(plan.entries.map((e) => [e.path, 'approve'])));
  const back = writes.facts.find((f) => f.id === 'fact-1')!;
  assert.equal(back.fact, fact.fact);
  assert.equal(back.source, 'user said so');
  assert.equal(back.origin, 'user-said');
  assert.equal(writes.facts.find((f) => f.id === 'fact-2')!.source, undefined);
});

test('plan matrix: fast-forward, conflict, newer current, foreign, skips with reasons', () => {
  const { files } = out({ notes: [garden] });
  const exported = files.find((f) => f.path === 'Notes/Garden Notes.md')!;
  const editedFile = { ...exported, text: exported.text.replace('full sun', 'morning sun') };

  assert.equal(planImport([exported], { notes: [garden] }, { hasher }).entries[0].action, 'unchanged');
  const ff = planImport([editedFile], { notes: [garden] }, { hasher }).entries[0];
  assert.equal(ff.action, 'update');
  assert.ok(ff.diff!.lines.some((l) => l.type === 'add' && l.text.includes('morning sun')));

  const movedOn = { ...garden, draft: garden.draft.replace('full sun', 'shade cloth') };
  assert.equal(planImport([exported], { notes: [movedOn] }, { hasher }).entries[0].action, 'unchanged');
  const conflict = planImport([editedFile], { notes: [movedOn] }, { hasher }).entries[0];
  assert.equal(conflict.action, 'conflict');
  assert.match(conflict.reason!, /both sides changed/);

  const foreign = planImport([
    { path: 'Notes/New Place.md', text: 'From another folder. [[Garden Notes]]\n' },
    { path: 'Notes/Garden Notes.md', text: 'Different text, same name.\n' },
    { path: '.obsidian/app.json', text: '{}' },
    { path: '../escape.md', text: 'no' },
    { path: 'Notes/photo.png', text: 'no' },
    { path: 'Notes/binary.md', text: 'a\u0000b' },
    { path: 'Notes/huge.md', text: 'x'.repeat(2_000_001) },
  ], { notes: [garden] }, { hasher });
  assert.deepEqual(foreign.entries.map((e) => e.action),
    ['create', 'conflict', 'skip', 'skip', 'skip', 'skip', 'skip']);
  assert.ok(foreign.entries.filter((e) => e.action === 'skip').every((e) => e.reason));
  assert.match(foreign.report, /Dry run — nothing written/);
});

test('approval: no decisions no writes; conflict needs an explicit choice; missing never deletes', () => {
  const { files } = out({ notes: [garden] });
  const exported = files.find((f) => f.path === 'Notes/Garden Notes.md')!;
  const edited = { ...exported, text: exported.text.replace('full sun', 'morning sun') };
  const movedOn = { ...garden, draft: garden.draft.replace('full sun', 'shade cloth') };
  const plan = planImport([edited], { notes: [movedOn, compost] }, { hasher });

  assert.deepEqual(applyPlan(plan), { notes: [], facts: [] });
  assert.deepEqual(applyPlan(plan, { [edited.path]: 'approve' }).notes, [], 'plain approve keeps mine');
  assert.deepEqual(applyPlan(plan, { [edited.path]: 'keep-mine' }).notes, []);
  assert.equal(applyPlan(plan, { [edited.path]: 'take-file' }).notes[0].id, garden.id);
  const both = applyPlan(plan, { [edited.path]: 'keep-both' }).notes[0];
  assert.notEqual(both.id, garden.id);
  assert.match(both.name, /imported copy/);
  assert.ok(both.provenance!.some((p) => p.source.startsWith('import:')));
  // compost was absent from the import: the plan contains no delete at all.
  assert.ok(plan.entries.every((e) => e.id !== compost.id));
});

test('diff: CRLF, trailing newline, and the over-cap summary says so', () => {
  const d = diffLines('a\r\nb\r\nc', 'a\nB\nc\n');
  assert.ok(d.lines.some((l) => l.type === 'remove' && l.text === 'b'));
  assert.ok(d.lines.some((l) => l.type === 'add' && l.text === 'B'));
  const big = diffLines(
    Array.from({ length: 500 }, (_, i) => `line ${i}`).join('\n'),
    Array.from({ length: 500 }, (_, i) => (i === 250 ? 'changed' : `line ${i}`)).join('\n'));
  assert.equal(big.kind, 'summary');
  assert.match(big.note!, /Too large for a line-by-line diff/);
  assert.deepEqual([big.added, big.removed], [1, 1]);
});

test('agent edits are proposals only; unapproved keeps the user text', () => {
  const proposal = proposeEdit('my words\n', 'rewritten words\n', 'tidy-up');
  assert.equal(proposal.requiresApproval, true);
  assert.equal(applyProposedEdit(proposal, false), 'my words\n');
  assert.equal(applyProposedEdit(proposal, true), 'rewritten words\n');
});

test('templates: variables substituted, nothing personal, no plugin syntax', () => {
  for (const text of Object.values(VAULT_TEMPLATES)) {
    const rendered = renderTemplate(text, { date: '2026-12-17', title: 'A title', time: '08:00' });
    assert.ok(!rendered.includes('{{'));
    assert.ok(!/dataview|templater|<%/i.test(text));
  }
});
