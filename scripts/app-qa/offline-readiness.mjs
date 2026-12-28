import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './fixture.mjs';

// Synthetic only: sized plan from free space, pillar marked ready only
// by the user, exported plan carries the honesty line. Nothing downloads.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'releases/offline-readiness-previews');
await mkdir(output, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    const panel = page.locator('.offline-readiness-panel');
    await panel.waitFor({ state: 'attached' });
    await panel.locator('summary').first().click();
    // Default 32 GB free -> introductions tier (13 GB) fits with headroom.
    let plan = await panel.locator('.offline-readiness-plan').innerText();
    assert.match(plan, /introductions \(13 GB\)/);
    assert.match(plan, /headroom kept/);
    // Nothing is ready until the user checks it offline.
    let status = await panel.locator('.offline-readiness-status').innerText();
    assert.match(status, /0\/6 pillars ready/);
    await panel.getByLabel(/Offline knowledge.*status/).selectOption('ready');
    status = await panel.locator('.offline-readiness-status').innerText();
    assert.match(status, /1\/6 pillars ready/);
    // Tiny free space is honest: no tier fits.
    const free = panel.getByLabel('Free space on this device in gigabytes');
    await free.fill('3');
    await free.dispatchEvent('change');
    plan = await panel.locator('.offline-readiness-plan').innerText();
    assert.match(plan, /Not enough free space/);
    await free.fill('64');
    await free.dispatchEvent('change');
    await panel.getByRole('button', { name: /Show my kit plan/ }).click();
    const preview = await panel.locator('.offline-readiness-preview').innerText();
    assert.match(preview, /no pictures.*49 GB/);
    assert.match(preview, /Nothing here was downloaded by AnF/);
    // Journeys: library save+search, maps plan, translate, mesh queue.
    await panel.getByLabel('Offline article title').fill('Clean water');
    await panel.getByLabel('Offline article text').fill('Boil water for one minute before drinking.');
    await panel.getByRole('button', { name: /Save to offline library/ }).click();
    assert.match(await panel.locator('.offline-library-out').innerText(), /saved offline|1 article/);
    await panel.getByLabel('Search offline library').fill('water');
    assert.match(await panel.locator('.offline-library-list').innerText(), /Clean water/);
    await panel.getByLabel(/Home city.*map pack/).check();
    assert.match(await panel.locator('.offline-maps-out').innerText(), /estimated/);
    await panel.getByLabel('Phrase to translate offline').fill('where is the hospital');
    await panel.getByRole('button', { name: /Translate offline/ }).click();
    assert.match(await panel.locator('.offline-translate-out').innerText(), /dónde está el hospital/);
    await panel.getByLabel('Mesh message recipient').fill('neighbour');
    await panel.getByLabel('Mesh message text').fill('Power out here, are you ok?');
    await panel.getByRole('button', { name: /Queue mesh message/ }).click();
    assert.match(await panel.locator('.offline-mesh-list').innerText(), /Power out here/);
    assert.match(await panel.locator('.offline-mesh-out').innerText(), /UNVERIFIED/);
    // Functioning, not show: read full article, starter, tag filter,
    // export/import, phrasebook+speak fallback, mesh bundle round-trip,
    // maps manual honesty, AI manual verify.
    await panel.getByRole('button', { name: /Read: Clean water/ }).click();
    assert.match(await panel.locator('.offline-library-reader').innerText(),
      /Boil water for one minute before drinking/);
    await panel.getByRole('button', { name: /Add starter guides/ }).click();
    assert.match(await panel.locator('.offline-library-out').innerText(), /starter guide/);
    await panel.getByRole('button', { name: /Export library/ }).click();
    assert.match(await panel.getByLabel('Offline library export import').inputValue(),
      /anf-offline-library-v1/);
    await panel.getByRole('button', { name: /Import library/ }).click();
    assert.match(await panel.locator('.offline-library-out').innerText(), /Imported 0/);
    assert.match(await panel.locator('.offline-maps-out').innerText(),
      /does not download maps itself/);
    await panel.getByLabel('Saved place name').fill('Clinic');
    await panel.getByRole('button', { name: /Save place offline/ }).click();
    assert.match(await panel.locator('.offline-maps-places').innerText(), /Clinic/);
    assert.match(await panel.locator('.offline-ai-out').innerText(), /airplane mode/);
    await panel.getByLabel('Phrase to translate offline').fill('call the police');
    await panel.getByRole('button', { name: /Translate offline/ }).click();
    assert.match(await panel.locator('.offline-translate-out').innerText(), /policía/);
    await panel.getByRole('button', { name: /Speak translation/ }).click();
    assert.match(await panel.locator('.offline-translate-out').innerText(),
      /Speaking|No device text-to-speech/);
    await panel.getByRole('button', { name: /Export bundle/ }).click();
    assert.match(await panel.getByLabel('Mesh bundle').inputValue(), /anf-mesh-bundle-v1/);
    await panel.getByRole('button', { name: /Import bundle/ }).click();
    assert.match(await panel.locator('.offline-mesh-out').innerText(),
      /Imported 0 new/);
    await panel.locator('.offline-journeys').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, name + '-offline-readiness.png') });
    await fx.closeContext(context);
  }
  console.log('offline-readiness QA ok; problems:', fx.problems?.length ?? 'n/a');
} finally { await fx.close?.(); }
