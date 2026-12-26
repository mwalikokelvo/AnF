import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './fixture.mjs';

// Synthetic only: three self-host services, honest limits, tick +
// skip + progress + receipt. Nothing is installed or connected.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'releases/self-host-previews');
await mkdir(output, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    const panel = page.locator('.self-host-panel');
    await panel.waitFor({ state: 'attached' });
    await panel.locator('summary').click();
    const banner = await panel.locator('.self-host-limits').innerText();
    assert.match(banner, /installs nothing/);
    assert.match(banner, /hardware, drives, power, backups/);
    const text = await panel.innerText();
    assert.match(text, /Immich/);
    assert.match(text, /Pi-hole/);
    assert.match(text, /Nextcloud/);
    assert.match(text, /not a backup/);
    assert.match(text, /only DNS server/);
    // Skip then check done: skip label must resync.
    await panel.getByRole('button', { name: 'Skip for now' }).first().click();
    assert.match(await panel.locator('.self-host-progress').innerText(), /skipped 1/);
    await panel.getByLabel(/Done: Immich/).check();
    assert.match(await panel.locator('.self-host-progress').innerText(), /skipped 0/);
    assert.equal(await panel.getByRole('button', { name: 'Un-skip' }).count(), 0);
    await panel.getByLabel(/Done: Pi-hole/).check();
    const progress = await panel.locator('.self-host-progress').innerText();
    assert.match(progress, /Done 2\/3/);
    assert.match(progress, /next: Nextcloud/);
    const out = await panel.locator('.self-host-output').innerText();
    assert.match(out, /Done: 2\/3 · skipped: 0 · pending: 1/);
    assert.match(out, /Nothing was installed or connected by AnF/);
    await panel.locator('.self-host-output').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, name + '-self-host-starter.png') });
    await fx.closeContext(context);
  }
  console.log('self-host-starter QA ok; problems:', fx.problems?.length ?? 'n/a');
} finally { await fx.close?.(); }
