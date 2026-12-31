import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './fixture.mjs';

// Synthetic only: off Windows the panel runs its labelled fixture PC.
// Check -> review groups -> tick a bloatware app -> apply -> readback
// report. No real registry or app is touched.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'releases/debloat-desk-previews');
await mkdir(output, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    const panel = page.locator('.debloat-desk-panel');
    await panel.waitFor({ state: 'attached' });
    await panel.scrollIntoViewIfNeeded();
    await panel.getByRole('button', { name: /Check this PC/ }).click();
    await panel.getByText(/Available changes/).waitFor();
    let text = await panel.innerText();
    assert.match(text, /fixture/i);
    assert.match(text, /Already applied/);
    assert.match(text, /Installed Store apps/);
    assert.match(text, /known bloatware candidate/);
    const storeBox = panel.getByLabel('Remove Microsoft.WindowsStore');
    assert.equal(await storeBox.isDisabled(), true, 'protected app must be unselectable');
    await panel.getByLabel('Remove Microsoft.BingNews').check();
    page.once('dialog', (dialog) => dialog.accept());
    await panel.getByRole('button', { name: /Apply ticked changes/ }).click();
    await panel.getByText(/readback verified/).first().waitFor();
    text = await panel.innerText();
    assert.match(text, /applied, 0 failed/);
    assert.match(text, /removed app Microsoft\.BingNews/);
    assert.match(text, /no real settings were changed/);
    await panel.screenshot({ path: path.join(output, name + '-debloat-desk.png') });
    await fx.closeContext(context);
  }
  console.log('debloat-desk QA ok; problems:', fx.problems?.length ?? 'n/a');
} finally { await fx.close?.(); }
