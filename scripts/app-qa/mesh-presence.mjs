import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './fixture.mjs';

// Synthetic only: add devices, record heartbeats by hand, watcher
// alerts + transport-health receipt. Nothing is probed.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = process.env.MESH_SHOTS || path.join(root, 'releases/mesh-presence-previews');
await mkdir(output, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    const panel = page.locator('.mesh-presence-panel');
    await panel.waitFor({ state: 'attached' });
    await panel.locator('summary').click();
    const banner = await panel.locator('.mesh-presence-limits').innerText();
    assert.match(banner, /does not probe any radio/);
    // Heartbeat with no device refuses.
    await panel.getByRole('button', { name: /Record heartbeat/ }).click();
    let out = await panel.locator('.mesh-presence-output').innerText();
    assert.match(out, /No devices on the list yet/);
    // Add two synthetic devices.
    await panel.getByLabel('Device name').fill('Synthetic Phone');
    await panel.getByLabel('Transport').selectOption('relay');
    await panel.getByRole('button', { name: 'Add device' }).click();
    await panel.getByLabel('Device name').fill('Synthetic Laptop');
    await panel.getByLabel('Device kind').selectOption('laptop');
    await panel.getByLabel('Transport').selectOption('tunnel');
    await panel.getByRole('button', { name: 'Add device' }).click();
    out = await panel.locator('.mesh-presence-output').innerText();
    assert.match(out, /never heard 2/);
    assert.match(out, /relay: unknown/);
    // Heartbeat for the phone with low battery / weak signal / many hops.
    await panel.getByLabel('Device for heartbeat').selectOption({ label: 'Synthetic Phone' });
    await panel.getByLabel(/Battery percent/).fill('12');
    await panel.getByLabel(/Signal dBm/).fill('-95');
    await panel.getByLabel(/Hops travelled/).fill('5');
    await panel.getByRole('button', { name: /Record heartbeat/ }).click();
    out = await panel.locator('.mesh-presence-output').innerText();
    assert.match(out, /Synthetic Phone \(phone via relay\): fresh/);
    assert.match(out, /battery 12% · signal -95 dBm · 5 hops/);
    assert.match(out, /relay: healthy \(1\/1/);
    assert.match(out, /Watcher alerts \(4\)/);
    assert.match(out, /battery 12%/);
    assert.match(out, /never heard since it was added/);
    assert.match(out, /probed no radio, network, or device/);
    // Store-and-forward: queue, export bundle, import it back (dedupe), ack.
    await panel.getByLabel('Message recipient').selectOption({ label: 'Synthetic Phone' });
    await panel.getByLabel('Message to queue').fill('Meet at the gate at six');
    await panel.getByRole('button', { name: /Queue message/ }).click();
    out = await panel.locator('.mesh-presence-output').innerText();
    assert.match(out, /1 queued/);
    await panel.getByRole('button', { name: /Export bundle/ }).click();
    const bundle = await panel.getByLabel('Mesh bundle JSON').inputValue();
    assert.match(bundle, /anf-mesh-bundle/);
    out = await panel.locator('.mesh-presence-output').innerText();
    assert.match(out, /1 handed over awaiting ack/);
    await panel.getByRole('button', { name: 'Import bundle' }).click();
    out = await panel.locator('.mesh-presence-output').innerText();
    assert.match(out, /1 handed over awaiting ack/);
    const status = await panel.locator('[role="status"]').innerText();
    assert.match(status, /1 duplicate skipped/);
    const id = bundle.match(/"id": "(msg-[^"]+)"/)[1];
    await panel.getByLabel('Message id to ack').fill(id);
    await panel.getByRole('button', { name: 'Record ack' }).click();
    out = await panel.locator('.mesh-presence-output').innerText();
    assert.match(out, /1 acked/);
    await panel.locator('.mesh-presence-output').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, name + '-mesh-presence.png') });
    await fx.closeContext(context);
  }
  console.log('mesh-presence QA ok; problems:', fx.problems?.length ?? 'n/a');
} finally { await fx.close?.(); }
