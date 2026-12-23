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
  assert.equal(result.droppedSecrets, 1);
});

test('unknown metrics are not fabricated; zero is preserved', () => {
  const md = buildBragDocument({ completedTasks: [], qualityMetrics: { unitTestsPassing: 0 } });
  assert.match(md, /0 unit tests passing/);
  assert.doesNotMatch(md, /100%|11\/11|Build: clean/);
});
