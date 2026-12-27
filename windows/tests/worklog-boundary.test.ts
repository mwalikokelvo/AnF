import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBragDocument, parseLocalWorkLog, workLogToMarkdown } from '../src/workspace/brag-document.js';

const shapes = [
  'glpat-' + 'a'.repeat(20),
  'xoxb-' + '1'.repeat(12) + '-' + 'B'.repeat(24),
  'https://example-user:example-pass@example.invalid/repo',
  'sk-ant-api03-' + 'A'.repeat(40),
  'ghp_' + 'B'.repeat(36),
];
const merged = (number: number, title: string) => ({ number, title, mergedAt: '2026-12-23T10:00:00Z' });

test('whole raw log lines are dropped; safe merge and squash remain deduped', () => {
  const paste = ['2026-12-23 abc1234 feat: safe (#4)', '2026-12-23 abc4567 Merge pull request #4 from local/topic',
    ...shapes.map(shape => '2026-12-23 def1234 chore: ' + shape)].join('\n');
  const result = parseLocalWorkLog(paste, 'Example');
  assert.equal(result.entries.length, 1);
  assert.equal(result.entries[0].pr, 4);
  assert.equal(result.droppedSecrets, shapes.length);
  const md = workLogToMarkdown(result.entries, 'Dec');
  for (const shape of shapes) assert.ok(!md.includes(shape));
});

test('JSON fields, nested keys and decoded credential text reject the entire row', () => {
  const rows = [merged(1, 'safe'),
    { ...merged(2, 'discard title'), body: shapes[0] },
    { ...merged(3, 'discard metadata'), labels: [{ [shapes[1]]: 'x' }] },
    { ...merged(4, 'discard date'), mergedAt: '2026-12-23T10:00:00Z' + shapes[2] },
    { ...merged(5, 'discard author'), author: { login: shapes[3] } },
    { ...merged(6, 'discard title ' + shapes[4]) },
  ];
  const text = JSON.stringify(rows).replace('glpat-', '\\u0067lpat-');
  const result = parseLocalWorkLog(text, 'Example');
  assert.equal(result.droppedSecrets, 5);
  assert.deepEqual(result.entries.map(e => e.pr), [1]);
  assert.ok(!workLogToMarkdown(result.entries, 'Dec').includes('discard'));
});

test('labels containing credentials refuse the whole export and never return the label', () => {
  for (const shape of shapes) {
    const result = parseLocalWorkLog('abc1234 safe', shape);
    assert.equal(result.repoRejected, true);
    assert.deepEqual(result.entries, []);
    assert.ok(!JSON.stringify(result).includes(shape));
  }
});

test('malformed JSON does not become plain log lines; unconfirmed PRs are not presented as delivered', () => {
  assert.equal(parseLocalWorkLog('[{"title":"safe"}').invalidExport, true);
  const result = parseLocalWorkLog(JSON.stringify([
    merged(1, 'merged'), { number: 2, title: 'closed', closedAt: '2026-12-23T10:00:00Z' },
    { ...merged(3, 'open'), state: 'OPEN' }, { number: 4, title: 'unknown' },
    { ...merged(5, 'invalid date'), mergedAt: '2026-99-99T10:00:00Z' },
  ]));
  assert.deepEqual(result.entries.map(e => e.pr), [1]);
  assert.equal(result.skippedUnmerged, 4);
});

test('multiline key-shaped paste does not leave unrecognized body fragments', () => {
  const result = parseLocalWorkLog(['-----BEGIN PRIVATE KEY-----', 'synthetic body fragment',
    '-----END PRIVATE KEY-----'].join('\n'));
  assert.deepEqual(result.entries, []);
  assert.equal(result.droppedSecrets, 3); // BEGIN, body and END lines each dropped
});

test('PGP private key block is dropped whole; legit entries around it are kept', () => {
  const result = parseLocalWorkLog(['2026-12-23 abc1234 feat: before thing',
    '-----BEGIN PGP PRIVATE KEY BLOCK-----', 'synthetic pgp body fragment',
    '-----END PGP PRIVATE KEY BLOCK-----', '2026-12-23 def1234 fix: after thing'].join('\n'));
  assert.deepEqual(result.entries.map(e => e.text), ['feat: before thing', 'fix: after thing']);
  assert.equal(result.droppedSecrets, 3);
  const md = workLogToMarkdown(result.entries, 'Dec');
  assert.ok(!md.includes('synthetic pgp body fragment') && !md.includes('PRIVATE KEY'));
  // Single-line and JSON-row paths recognise the PGP marker too.
  const json = parseLocalWorkLog(JSON.stringify([merged(1, 'safe'),
    merged(2, 'discard -----BEGIN PGP PRIVATE KEY BLOCK-----')]));
  assert.deepEqual(json.entries.map(e => e.pr), [1]);
  assert.equal(json.droppedSecrets, 1);
  assert.equal(parseLocalWorkLog('abc1234 safe', '-----BEGIN PGP PRIVATE KEY BLOCK-----').repoRejected, true);
});

test('nested BEGIN markers need matching END markers before parsing resumes', () => {
  const result = parseLocalWorkLog(['2026-12-23 abc1234 feat: before thing',
    '-----BEGIN PRIVATE KEY-----', '-----BEGIN PGP PRIVATE KEY BLOCK-----', 'synthetic inner fragment',
    '-----END PGP PRIVATE KEY BLOCK-----', 'synthetic outer fragment', '-----END PRIVATE KEY-----',
    '2026-12-23 def1234 fix: after thing'].join('\n'));
  assert.deepEqual(result.entries.map(e => e.text), ['feat: before thing', 'fix: after thing']);
  assert.equal(result.droppedSecrets, 6);
  const md = workLogToMarkdown(result.entries, 'Dec');
  assert.ok(!md.includes('synthetic inner fragment') && !md.includes('synthetic outer fragment')
    && !md.includes('PRIVATE KEY'));
});

test('lone END marker lines are dropped, not kept as entries', () => {
  const result = parseLocalWorkLog(['2026-12-23 abc1234 feat: before thing',
    '-----END PGP PRIVATE KEY BLOCK-----', '-----END PRIVATE KEY-----',
    '2026-12-23 def1234 fix: after thing'].join('\n'));
  assert.deepEqual(result.entries.map(e => e.text), ['feat: before thing', 'fix: after thing']);
  assert.equal(result.droppedSecrets, 2);
  assert.ok(!workLogToMarkdown(result.entries, 'Dec').includes('PRIVATE KEY'));
});

test('unknown metrics are not fabricated; zero is preserved', () => {
  const md = buildBragDocument({ completedTasks: [], qualityMetrics: { unitTestsPassing: 0 } });
  assert.match(md, /0 unit tests passing/);
  assert.doesNotMatch(md, /100%|11\/11|Build: clean/);
});

test('raw JSON rows reject credential-like duplicate keys even when the parsed value hides them', () => {
  const row = JSON.stringify(merged(2, 'discard overwritten entry')).slice(0, -1) +
    ',"body":"\\u0067lpat-' + 'a'.repeat(20) + '","body":"safe"}';
  const result = parseLocalWorkLog('[' + JSON.stringify(merged(1, 'safe, [quoted]')) + ',' + row + ']');
  assert.equal(result.droppedSecrets, 1);
  assert.deepEqual(result.entries.map(e => e.pr), [1]);
  const objectExport = '{"title":"not an array","body":"\\u0067lpat-' + 'b'.repeat(20) + '"}';
  const rejected = parseLocalWorkLog(objectExport);
  assert.equal(rejected.invalidExport, true);
  assert.deepEqual(rejected.entries, []);
});
