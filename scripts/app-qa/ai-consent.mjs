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
    // Consent to before-my-place scope and verify a denied cap edit is atomic.
    // Reserve twice, cancel oldest, and settle the remaining reachable job.
    await panel.getByLabel(/What AI help may see/).selectOption('before-my-place');
    await panel.getByRole('button', { name: /Turn on with this scope/ }).click();
    await panel.getByRole('button', { name: /reserve a 40c job/ }).click();
    out = await panel.locator('.ai-consent-output').innerText();
    assert.match(out, /reserved 40c · remaining 60c/);
    await panel.getByLabel(/What AI help may see/).selectOption('whole-document');
    await panel.getByLabel('Demo session cap in cents').fill('1');
    await panel.getByRole('button', { name: /Turn on with this scope/ }).click();
    assert.match(await panel.locator('.ai-consent-output').innerText(), /Demo session cap: 100c · spent 0c · reserved 40c/);
    await panel.getByRole('button', { name: /reserve a 40c job/ }).click();
    assert.match(await panel.locator('.ai-consent-output').innerText(), /reserved 80c · remaining 20c/);
    await panel.getByRole('button', { name: /Cancel oldest demo reservation/ }).click();
    assert.match(await panel.locator('.ai-consent-output').innerText(), /reserved 40c · remaining 60c/);
    await panel.getByRole('button', { name: /settle at 150c/ }).click();
    out = await panel.locator('.ai-consent-output').innerText();
    assert.match(out, /paused: overrun-needs-decision/);
    assert.match(out, /no provider was called/);
    await panel.getByRole('button', { name: /Resume after pause/ }).click();
    assert.match(await panel.locator('.ai-consent-output').innerText(), /paused: overrun-needs-decision/);
    await panel.locator('.ai-consent-output').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, name + '-ai-consent.png') });
    await fx.closeContext(context);
  }
  console.log('ai-consent QA ok; problems:', fx.problems?.length ?? 'n/a');
} finally { await fx.close?.(); }
