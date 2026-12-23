import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './fixture.mjs';

// Synthetic only: sentence-level evidence, limits banner before any
// result, no authorship verdict anywhere in the panel.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'releases/writing-integrity-previews');
await mkdir(output, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    const panel = page.locator('.integrity-panel');
    await panel.waitFor({ state: 'attached' });
    await panel.locator('summary').click();
    const banner = await panel.locator('.integrity-limits').innerText();
    assert.match(banner, /Not proof of anything/);
    assert.match(banner, /English cues only/);
    await panel.getByLabel(/Your draft to check/).fill(
      'Research shows that 80% of readers remember stories better than lists. ' +
      'Many people often find things very hard in general. ' +
      'Reading aloud improved recall by 12% in the trial (Okafor, 2021).');
    await panel.getByLabel(/References, one per line/).fill('doi:10.12/invented-looking');
    await panel.getByRole('button', { name: /Check my draft/ }).click();
    const out = await panel.locator('.integrity-output').innerText();
    assert.match(out, /uncited-claim/);
    assert.match(out, /vague-claim/);
    assert.match(out, /reference-format/);
    assert.match(out, /Not proof of anything/);
    assert.doesNotMatch(out, /AI-generated|human-written/i);
    await panel.locator('.integrity-output').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, name + '-writing-integrity.png') });
    await fx.closeContext(context);
  }
  console.log('writing-integrity QA ok; problems:', fx.problems?.length ?? 'n/a');
} finally { await fx.close?.(); }
