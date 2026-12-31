import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './fixture.mjs';

// Synthetic only: manga legal routes + queue, points math, market
// parse -> PASS on thin evidence -> YES with evidence -> paper journal.
// Nothing is fetched, traded, or sent anywhere.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'releases/gatekept-shelf-previews');
await mkdir(output, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    const panel = page.locator('.gatekept-shelf-panel');
    await panel.waitFor({ state: 'attached' });
    await panel.getByLabel('Title you want').fill('One Piece');
    await panel.getByLabel('Category').selectOption('manga');
    await panel.getByRole('button', { name: 'Find legal routes' }).first().click();
    let text = await panel.innerText();
    assert.match(text, /MANGA Plus/);
    assert.doesNotMatch(text, /yarrlist|soap2/i);
    await panel.getByRole('button', { name: 'Add to queue' }).click();
    text = await panel.innerText();
    assert.match(text, /One Piece \(manga\)/);
    await panel.getByLabel('Paste market screenshot text')
      .fill('Will it rain tomorrow?\nBuy Yes 40¢\nNo 61¢');
    await panel.getByRole('button', { name: 'Read pasted market' }).click();
    assert.equal(await panel.getByLabel('Price in cents').inputValue(), '40');
    await panel.getByLabel('Your probability percent').fill('60');
    await panel.getByRole('button', { name: 'Analyze (paper only)' }).click();
    text = await panel.innerText();
    assert.match(text, /Verdict: PASS/);
    for (const label of ['Resolution source known', 'Deadline known',
      'Base rate checked', 'Dated sources read', 'Liquidity / spread OK']) {
      await panel.getByLabel(label).check();
    }
    await panel.getByRole('button', { name: 'Analyze (paper only)' }).click();
    text = await panel.innerText();
    assert.match(text, /Verdict: YES/);
    await panel.getByRole('button', { name: 'Save to paper journal' }).click();
    text = await panel.innerText();
    assert.match(text, /Research shortlist/);
    await panel.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, name + '-gatekept-shelf.png') });
    await fx.closeContext(context);
  }
  console.log('gatekept-shelf QA ok; problems:', fx.problems?.length ?? 'n/a');
} finally { await fx.close?.(); }
