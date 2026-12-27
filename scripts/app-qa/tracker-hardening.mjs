import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './fixture.mjs';

// Synthetic only: five manual steps, honest limits, tick + skip +
// progress + receipt. No account or phone setting is touched.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'releases/tracker-hardening-previews');
await mkdir(output, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    const panel = page.locator('.tracker-hardening-panel');
    await panel.waitFor({ state: 'attached' });
    await panel.locator('summary').click();
    const banner = await panel.locator('.tracker-hardening-limits').innerText();
    assert.match(banner, /make tracking harder; they do not stop it/);
    assert.match(banner, /AnF changes no setting/);
    const text = await panel.innerText();
    assert.match(text, /Activity from other businesses/);
    assert.match(text, /Businesses may still send/);
    assert.match(text, /Delete advertising ID/);
    assert.match(text, /DuckDuckGo Email Protection/);
    // Skip then check done: skip label must resync (Codex P2 regression).
    await panel.getByRole('button', { name: 'Skip for now' }).first().click();
    assert.match(await panel.locator('.tracker-hardening-progress').innerText(), /skipped 1/);
    await panel.getByLabel(/Done: Browse with tracker blocking/).check();
    assert.match(await panel.locator('.tracker-hardening-progress').innerText(), /skipped 0/);
    assert.equal(await panel.getByRole('button', { name: 'Un-skip' }).count(), 0);
    await panel.getByLabel(/Done: Reject non-essential cookies/).check();
    let progress = await panel.locator('.tracker-hardening-progress').innerText();
    assert.match(progress, /Done 2\/5/);
    assert.match(progress, /next: Tell Meta not to use/);
    const out = await panel.locator('.tracker-hardening-output').innerText();
    assert.match(out, /Done: 2\/5 · skipped: 0 · pending: 3/);
    assert.match(out, /No setting was changed by AnF/);
    await panel.locator('.tracker-hardening-output').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, name + '-tracker-hardening.png') });
    await fx.closeContext(context);
  }
  assert.equal(fx.problems?.length ?? 0, 0, JSON.stringify(fx.problems));
  console.log('tracker-hardening QA ok; problems: 0');
} finally { await fx.close?.(); }
