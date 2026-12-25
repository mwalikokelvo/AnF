import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  checkModelClaim, renderClaimCheckCard, parseSuppliedModelSnapshot, type ModelSnapshot,
} from '../../shared/domain/model-claim-check.js';

// Snapshot shaped like the primary-source API answer checked 2026-12-25:
// public, ungated, Apache-2.0, quant ladder far above an 8.3 GB laptop.
const big27b: ModelSnapshot = {
  repoId: 'example/Qwen3.8-27B-TURBO-Fable-Cold-Fusion-Heretic-Uncensored-GGUF',
  found: true, gated: false, isPrivate: false, license: 'apache-2.0',
  downloads: 3192007, lastModified: '2026-12-08',
  files: [
    { name: 'mmproj-BF16.gguf', sizeGb: 0.93 },
    { name: 'model-IQ2_M.gguf', sizeGb: 11.67 },
    { name: 'model-Q4_K_M.gguf', sizeGb: 16.6 },
    { name: 'model-Q8_0.gguf', sizeGb: 30.24 },
    { name: 'README.md', sizeGb: 0.01 },
  ],
};

test('banned claim debunked, but no quant fits 8.3 GB laptop budget', () => {
  const v = checkModelClaim({ snapshot: big27b, ramBudgetGb: 6,
    claim: 'free 27B banned',
    authorBenchmarkClaim: 'exceeds base on all 7 benchmarks' });
  assert.equal(v.availability, 'available');
  assert.equal(v.uncensoredLabel, true);
  assert.equal(v.smallestFitting, null);
  assert.match(v.verdict, /no quant fits/);
  assert.equal(v.ladder.length, 3); // mmproj + README excluded
  assert.match(v.warnings.join(' '), /Refusal-removed/);
  assert.match(v.warnings.join(' '), /unverified/);
  assert.match(v.warnings.join(' '), /does not fit/);
});

test('same model fits a 24 GB budget at the smallest quant', () => {
  const v = checkModelClaim({ snapshot: big27b, ramBudgetGb: 24,
    claim: 'free 27B banned' });
  assert.equal(v.smallestFitting?.name, 'model-IQ2_M.gguf');
  assert.match(v.verdict, /^AVAILABLE in the snapshot: smallest fitting quant/);
});

test('gated, private, and not-found are distinct verdicts', () => {
  const gated = checkModelClaim({ ramBudgetGb: 24, claim: 'x',
    snapshot: { ...big27b, gated: 'manual' } });
  assert.equal(gated.availability, 'gated');
  assert.match(gated.warnings.join(' '), /SHA-256/);
  const priv = checkModelClaim({ ramBudgetGb: 24, claim: 'x',
    snapshot: { ...big27b, isPrivate: true } });
  assert.equal(priv.availability, 'private');
  const gone = checkModelClaim({ ramBudgetGb: 24, claim: 'x',
    snapshot: { ...big27b, found: false, files: [] } });
  assert.equal(gone.availability, 'not-found');
  assert.match(gone.verdict, /do not chase mirrors/);
});

test('unnamed licence warns; plain base model has no uncensored warning', () => {
  const v = checkModelClaim({ ramBudgetGb: 24, claim: 'x',
    snapshot: { ...big27b, repoId: 'Qwen/Qwen3.8-27B', license: null } });
  assert.equal(v.uncensoredLabel, false);
  assert.match(v.warnings.join(' '), /No licence named/);
  assert.doesNotMatch(v.warnings.join(' '), /Refusal-removed/);
});

test('card escapes claim and repo text', () => {
  const input = { snapshot: { ...big27b, repoId: 'a/<script>' },
    ramBudgetGb: 6, claim: '<b>banned</b>' };
  const html = renderClaimCheckCard(input, checkModelClaim(input));
  assert.equal(html.includes('<scr'+'ipt>'), false);
  assert.equal(html.includes('<b>banned'), false);
  assert.match(html, /&lt;b&gt;banned/);
});

const publicExample: ModelSnapshot = {
  repoId: 'example/model', found: true, gated: false, isPrivate: false,
  license: null, downloads: null, lastModified: null, files: [],
};
const file = (name: string, sizeGb: number | null = 4) => ({ name, sizeGb });
const check = (files: ModelSnapshot['files'], ramBudgetGb: number | null = 10,
    overrides: Partial<ModelSnapshot> = {}) =>
  checkModelClaim({ snapshot: { ...publicExample, files, ...overrides }, ramBudgetGb, claim: 'Supplied metadata' });
const first = file('Example-Q4-00001-of-00002.gguf');
const second = file('Example-Q4-00002-of-00002.gguf');

test('whole shard set, not its individual files, is assessed against the budget', () => {
  const small = check([second, first], 6);
  assert.deepEqual(small.ladder, [{ name: 'Example-Q4 (2/2 shards)', sizeGb: 8, fits: false }]);
  assert.equal(small.smallestFitting, null);
  assert.match(small.verdict, /no quant fits/);
  const enough = check([second, first], 9.5);
  assert.equal(enough.smallestFitting?.sizeGb, 8);
  assert.equal(enough.ladder.length, 1);
});

test('shards in different directories or quant sets cannot complete one another', () => {
  const v = check([
    file('a/Example-Q4-00001-of-00002.gguf'),
    file('b/Example-Q4-00002-of-00002.gguf'),
    file('a/Example-Q8-00002-of-00002.gguf'),
    file('single.gguf', 1),
  ]);
  assert.deepEqual(v.ladder, [{ name: 'single.gguf', sizeGb: 1, fits: true }]);
  assert.equal(v.warnings.filter(w => w.includes('Incomplete')).length, 3);
});

