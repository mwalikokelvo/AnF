import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { go, start } from './fixture.mjs';

// Synthetic only: public address refused, local device added, scene
// step without a control URL stays manual and nothing is sent.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'releases/jarvis-home-previews');
await mkdir(output, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    await go(page, 'home');
    const panel = page.locator('.jarvis-home-panel');
    await panel.waitFor({ state: 'attached' });
    await panel.scrollIntoViewIfNeeded();
    await panel.locator('summary').first().click();
    await panel.getByLabel('Device name').fill('Desk lamp');
    await panel.getByLabel('Device room').fill('Study');
    await panel.getByLabel('Device local address').fill('8.8.8.8');
    await panel.getByRole('button', { name: /Add device/ }).click();
    let status = await panel.locator('.jarvis-home-status').innerText();
    assert.match(status, /Not added: .*not a local-network/);
    await panel.getByLabel('Device local address').fill('192.168.1.40');
    await panel.getByRole('button', { name: /Add device/ }).click();
    status = await panel.locator('.jarvis-home-status').innerText();
    assert.match(status, /Desk lamp added/);
    assert.match(status, /nothing is sent/);
    const ambient = await panel.locator('.jarvis-home-ambient').innerText();
    assert.match(ambient, /0\/1 home devices on/);
    assert.match(ambient, /hold F9/);
    await panel.getByRole('button', { name: /Run scene: All off/ }).click();
    status = await panel.locator('.jarvis-home-status').innerText();
    assert.match(status, /manual/);
    await panel.getByLabel('How Kevo addresses you').fill('sir');
    await panel.getByLabel('How Kevo addresses you').dispatchEvent('change');
    const greeting = await panel.locator('.jarvis-home-greeting').textContent();
    assert.match(greeting, /, sir\./);
    await panel.getByRole('button', { name: /Show home summary/ }).click();
    const preview = await panel.locator('.jarvis-home-preview').innerText();
    assert.match(preview, /voice never unlocks/);
    await panel.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, name + '-jarvis-home.png') });
    await fx.closeContext(context);
  }
  console.log('jarvis-home QA ok; problems:', fx.problems?.length ?? 'n/a');
} finally { await fx.close?.(); }
