import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './fixture.mjs';

// Synthetic only: quick note saves to today's log through the fixture
// store and the dialog closes only after the exact-draft readback
// matches; the dialog limit is the daily-log limit (8,000).
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'releases/notes-honesty-previews');
await mkdir(output, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    await page.getByRole('button', { name: '+ Quick note' }).click();
    const dialog = page.locator('dialog.capture-dialog');
    await dialog.waitFor({ state: 'visible' });
    const text = dialog.getByLabel('Quick note text');
    assert.equal(await text.getAttribute('maxlength'), '8000');
    await text.fill('jan3 note test');
    await page.screenshot({ path: path.join(output, `${name}-quick-note.png`) });
    await dialog.getByRole('button', { name: /Save to today/ }).click();
    await dialog.waitFor({ state: 'hidden' });
    assert.equal(await text.inputValue(), '');
    await fx.closeContext(context);
  }
  assert.deepEqual(fx.problems, []);
  console.log('notes-honesty QA ok');
} finally {
  await fx.close();
}
