import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './fixture.mjs';

// Screen context: off by default with a visible indicator, synthetic
// fixture grounding + mention + recipe journeys, one-tap stop state.
// No real capture is granted in QA; the fixture is labelled in-frame.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'releases/screen-context-previews');
await mkdir(output, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    const panel = page.locator('.screen-context-panel');
    await panel.waitFor({ state: 'attached' });
    await panel.locator('summary').click();
    const pill = panel.locator('.screen-context-pill');
    await pill.waitFor({ state: 'visible' });
    assert.match(await pill.innerText(), /Screen: off/);
    // Synthetic fixture: annotated overlay with known coordinates.
    await panel.getByRole('button', { name: /Try synthetic fixture/ }).click();
    await panel.getByRole('button', { name: /Marked element Export/ }).waitFor();
    await panel.getByLabel(/Element to find/).fill('Export');
    await panel.getByRole('button', { name: 'Find', exact: true }).click();
    let receipt = await panel.locator('.screen-context-receipt').innerText();
    assert.match(receipt, /x=40, y=40, 140×44/);
    assert.match(receipt, /Latency:/);
    // Mention memory: "this" resolves to the found element.
    await panel.getByLabel(/Ask about this/).fill('what is this?');
    await panel.getByRole('button', { name: 'Ask', exact: true }).click();
    receipt = await panel.locator('.screen-context-receipt').innerText();
    assert.match(receipt, /Export/);
    // Recipe fixture -> ingredient list via OCR-fallback path.
    await panel.getByRole('button', { name: /Recipe fixture/ }).click();
    receipt = await panel.locator('.screen-context-receipt').innerText();
    assert.match(receipt, /200 g dark chocolate/);
    assert.match(receipt, /not stored/);
    // Excluded targeting refuses before any picker.
    await panel.getByLabel(/Target app/).fill('My Bank');
    await panel.getByRole('button', { name: /Start — pick/ }).click();
    assert.match(await panel.locator('.screen-context-status').innerText(), /excluded/);
    assert.match(await pill.innerText(), /excluded app/);
    await panel.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, name + '-screen-context.png') });
    await fx.closeContext(context);
  }
  console.log('screen-context QA ok; problems:', fx.problems?.length ?? 'n/a');
} finally { await fx.close?.(); }
