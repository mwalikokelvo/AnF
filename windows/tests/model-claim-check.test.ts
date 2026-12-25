import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkModelClaim, renderClaimCheckCard, type ModelSnapshot,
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
  assert.match(v.verdict, /^AVAILABLE: smallest fitting quant/);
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
