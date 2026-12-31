import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// House type guard: Always Forever Sans is self-hosted; no external font
// request may creep back into any app surface.
const windows = fileURLToPath(new URL('../', import.meta.url));
const repo = path.join(windows, '..');
const read = (p: string) => readFileSync(path.join(repo, p), 'utf8');

const SURFACES = [
  'windows/src/always-forever-sans.css', 'windows/src/style.css',
  'windows/src/settings/settings.css', 'windows/src/companion/companion.css',
  'windows/src/kevo-float/kevo-float.css', 'windows/src/workspace/workspace.css',
  'windows/src/workspace/anf-design.css', 'windows/src/workspace/music-hub.css',
  'windows/src/workspace/audio/music-hub.css', 'android/web/style.css',
  'android/web/index.html', 'docs/site.css',
  'windows/index.html', 'windows/workspace.html', 'windows/settings.html',
  'windows/companion.html', 'windows/kevo-float.html',
];
const ENTRIES = [
  'windows/src/main.ts', 'windows/src/workspace/main.ts',
  'windows/src/companion/main.ts', 'windows/src/settings/main.ts',
  'windows/src/kevo-float/main.ts', 'android/web/main.ts',
];
const FACES = ['Regular', 'Bold', 'Display'];

describe('Always Forever Sans house type', () => {
  it('bundles WOFF2 faces + OFL in app and docs assets', () => {
    for (const dir of ['windows/src/assets/fonts', 'docs/fonts']) {
      for (const face of FACES) {
        const file = path.join(repo, dir, `AlwaysForeverSans-${face}.woff2`);
        assert.ok(existsSync(file), file);
        assert.equal(readFileSync(file).subarray(0, 4).toString('latin1'), 'wOF2', file);
      }
      assert.match(read(`${dir}/OFL.txt`), /SIL Open Font License/);
    }
  });
  it('declares local @font-face and house-first stacks with system fallback', () => {
    const css = read('windows/src/always-forever-sans.css');
    assert.equal((css.match(/@font-face/g) || []).length, 3);
    assert.match(css, /--font-house:"Always Forever Sans",system-ui/);
    assert.match(css, /--font-display:"Always Forever Sans Display"/);
    assert.match(css, /--font-mono:"Cascadia Mono"/);
    for (const p of [...SURFACES.slice(1, 10), 'docs/site.css']) {
      assert.match(read(p), /Always Forever Sans/, p);
    }
  });
  it('every entry imports the house font css', () => {
    for (const p of ENTRIES) assert.match(read(p), /always-forever-sans\.css/, p);
  });
  it('android bundler emits the woff2 faces (esbuild needs a loader)', () => {
    assert.match(read('scripts/build-android.mjs'), /loader:\s*\{[^}]*'\.woff2': 'file'[^}]*\}/);
    assert.match(read('android/java/com/coucou/workspace/MainActivity.java'), /font\/woff2/);
  });
  it('no external font request on any surface', () => {
    for (const p of SURFACES) {
      assert.doesNotMatch(read(p), /fonts\.googleapis|fonts\.gstatic|@import\s+url\(https?:/, p);
    }
  });
});
