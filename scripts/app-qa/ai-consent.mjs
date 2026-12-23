import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './fixture.mjs';

// Synthetic only: off by default, consent scope recorded, reserve up
// front, >3x settle pauses for a human decision, nothing sent.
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
    // Reserve before consent must refuse.
    await panel.getByRole('button', { name: /reserve a 40c job/ }).click();
    let out = await panel.locator('.ai-consent-output').innerText();
    assert.match(out, /off \(default\)/);
    assert.match(out, /Consent scope: none recorded/);
    // Consent to before-my-place scope, reserve, then overrun-settle.
    await panel.getByLabel(/What AI help may see/).selectOption('before-my-place');
    await panel.getByRole('button', { name: /Turn on with this scope/ }).click();
    await panel.getByRole('button', { name: /reserve a 40c job/ }).click();
    out = await panel.locator('.ai-consent-output').innerText();
    assert.match(out, /reserved 40c · remaining 60c/);
    await panel.getByRole('button', { name: /settle at 150c/ }).click();
    out = await panel.locator('.ai-consent-output').innerText();
    assert.match(out, /paused: overrun-needs-decision/);
    assert.match(out, /no provider was called/);
    await panel.locator('.ai-consent-output').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, name + '-ai-consent.png') });
    await fx.closeContext(context);
  }
  console.log('ai-consent QA ok; problems:', fx.problems?.length ?? 'n/a');
} finally { await fx.close?.(); }