test('missing, duplicate, conflicting, malformed and invalid-sized shards are not assessed', () => {
  const cases = [
    [first], [first, first, second],
    [first, second, file('Example-Q4-00003-of-00003.gguf')],
    [first, file('Example-Q4-00000-of-00002.gguf'), second],
    [first, file('Example-Q4-00003-of-00002.gguf'), second],
    [file('Example-Q4-1-of-2.gguf')],
    [file('Example-Q4-00001-of-00000.gguf')],
    [first, file(second.name, 0)],
    [first, file(second.name, -1)],
    [first, file(second.name, NaN)],
    [first, file(second.name, Infinity)],
    [first, file(second.name, null)],
    [file(first.name, Number.MAX_VALUE), file(second.name, Number.MAX_VALUE)],
    [file('single.gguf'), file('single.gguf')],
  ];
  for (const files of cases) {
    const v = check(files);
    assert.deepEqual(v.ladder, [], JSON.stringify(files));
    assert.equal(v.smallestFitting, null);
    assert.match(v.verdict, /fit is unknown/);
  }
});

test('unknown availability, invalid RAM or unknown file size cannot claim fit', () => {
  for (const budget of [null, NaN, Infinity, -1, 0]) {
    const v = check([first, second], budget);
    assert.equal(v.smallestFitting, null);
    assert.match(v.verdict, /fit is unknown/);
    assert.match(v.warnings.join(' '), /RAM budget unknown/);
  }
  for (const overrides of [{ found: null }, { gated: null }, { isPrivate: null }]) {
    const v = check([first, second], 24, overrides);
    assert.equal(v.availability, 'unknown');
    assert.equal(v.smallestFitting, null);
  }
  const invalid: ModelSnapshot['files'] = [file('zero.gguf', 0), file('unknown.gguf', null)];
  assert.equal(check(invalid).ladder.length, 0);
  const input = { snapshot: { ...publicExample, files: [first, second] }, ramBudgetGb: null, claim: 'Supplied' };
  const html = renderClaimCheckCard(input, checkModelClaim(input));
  assert.match(html, /budget unknown/);
  assert.match(html, /not assessed/);
  assert.doesNotMatch(html, /fits by estimate/);
});

test('manual snapshot accepts only public fields, preserves unknown and refuses credential fields', () => {
  const parsed = parseSuppliedModelSnapshot(JSON.stringify({ repoId: 'example/model', files: [
    file(first.name, 4), { name: second.name },
  ] }));
  assert.equal(parsed.found, null);
  assert.equal(parsed.files[1].sizeGb, null);
  assert.equal(parsed.gated, null);
  assert.throws(() => parseSuppliedModelSnapshot(JSON.stringify({ ...publicExample, token: 'not-a-real-token' })), /public snapshot/);
  assert.throws(() => parseSuppliedModelSnapshot(JSON.stringify({ ...publicExample, files: [{ ...first, authorization: 'not-a-real-value' }] })), /public snapshot/);
  assert.throws(() => parseSuppliedModelSnapshot(JSON.stringify({ ...publicExample, files: [{ name: first.name, sizeGb: '4' }] })), /public snapshot/);
  assert.throws(() => parseSuppliedModelSnapshot('not JSON'), /public snapshot/);
  assert.throws(() => parseSuppliedModelSnapshot('x'.repeat(128001)), /public snapshot/);
});

test('native Settings AI section actually mounts the offline model checker', () => {
  const main = readFileSync(new URL('../src/workspace/main.ts', import.meta.url), 'utf8');
  const models = readFileSync(new URL('../src/workspace/offline-models.ts', import.meta.url), 'utf8');
  const panel = readFileSync(new URL('../src/workspace/model-claim-panel.ts', import.meta.url), 'utf8');
  assert.match(main, /const offlineModels=offlineModelsPanel\(\);[\s\S]*?const aiPanel=[\s\S]*?offlineModels\.panel,/);
  assert.match(models, /const checker=modelClaimPanel\(\)/);
  assert.match(models, /checker\.panel,\.\.\.rows\.map\(r=>r\.node\)/);
  assert.match(panel, /parseSuppliedModelSnapshot\(snapshot\.value\)/);
  assert.match(panel, /renderClaimCheckCard\(input, checkModelClaim\(input\)\)/);
  assert.doesNotMatch(panel, /\b(?:fetch|invoke|localStorage|sessionStorage)\s*\(/);
});

test('native category and workspace view exits clear the snapshot draft and result', () => {
  const main = readFileSync(new URL('../src/workspace/main.ts', import.meta.url), 'utf8');
  const models = readFileSync(new URL('../src/workspace/offline-models.ts', import.meta.url), 'utf8');
  assert.match(main, /if\(catId!=='ai'\)clearModelSnapshot\?\.\(\);/);
  assert.match(main, /clearModelSnapshot=offlineModels\.clearChecker;/);
  assert.match(main, /document\.addEventListener\('anf-view-changed',\(\)=>\{if\(panel\.hidden\)offlineModels\.clearChecker\(\);\}\);/);
  assert.match(main, /function showView\(id:string\)\{[^\n]*panel\.hidden=key!==id;[^\n]*new Event\('anf-view-changed'\)/);
  assert.match(models, /clearChecker=\(\)=>\{checker\.panel\.open=false;checker\.clear\(\);\}/);
});
