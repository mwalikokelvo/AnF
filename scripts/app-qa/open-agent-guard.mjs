import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './fixture.mjs';

// Settings > Advanced > Open local brain + caged hands: honest Cascade-3
// fit refusal on 8 GB, claim provenance, and the five-control guard walk
// end to end (tamper refused, drop reconciled, completion evidence-gated).
// Browser fixture only: synthetic screen, nothing clicks or downloads.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'releases/open-agent-previews');
await mkdir(output, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    await page.goto(page.url().replace('workspace.html', 'settings.html#advanced'));
    const section = page.locator('.open-agent-section');
    await section.waitFor({ state: 'attached' });
    await section.scrollIntoViewIfNeeded();
    const out = section.locator('.open-agent-output');
    // Fit check at the default 8 GB: blocked, claim unverified.
    await section.getByRole('button', { name: /Check fit/ }).click();
    assert.match(await out.innerText(), /Fit: BLOCKED/);
    assert.match(await out.innerText(), /unverified/);
    assert.match(await out.innerText(), /trust-remote-code/);
    // Guard walk with a tamper attempt and a dropped connection.
    await section.getByRole('button', { name: /Observe screen/ }).click();
    await section.getByRole('button', { name: /Propose click/ }).click();
    await section.getByRole('button', { name: /Approve exact call/ }).click();
    await section.getByRole('button', { name: /changing the click/ }).click();
    assert.match(await out.innerText(), /Refused as designed/);
    await section.getByRole('button', { name: /Dispatch approved call/ }).click();
    assert.match(await out.innerText(), /Dispatched step-1/);
    // Completion before evidence must refuse.
    await section.getByRole('button', { name: /Assess completion/ }).click();
    assert.match(await out.innerText(), /Not complete/);
    await section.getByRole('button', { name: /dropped connection/ }).click();
    assert.match(await out.innerText(), /UNCERTAIN/);
    await section.getByRole('button', { name: /Re-observe and reconcile/ }).click();
    assert.match(await out.innerText(), /Reconciled/);
    await section.getByRole('button', { name: /Assess completion/ }).click();
    assert.match(await out.innerText(), /Complete: All 1 requirement/);
    await section.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, name + '-open-agent.png') });
    await fx.closeContext(context);
  }
  console.log('open-agent-guard QA ok; problems:', fx.problems?.length ?? 'n/a');
  if (fx.problems?.length) { console.log(fx.problems); process.exitCode = 1; }
} finally { await fx.close?.(); }
