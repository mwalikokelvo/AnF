import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildProcessFolder, crc32, lintProcessFolder, loadSavedProcesses,
  processPacket, processSlug, saveProcess, zipProcessFolder,
  type ProcessFields,
} from '../../shared/domain/process-folder.js';

// Synthetic process only — never the user's. Fresh install starts empty.
const FIELDS: ProcessFields = {
  name: 'Weekly review',
  outcome: 'A one-page review with wins, misses and next actions.',
  rules: 'Use only this week\'s notes\nNever invent a win',
  why: 'Memory fades; the review compounds what was learned.',
  judgment: 'When a note is ambiguous, quote it instead of paraphrasing',
  steps: 'Collect the week\'s notes\nDraft wins and misses\nList next actions',
  checks: 'Every win cites a note\nNext actions have owners',
  stop: 'Stop before sending the review to anyone',
  goodExample: 'Win: shipped X (note 2026-01-02). Next: Y, owner named.',
  badExample: 'Great week overall! (no citations, no owners — fails checks)',
};

test('fresh install: no saved processes, template has no personal data', () => {
  const empty = {getItem: () => null};
  assert.deepEqual(loadSavedProcesses(empty), []);
  const bundle = buildProcessFolder(FIELDS, '2026-01-05').map((f) => f.text).join('\n');
  assert.ok(!new RegExp([107,101,108,118,105,110,124,109,119,97,108,105,107,111].map(c=>String.fromCharCode(c)).join('')+'|saint meinrad','i').test(bundle));
});

test('build: full folder shape, sections, checklist from checks', () => {
  const files = buildProcessFolder(FIELDS, '2026-01-05');
  assert.deepEqual(files.map((f) => f.path), [
    'AGENTS.md', 'index.md', 'log.md', 'examples/good.md', 'examples/bad.md',
    'checks/checklist.md', 'raw/README.md', 'raw/MANIFEST.sha256',
  ]);
  const agents = files[0].text;
  for (const sec of ['Outcome', 'Rules', 'Why', 'Judgment', 'Steps', 'Checks', 'Stop']) {
    assert.match(agents, new RegExp(`^## ${sec}$`, 'm'), sec);
  }
  assert.match(files[5].text, /- \[ \] Every win cites a note/);
  assert.match(files[2].text, /## \[2026-01-05\] init/);
  const lint = lintProcessFolder(files);
  assert.deepEqual(lint.errors, []);
  assert.deepEqual(lint.warnings, []);
});

test('empty fields become TODO warnings, not silent blanks', () => {
  const files = buildProcessFolder({...FIELDS, outcome: '', rules: '', why: ''});
  const lint = lintProcessFolder(files);
  assert.deepEqual(lint.errors, []);
  assert.ok(lint.warnings.some((w) => w.includes('TODO')));
});

test('lint: missing section, broken link, secret withheld, bloat', () => {
  const files = buildProcessFolder(FIELDS);
  files[0] = {path: 'AGENTS.md', text: files[0].text.replace('## Judgment', '## Taste')
    + '\n[nope](nope.md)\napi_key = \'abcd1234efgh5678\'\n' + 'filler\n'.repeat(200)};
  const lint = lintProcessFolder(files);
  assert.ok(lint.errors.some((e) => e.includes('Judgment')));
  assert.ok(lint.errors.some((e) => e.includes('broken link')));
  const secret = lint.errors.find((e) => e.includes('secret'));
  assert.ok(secret && !secret.includes('abcd1234'));
  assert.ok(lint.warnings.some((w) => w.includes('budget')));
});

test('packet: level 0 index only, level 1 budgeted with receipt', () => {
  const files = buildProcessFolder(FIELDS);
  const p0 = processPacket(files, '', 12000, 0);
  assert.deepEqual(p0.included, ['index.md']);
  const p1 = processPacket(files, 'judgment ambiguous quote', 900, 1);
  assert.match(p1.receipt, /packet receipt: level=1/);
  assert.ok(p1.text.length - p1.receipt.length <= 900);
  assert.ok(p1.included[0] === 'AGENTS.md');
});

test('zip: store-only archive with crc, slug name, deterministic', () => {
  assert.equal(processSlug('Weekly Review!'), 'weekly-review');
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  const files = buildProcessFolder(FIELDS, '2026-01-05');
  const a = zipProcessFolder('weekly-review', files);
  const b = zipProcessFolder('weekly-review', files);
  assert.deepEqual(a, b);
  assert.equal(new DataView(a.buffer).getUint32(0, true), 0x04034b50);
  const text = new TextDecoder().decode(a);
  assert.ok(text.includes('weekly-review/AGENTS.md'));
  assert.ok(text.includes('weekly-review/examples/good.md'));
});

test('save/load roundtrip on device storage, capped and deduped by name', () => {
  const store = new Map<string, string>();
  const storage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
  };
  saveProcess(storage, FIELDS);
  saveProcess(storage, {...FIELDS, outcome: 'Updated outcome.'});
  const saved = loadSavedProcesses(storage);
  assert.equal(saved.length, 1);
  assert.equal(saved[0].outcome, 'Updated outcome.');
});
