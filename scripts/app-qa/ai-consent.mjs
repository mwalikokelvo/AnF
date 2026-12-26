import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './fixture.mjs';

// Honest panel: off by default, not connected, no demo jobs or invented
// spend; consent scope recorded locally, health unknown, nothing sent.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'releases/ai-consent-previews');
await mkdir(output, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    const panel = page.locator('.ai-consent-panel');
    await panel.waitFor({ state: 'attached' });
    await panel.locator('summary').click();
    const banner = await panel.locator('.ai-consent-limits').innerText();
    assert.match(banner, /Off by default/);
    assert.match(banner, /No provider is connected/);
    // No demo reserve/settle buttons may exist.
    assert.equal(await panel.getByRole('button', { name: /reserve a 40c job/ }).count(), 0);
    assert.equal(await panel.getByRole('button', { name: /settle at 150c/ }).count(), 0);
    // Consent to before-my-place scope; spend stays a real zero.
    await panel.getByLabel(/What AI help may see/).selectOption('before-my-place');
    // Cap is not prefilled: turning on without typing one refuses.
    await panel.getByRole('button', { name: /Turn on with this scope/ }).click();
    await panel.getByText(/Type a monthly cap/).waitFor();
    await panel.getByLabel(/Monthly cap/).fill('100');
    await panel.getByRole('button', { name: /Turn on with this scope/ }).click();
    const out = await panel.locator('.ai-consent-output').innerText();
    assert.match(out, /spent 0c · reserved 0c/);
    assert.match(out, /no provider is connected, none was called/);
    assert.match(out, /\[unknown\] Provider reachable/);
    await panel.locator('.ai-consent-output').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, name + '-ai-consent.png') });
    await fx.closeContext(context);
  }
  console.log('ai-consent QA ok; problems:', fx.problems?.length ?? 'n/a');
} finally { await fx.close?.(); }
