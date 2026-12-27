import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './fixture.mjs';

// Synthetic only: queue a long task, run a step, watch the send step
// pause for review, approve it, and read the receipts. Checkpoints stay
// in the fixture install's storage; nothing is sent anywhere.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'releases/background-agent-previews');
await mkdir(output, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    const panel = page.locator('.background-agent-panel');
    await panel.waitFor({ state: 'attached' });
    await panel.locator('summary').click();
    await panel.getByLabel(/Background task title/).fill('Weekly summary');
    await panel.getByLabel(/Background task steps/)
      .fill('Gather sources\nDraft summary\nsend: summary to the list');
    await panel.getByRole('button', { name: /Queue background task/ }).click();
    let status = await panel.locator('.background-agent-status').innerText();
    assert.match(status, /1 background task/);
    await panel.getByRole('button', { name: /Run next step/ }).click();
    await panel.getByRole('button', { name: /Run next step/ }).click();
    // The send step must pause for review, never run on its own.
    await panel.getByRole('button', { name: /Run next step/ }).click();
    status = await panel.locator('.background-agent-status').innerText();
    assert.match(status, /1 awaiting review/);
    await panel.getByRole('button', { name: /Approve and run/ }).click();
    status = await panel.locator('.background-agent-status').innerText();
    assert.match(status, /1 done/);
    await panel.getByRole('button', { name: /Receipts/ }).click();
    const preview = await panel.locator('.background-agent-preview').innerText();
    assert.match(preview, /awaiting-review/);
    assert.match(preview, /review-approved/);
    await panel.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, name + '-background-agent.png') });
    await fx.closeContext(context);
  }
  console.log('background-agent QA ok; problems:', fx.problems?.length ?? 'n/a');
} finally { await fx.close?.(); }
