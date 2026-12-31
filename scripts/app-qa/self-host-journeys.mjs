import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './fixture.mjs';

// Synthetic only: photo/DNS/file journeys + install planner + ticks.
// Nothing is installed, connected, synced, or published.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'releases/self-host-previews');
await mkdir(output, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    const panel = page.locator('.self-host-panel');
    await panel.waitFor({ state: 'attached' });
    await panel.locator('summary').first().click();
    const banner = await panel.locator('.self-host-limits').innerText();
    assert.match(banner, /installs nothing/);
    assert.match(banner, /hardware, drives, power, backups/);
    const text = await panel.innerText();
    for (const needle of ['Immich', 'Pi-hole', 'Nextcloud', 'not a backup',
      'only DNS server', 'Install steps']) assert.match(text, new RegExp(needle));
    // Install planner click-path.
    await panel.getByRole('button', { name: 'Plan install' }).click();
    assert.match(await panel.locator('.self-host-plan').innerText(), /kWh\/month/);
    assert.match(await panel.locator('.self-host-plan').innerText(), /Breaks even|Never breaks even/);
    // Kit planner + installer generator click-paths.
    await panel.getByRole('button', { name: 'Plan kit' }).click();
    const kitText = await panel.locator('.self-host-kit').innerText();
    assert.match(kitText, /Kit planner \(labelled planner/);
    assert.match(kitText, /RAM: needs about 11 GB/);
    assert.match(kitText, /5-year total: home/);
    assert.match(kitText, /Break-even vs the \$9\.99\/month 2 TB baseline/);
    // Installer refuses without backup confirmation first.
    await panel.getByRole('button', { name: 'Generate installer kit' }).click();
    assert.match(await panel.locator('.self-host-installer').innerText(), /Installer refused:.*backup/);
    await panel.getByLabel(/Separate backup copy/).check();
    await panel.getByRole('button', { name: 'Generate installer kit' }).click();
    const installerText = await panel.locator('.self-host-installer').innerText();
    assert.match(installerText, /Structural validation: PASS/);
    assert.match(installerText, /127\.0\.0\.1:2283:2283/);
    assert.match(installerText, /backup-before/);
    assert.match(installerText, /UNVERIFIED/);
    assert.equal(await panel.getByRole('button', { name: 'Download docker-compose.yml' }).isEnabled(), true);
    // Photo journey click-path (seeded manifest has one duplicate).
    await panel.getByRole('button', { name: 'Run photo journey' }).click();
    const photos = await panel.locator('.self-host-photos').innerText();
    assert.match(photos, /duplicates found/);
    assert.match(photos, /3-2-1 backup check/);
    assert.match(photos, /Restore drill/);
    assert.match(photos, /Backup queue:/);
    assert.match(photos, /On this day/);
    // DNS journey: test seeded blocked host, then allow it.
    await panel.getByRole('button', { name: 'Test hostname' }).click();
    assert.match(await panel.locator('.self-host-dns').innerText(), /blocked/);
    await panel.getByLabel('Domain to block or allow').fill('ads.example-tracker.com');
    await panel.getByRole('button', { name: 'Allow domain' }).click();
    assert.match(await panel.locator('.self-host-dns').innerText(), /allow wins/);
    await panel.getByRole('button', { name: 'Export lists' }).click();
    assert.match(await panel.locator('.self-host-dns').innerText(), /filtered nothing/);
    await panel.getByRole('button', { name: 'Run query log' }).click();
    const dnsText = await panel.locator('.self-host-dns').innerText();
    assert.match(dnsText, /smart-tv:/);
    assert.match(dnsText, /privacy level/);
    // File sync journey: seeded manifests produce a plan + share draft.
    await panel.getByRole('button', { name: 'Plan sync' }).click();
    const files = await panel.locator('.self-host-files').innerText();
    assert.match(files, /upload: docs\/plan\.md/);
    assert.match(files, /download: shared\/readme\.md/);
    assert.match(files, /Sync is not backup/);
    assert.match(files, /conflict: shared\/report\.md/);
    assert.match(files, /Versions \+ trash overhead/);
    await panel.getByRole('button', { name: 'keep-both for shared/report.md' }).click();
    assert.match(await panel.locator('.self-host-files').innerText(), /Resolved shared\/report\.md \(keep-both\)/);
    await panel.getByRole('button', { name: 'Calendar plan' }).click();
    const exchange = await panel.locator('.self-host-exchange').innerText();
    assert.match(exchange, /1 events/);
    assert.match(exchange, /CalDAV/);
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
    await page.screenshot({ path: path.join(output, name + '-self-host-journeys.png') });
    await fx.closeContext(context);
  }
  console.log('self-host-journeys QA ok; problems:', fx.problems?.length ?? 'n/a');
} finally { await fx.close?.(); }
