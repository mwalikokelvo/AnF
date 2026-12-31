import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './fixture.mjs';

// Synthetic only: title in -> ranked legal routes, watchlist, audit.
// No provider site is opened (buttons are not clicked through).
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'releases/legal-watch-previews');
await mkdir(output, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    const panel = page.locator('.legal-watch-panel');
    await panel.waitFor({ state: 'attached' });
    await panel.scrollIntoViewIfNeeded();
    await panel.getByLabel(/Movie, show or anime title/).fill('Cowboy Bebop');
    await panel.getByLabel('Kind', { exact: true }).selectOption('anime');
    await panel.getByRole('button', { name: 'Find legal routes' }).first().click();
    const text = await panel.innerText();
    assert.match(text, /RetroCrush/);
    assert.match(text, /Crunchyroll — Paid/);
    assert.doesNotMatch(text, /cinejoy|reelix|vidbox/i);
    await panel.getByRole('button', { name: 'I own this title' }).click();
    assert.match(await panel.innerText(), /You own/);
    assert.match(await panel.innerText(), /manual search/);
    await panel.getByRole('button', { name: 'Check Internet Archive now' }).waitFor();
    await panel.getByRole('button', { name: 'Add to watchlist' }).click();
    assert.match(await panel.innerText(), /Cowboy Bebop \(anime\)/);
    await panel.getByLabel('Subscription name').fill('Netflix');
    await panel.getByLabel('Monthly cost').fill('15.49');
    await panel.getByRole('button', { name: 'Add subscription' }).click();
    assert.match(await panel.innerText(), /saves \$185\.88\/year/);
    await panel.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, name + '-legal-watch.png') });
    await fx.closeContext(context);
  }
  console.log('legal-watch QA ok; problems:', fx.problems?.length ?? 'n/a');
} finally { await fx.close?.(); }
