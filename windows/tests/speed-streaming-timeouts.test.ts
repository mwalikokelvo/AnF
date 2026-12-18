import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gatedFetch } from '../src/workspace/online-lookups';
import { summarizeVaultNames } from '../src/workspace/vault-search';

const root = fileURLToPath(new URL('../', import.meta.url));

test('gatedFetch gives a hung lookup a deadline, and a caller signal wins', async () => {
  const real = globalThis.fetch;
  const seen: (RequestInit | undefined)[] = [];
  globalThis.fetch = (async (_input: unknown, init?: RequestInit) => {
    seen.push(init);
    return new Response('{}');
  }) as typeof fetch;
  try {
    await gatedFetch('https://example.invalid/lyrics');
    assert.ok(seen[0]?.signal instanceof AbortSignal, 'no caller signal: a default one is set');
    const mine = AbortSignal.timeout(180000);
    await gatedFetch('https://example.invalid/track.mp3', { signal: mine });
    assert.equal(seen[1]?.signal, mine, 'a whole-track download keeps its own longer deadline');
  } finally {
    globalThis.fetch = real;
  }
});

test('indexed vault hits speak the same summary as the full scan', () => {
  assert.equal(summarizeVaultNames(['Homily notes'], 'homily'), 'Found 1 note: Homily notes.');
  assert.equal(
    summarizeVaultNames(['A', 'B', 'C', 'D', 'E', 'F'], 'x', 5),
    'Found 5 notes: A, B, C, D, E. Top results only.',
  );
  assert.equal(summarizeVaultNames([], 'x'), 'No vault matches for "x".');
});

test('speed budget: no bare fetch without a deadline in src', () => {
  // Allowlist, with reasons: bundled sound files are local assets, and the
  // YouTube title wrapper receives its signal from its only caller.
  const allowed = new Set(['src/core/sound.ts', 'src/workspace/youtube-lane.ts']);
  const offenders: string[] = [];
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(path.join(dir, e.name)) : e.name.endsWith('.ts') ? [path.join(dir, e.name)] : [],
    );
  for (const file of walk(path.join(root, 'src'))) {
    const rel = path.relative(root, file).replaceAll('\\', '/');
    if (allowed.has(rel)) continue;
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(/(^|[^A-Za-z.])fetch\(/g)) {
      const at = m.index ?? 0;
      const line = text.slice(text.lastIndexOf('\n', at) + 1, at).trim();
      if (line.startsWith('//') || line.startsWith('*')) continue; // comment
      if (!text.slice(at, at + 500).includes('signal')) {
        offenders.push(`${rel}: ${text.slice(at, at + 80).split('\n')[0]}`);
      }
    }
  }
  assert.deepEqual(offenders, [], 'every network fetch carries a timeout signal (AGENTS.md landing checklist)');
});

test('speed budget: no unused cloud-voice dependency, chat streams once', () => {
  const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.equal(pkg.dependencies['@fishaudio/agent-client'], undefined, '0 imports; 17 lockfile packages');
  const main = readFileSync(path.join(root, 'src/workspace/main.ts'), 'utf8');
  assert.ok(main.includes("listen<{id:number;text:string}>('workspace-reply-part'"), 'the answer shows as it is written');
  assert.ok(main.includes('streamId:active'), 'only the asking chat gets the stream');
  assert.ok(!main.includes('}catch(err){reply=await invoke'), 'no blind identical retry that runs the model twice');
});
