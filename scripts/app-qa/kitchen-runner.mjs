import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './fixture.mjs';

// Synthetic only: starter loads, honest count, step walk, claim flags on
// a pasted video-style recipe, desktop+mobile screenshots.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'releases/kitchen-runner-previews');
await mkdir(output, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    const panel = page.locator('.kitchen-panel');
    await panel.waitFor({ state: 'attached' });
    await panel.locator('summary').click();
    await panel.getByRole('button', { name: /Use starter/ }).click();
    let text = await panel.innerText();
    assert.match(text, /Ingredients \(6, counted honestly\)/);
    assert.match(text, /STEP 1 OF 7/);
    await panel.getByRole('button', { name: /Done — next/ }).click();
    text = await panel.innerText();
    assert.match(text, /STEP 2 OF 7/);
    assert.match(text, /DO THIS WHILE THE OTHER THING COOKS/);
    // Paste a video-style claim and check the flags fire in the real panel.
    await panel.getByLabel('Paste recipe text').fill(
      'Just 5 ingredients, healthy, like your grandparents made\nIngredients\nwhole milk\nhoney\nsea salt\n5 egg yolks\nheavy cream\nvanilla extract\nSteps\nHeat milk until steaming.\nStir custard until silky.\nFreeze for 6 hours.');
    await panel.getByRole('button', { name: 'Load recipe' }).click();
    text = await panel.innerText();
    assert.match(text, /does not add up/);
    assert.match(text, /treat, not health food/);
    assert.match(text, /160°F/);
    assert.match(text, /Timer 1: 6:00:00|STEP 1 OF 3/);
    await panel.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, name + '-kitchen-runner.png') });
    await fx.closeContext(context);
  }
  console.log('kitchen-runner QA ok; problems:', fx.problems?.length ?? 'n/a');
} finally { await fx.close?.(); }
