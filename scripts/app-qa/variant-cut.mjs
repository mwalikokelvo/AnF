import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start, go } from './fixture.mjs';

// Synthetic only: example brief/factors/pieces. Browser fixture, not
// the installed app; device UNVERIFIED. Screenshots land in
// proof-pack/ and, when VARIANT_CUT_SHOTS is set, also there.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'proof-pack');
await mkdir(output, { recursive: true });
if (process.env.VARIANT_CUT_SHOTS) await mkdir(process.env.VARIANT_CUT_SHOTS, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    await go(page, 'audio').catch(() => {});
    const panel = page.locator('.variant-cut-panel');
    await panel.waitFor({ state: 'attached', timeout: 15000 });
    await page.evaluate(() => {
      let el = document.querySelector('.variant-cut-panel');
      while (el) {
        if (el.tagName === 'DETAILS') el.open = true;
        if (el.hidden) el.hidden = false;
        el = el.parentElement;
      }
    });
    await panel.getByRole('button', { name: 'Compute variants' }).click();
    let text = await panel.innerText();
    assert.match(text, /4 variant\(s\) from 2 factor\(s\)/);
    assert.match(text, /draw 480 of 1440/);
    assert.match(text, /brief FAILS first at: size 1080x1920/);
    assert.match(text, /Contact sheet/);
    assert.match(text, /shared · demo · key [0-9a-f]{16}/);
    // Export produces a real download + receipt.
    const downloadPromise = page.waitForEvent('download');
    await panel.getByRole('button', { name: 'Export JSON plan' }).click();
    const download = await downloadPromise;
    assert.match(download.suggestedFilename(), /anf-variant-cut-plan-.*\.json/);
    text = await panel.innerText();
    assert.match(text, /Exported anf-variant-cut-plan-.*\.json \(\d+ bytes, hash [0-9a-f]{16}\)/);
    // Persistence: inputs survive in localStorage.
    const saved = await page.evaluate(() => localStorage.getItem('anf_variant_cut_v1'));
    assert.ok(saved && saved.includes('opening'), 'persisted locally');
    await panel.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, `anf-variant-cut-${name}.png`) });
    if (process.env.VARIANT_CUT_SHOTS)
      await page.screenshot({ path: path.join(process.env.VARIANT_CUT_SHOTS, `anf-variant-cut-${name}.png`) });
    await fx.closeContext(context);
  }
  assert.equal(fx.problems?.length ?? 0, 0, JSON.stringify(fx.problems));
  console.log('variant-cut QA ok; problems: 0');
} finally { await fx.close?.(); }
