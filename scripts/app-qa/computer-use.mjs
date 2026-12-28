import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './fixture.mjs';

// Synthetic only: acceptance journeys on local fixture surfaces, grant
// gate, risky pause. No mail sent, no real app touched.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'releases/computer-use-previews');
await mkdir(output, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    const panel = page.locator('.computer-use-panel');
    await panel.waitFor({ state: 'attached' });
    await panel.scrollIntoViewIfNeeded();
    // No grant -> refused receipt, nothing happens.
    await panel.getByLabel('App to grant').fill('Calendar');
    await panel.getByLabel('Target label').fill('Save button');
    await panel.getByRole('button', { name: 'Click there' }).click();
    let text = await panel.innerText();
    assert.match(text, /not on your grant list/);
    // Grant (IPC stub stands in for the HUD-approved native grant),
    // then an unrecognised click and a risky label both pause.
    await panel.getByLabel('Grant this app').check();
    await panel.getByLabel('Target label').fill('Mystery button');
    await panel.getByRole('button', { name: 'Click there' }).click();
    text = await panel.innerText();
    assert.match(text, /unrecognised click target/);
    await panel.getByLabel('Target label').fill('Send');
    await panel.getByRole('button', { name: 'Click there' }).click();
    text = await panel.innerText();
    assert.match(text, /paused-review/);
    // Full synthetic journeys with receipts + measured speed.
    await panel.getByRole('button', { name: 'Run acceptance journeys (synthetic)' }).click();
    await panel.getByText(/Journeys done/).waitFor({ timeout: 30000 });
    text = await panel.innerText();
    assert.match(text, /Crit review" is now tomorrow/);
    assert.match(text, /Corrected subject/);
    assert.match(text, /sent=false/);
    assert.match(text, /text is now red|is now red/);
    assert.match(text, /order whale/);
    assert.match(text, /attached notes\.pdf/);
    assert.match(text, /Speed: 40 actions in \d+ ms = [\d.]+\/s \(cap 30\/s/);
    await panel.screenshot({ path: path.join(output, name + '-computer-use.png') });
    await fx.closeContext(context);
  }
  console.log('computer-use QA ok; problems:', fx.problems?.length ?? 'n/a');
} finally { await fx.close?.(); }
