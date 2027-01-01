import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './fixture.mjs';

// Synthetic only: handoff note, quota snapshot/resume, brief chain.
// Browser fixture, not the installed app; device UNVERIFIED.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'proof-pack');
await mkdir(output, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    const panel = page.locator('.continuity-panel');
    await panel.waitFor({ state: 'attached' });
    await page.evaluate(() => {
      let el = document.querySelector('.continuity-panel');
      while (el) { if (el.tagName === 'DETAILS') el.open = true; el = el.parentElement; }
    });
    await panel.getByLabel('Done', { exact: true }).fill('SAVE10 coupon');
    await panel.getByLabel(/Half done/).fill('FLAT5 coupon');
    await panel.getByLabel(/Failed and why/).fill('float money math — rounding drift');
    await panel.getByLabel(/Next 3 steps/).fill('finish FLAT5\nadd tests');
    await panel.getByLabel(/Files to read first/).fill('src/coupons.ts');
    await panel.getByLabel(/Open owner questions/).fill('Commit now, or decide first?');
    await panel.getByRole('button', { name: /Close session/ }).click();
    let text = await panel.innerText();
    assert.match(text, /Handoff note written \(close\)/);
    assert.match(text, /## Failed and why/);
    await panel.getByRole('button', { name: /Resume from note/ }).click();
    text = await panel.innerText();
    assert.match(text, /Stops here — ask the owner: Commit now/);
    // Quota: crossing threshold snapshots before pausing.
    await panel.getByLabel(/Reported usage percent/).fill('96');
    await panel.getByRole('button', { name: 'Report usage' }).click();
    assert.match(await panel.innerText(), /snapshot written before stopping/);
    await panel.getByRole('button', { name: 'Resume (one click)' }).click();
    assert.match(await panel.innerText(), /Resumed from the quota snapshot/);
    // Brief chain: report required before next brief.
    await panel.getByLabel('Worker name').fill('Clipper');
    await panel.getByRole('button', { name: 'Add worker' }).click();
    await panel.getByLabel('Brief title').fill('Clip the podcast');
    await panel.getByRole('button', { name: 'Queue brief' }).click();
    await panel.getByRole('button', { name: 'Issue next brief' }).click();
    await panel.getByRole('button', { name: 'Issue next brief' }).click();
    assert.match(await panel.innerText(), /Chain stalled/);
    await panel.getByLabel('Report back').fill('3 clips done');
    await panel.getByRole('button', { name: /Report back/ }).click();
    assert.match(await panel.innerText(), /1 reported back/);
    await panel.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, `anf-continuity-${name}.png`) });
    await fx.closeContext(context);
  }
  assert.equal(fx.problems?.length ?? 0, 0, JSON.stringify(fx.problems));
  console.log('continuity QA ok; problems: 0');
} finally { await fx.close?.(); }
