import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './fixture.mjs';

// Synthetic only: 10-day sprint day 1 practice, proof receipt, claim
// checks, 90-day reset and checklists all visible; nothing fetched.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'releases/study-sprint-previews');
await mkdir(output, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    const panel = page.locator('.study-sprint');
    await panel.waitFor({ state: 'attached' });
    const text = await panel.innerText();
    assert.match(text, /Study Sprint — 10 days, 7 topics/);
    assert.match(text, /does not transform a life/);
    assert.match(text, /Day 1: How persuasion works/);
    await panel.getByLabel('Your note for today').fill('Labelled an ad and rewrote its claim.');
    await panel.getByRole('button', { name: /Mark day done/ }).click();
    const after = await panel.innerText();
    assert.match(after, /1\/10 days proven/);
    assert.match(after, /Day 2: Working with AI tools/);
    // Full set reachable: plan, tools, reset, year questions, claim checks.
    for (const summary of [/Full 10-day plan/, /Practice tools/, /90-day reset/,
      /Year reset/, /Claim checks/]) {
      await panel.locator('summary', { hasText: summary }).click();
    }
    const full = await panel.innerText();
    assert.match(full, /Weekly proof/);
    assert.match(full, /Engagement bait/);
    assert.match(full, /50 things, by area/);
    await panel.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, name + '-study-sprint.png') });
    await fx.closeContext(context);
  }
  console.log('study-sprint QA ok; problems:', fx.problems?.length ?? 'n/a');
} finally { await fx.close?.(); }
