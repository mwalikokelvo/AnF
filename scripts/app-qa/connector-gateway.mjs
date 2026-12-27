import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { go, start } from './fixture.mjs';

// Synthetic only: default read-only ceiling blocks mail send; raising
// the grant + private opt-in still requires a tap to confirm a voice
// send. Nothing is sent anywhere.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'releases/connector-gateway-previews');
await mkdir(output, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    await go(page, 'home');
    const panel = page.locator('.connector-gateway-panel');
    await panel.waitFor({ state: 'attached' });
    await panel.scrollIntoViewIfNeeded();
    await panel.locator('summary').first().click();
    // Default grant: mail send blocked by read-only ceiling.
    await panel.getByRole('button', { name: /Check this plan/ }).click();
    let verdict = await panel.locator('.connector-gateway-verdict').innerText();
    assert.match(verdict, /Verdict: blocked/);
    // Raise mail ceiling to send + opt private data in (taps).
    await panel.getByLabel(/Mail.*grant ceiling/).selectOption('send');
    await panel.getByLabel(/Allow private data to Mail/).check();
    await panel.getByRole('button', { name: /Check this plan/ }).click();
    verdict = await panel.locator('.connector-gateway-verdict').innerText();
    assert.match(verdict, /Verdict: confirm/);
    assert.match(verdict, /voice alone never sends/);
    await panel.getByRole('button', { name: /Confirm with a tap/ }).click();
    verdict = await panel.locator('.connector-gateway-verdict').innerText();
    assert.match(verdict, /Confirmed by tap/);
    await panel.getByRole('button', { name: /Show my grants/ }).click();
    const preview = await panel.locator('.connector-gateway-preview').innerText();
    assert.match(preview, /Voice alone never sends or deletes/);
    await panel.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, name + '-connector-gateway.png') });
    await fx.closeContext(context);
  }
  console.log('connector-gateway QA ok; problems:', fx.problems?.length ?? 'n/a');
} finally { await fx.close?.(); }
