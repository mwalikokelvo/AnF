import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './fixture.mjs';

// Synthetic only: load the 14-bot demo roster, check verdicts, prove a
// secret field in a paste never reaches the output.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'releases/fleet-health-previews');
await mkdir(output, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    const panel = page.locator('.fleet-health-panel');
    await panel.waitFor({ state: 'attached' });
    await panel.locator('summary').click();
    assert.match(await panel.locator('.fleet-health-limits').innerText(),
      /Snapshot only/);
    await panel.getByRole('button', { name: /synthetic 14-bot/ }).click();
    let out = await panel.locator('.fleet-health-output').innerText();
    assert.match(out, /10\/14 healthy/);
    assert.match(out, /Archivist · stale-path/);
    assert.match(out, /Scheduler · wrong-tz/);
    assert.match(out, /Newcomer · no-ACK/);
    assert.match(out, /Omnibus · oversized-prompt/);
    // A paste carrying a secret field: verdict renders, secret does not.
    await panel.getByLabel('Bot roster JSON').fill(JSON.stringify([{
      name: 'Master', model: 'auto:mausbot', workspacePath: 'bots/master',
      promptChars: 100, skillsCount: 0, briefAck: true, appsLocked: true,
      routine: { cron: '48 6 * * *', tz: 'America/Chicago',
        nextRun: new Date(Date.now() + 3600_000).toISOString() },
      lastRunStatus: 'completed', apiKey: 'sk-qa-secret',
    }]));
    await panel.getByRole('button', { name: /Check fleet health/ }).click();
    out = await panel.locator('.fleet-health-output').innerText();
    assert.match(out, /1\/1 healthy/);
    assert.equal(out.includes('sk-qa-secret'), false);
    // Restore the full demo for the screenshot.
    await panel.getByRole('button', { name: /synthetic 14-bot/ }).click();
    await panel.locator('.fleet-health-output').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, name + '-fleet-health.png') });
    await fx.closeContext(context);
  }
  console.log('fleet-health QA ok; problems:', fx.problems?.length ?? 'n/a');
} finally { await fx.close?.(); }
