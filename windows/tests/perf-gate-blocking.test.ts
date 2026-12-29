/**
 * Correction -> check (Dec 29, 2026): the perf/TTFS suite spent part of
 * Dec 29 report-only and was restored to blocking after six consecutive
 * completed all-PASS perf jobs (criterion was three; streak table in
 * docs/KEVO-PERF-GATE.md). This pin fails if the report-only label or an
 * exit-0 swallow returns to the Linux workflow, or if the perf step
 * leaves the build job / stops running its own gate invocation (a
 * combined phrase+perf `all` run would let phrase cases warm the prompt
 * cache and flatter TTFS). If the gate goes red, root-cause it; do not
 * re-add report-only or weaken the limit to restore green.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const linuxYml = readFileSync(
  new URL('../../.github/workflows/linux.yml', import.meta.url),
  'utf8',
);

test('perf gate is blocking in the Linux build job, not report-only', () => {
  assert.equal(linuxYml.includes('REPORT-ONLY'), false);
  assert.equal(linuxYml.includes('perf-report-only'), false);
  // No exit-0 swallow anywhere in the workflow.
  assert.equal(/^\s*exit 0\s*$/m.test(linuxYml), false);
  // Perf runs as its own gate invocation (fresh llama-server), and the
  // step propagates the gate exit code.
  assert.ok(linuxYml.includes('node scripts/kevo-ci-gate.mjs perf'));
  assert.ok(linuxYml.includes('exit $code'));
  assert.equal(linuxYml.includes('kevo-ci-gate.mjs all'), false);
  // The perf step sits inside the build job, before Build and pack, so
  // a miss blocks pack/publish.
  const buildAt = linuxYml.indexOf('\n  build:');
  const perfAt = linuxYml.indexOf('Kevo perf/TTFS suite (BLOCKING');
  const packAt = linuxYml.indexOf('Build and pack');
  assert.ok(buildAt >= 0 && perfAt > buildAt && packAt > perfAt);
});
