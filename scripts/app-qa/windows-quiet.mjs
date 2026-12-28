import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './fixture.mjs';

// Synthetic only: mark toggles done, read the checklist back.
// No Windows Settings page is opened and nothing is flipped for real.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'releases/windows-quiet-previews');
await mkdir(output, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    const panel = page.locator('.windows-quiet-panel');
    await panel.waitFor({ state: 'attached' });
    await panel.scrollIntoViewIfNeeded();
    let text = await panel.innerText();
    assert.match(text, /Windows Quiet/);
    assert.match(text, /Start menu tips and app recommendations off/);
    assert.match(text, /Send optional diagnostic data off/);
    assert.match(text, /cannot be turned off on Windows Home\/Pro/);
    assert.match(text, /runs no debloat script/);
    await panel.getByLabel(/Start menu tips.*status/).selectOption('done');
    await panel.getByLabel(/Send optional diagnostic data.*status/).selectOption('done');
    await panel.getByRole('button', { name: 'Show checklist text' }).click();
    text = await panel.innerText();
    assert.match(text, /2\/15 done/);
    assert.match(text, /\[x\] Start menu tips/);
    await panel.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, name + '-windows-quiet.png') });
    await fx.closeContext(context);
  }
  console.log('windows-quiet QA ok; problems:', fx.problems?.length ?? 'n/a');
} finally { await fx.close?.(); }
