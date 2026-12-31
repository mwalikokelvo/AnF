import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './fixture.mjs';

// Synthetic only: live line forms, lines commit by source, meter runs,
// receipt previews with honesty lines. No microphone, nothing sent.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'releases/session-receipt-previews');
await mkdir(output, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    const panel = page.locator('.session-receipt-panel');
    await panel.waitFor({ state: 'attached' });
    await panel.scrollIntoViewIfNeeded();
    await panel.locator('summary').click();
    await panel.getByRole('button', { name: 'Start listening meter' }).click();
    await panel.getByLabel('Transcript line').fill('draft an email to Andrew');
    let text = await panel.innerText();
    assert.match(text, /Live line \(not kept until you add it\): draft an email/);
    assert.match(text, /Usage meter:/);
    assert.match(text, /not a provider cap/);
    await panel.getByLabel('Line source').selectOption('voice');
    await panel.getByRole('button', { name: 'Add line' }).click();
    await panel.getByLabel('Transcript line').fill('Correction: make the subject Skydive');
    await panel.getByLabel('Line source').selectOption('typed');
    await panel.getByRole('button', { name: 'Add line' }).click();
    await panel.getByRole('button', { name: 'Stop listening meter' }).click();
    await panel.getByRole('button', { name: 'Preview receipt' }).click();
    text = await panel.innerText();
    assert.match(text, /SESSION RECEIPT — local only/);
    assert.match(text, /\(voice\) draft an email to Andrew/);
    assert.match(text, /1 correction\(s\)/);
    assert.match(text, /opened no microphone/);
    assert.match(text, /extractive — no model ran/);
    await panel.screenshot({ path: path.join(output, name + '-session-receipt.png') });
    await fx.closeContext(context);
  }
  console.log('session-receipt QA ok; problems:', fx.problems?.length ?? 'n/a');
} finally { await fx.close?.(); }
