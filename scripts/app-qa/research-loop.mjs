import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './fixture.mjs';

// Synthetic only: off by default, caps required, manual record,
// evolve-next draft, budget cap stops without claiming external spend.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'releases/research-loop-previews');
await mkdir(output, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    const panel = page.locator('.research-loop-panel');
    await panel.waitFor({ state: 'attached' });
    await panel.locator('summary').click();
    const banner = await panel.locator('.research-loop-limits').innerText();
    assert.match(banner, /Off by default/);
    assert.match(banner, /does not run experiments/);
    // Recording before turning on must refuse.
    await panel.getByLabel('Hypothesis', { exact: true }).fill('Synthetic hypothesis one');
    await panel.getByLabel(/Experiment plan/).fill('Synthetic plan, run by hand');
    await panel.getByLabel(/Score you measured/).fill('40');
    await panel.getByLabel(/Reported cost in budget units/).fill('10');
    await panel.getByRole('button', { name: /Record iteration/ }).click();
    let out = await panel.locator('.research-loop-output').innerText();
    assert.match(out, /off\/stopped \(off\)/);
    assert.match(out, /No iterations recorded/);
    // Turn on with caps, record two rising iterations, evolve.
    await panel.getByLabel(/Iteration cap/).fill('3');
    await panel.getByLabel(/Budget cap/).fill('25');
    await panel.getByRole('button', { name: /Turn on with these caps/ }).click();
    await panel.getByLabel(/Score you measured/).fill('');
    await panel.getByRole('button', { name: /Record iteration/ }).click();
    assert.match(await panel.locator('.research-loop-output').innerText(), /No iterations recorded/);
    const fake = 'sk-' + 'Z'.repeat(30);
    await panel.getByLabel('Hypothesis', { exact: true }).fill(fake);
    await panel.getByLabel(/Score you measured/).fill('0');
    await panel.getByRole('button', { name: /Record iteration/ }).click();
    assert.equal(await panel.getByLabel('Hypothesis', { exact: true }).inputValue(), '');
    assert.ok(!(await panel.locator('.research-loop-output').innerText()).includes(fake));
    await panel.getByLabel('Hypothesis', { exact: true }).fill('Synthetic hypothesis one');
    await panel.getByRole('button', { name: /Record iteration/ }).click();
    assert.match(await panel.locator('.research-loop-output').innerText(), /score 0/);
    await panel.getByLabel('Hypothesis', { exact: true }).fill('Synthetic hypothesis two');
    await panel.getByLabel(/Score you measured/).fill('65');
    await panel.getByLabel(/Reported cost in budget units/).fill('10');
    await panel.getByRole('button', { name: /Record iteration/ }).click();
    out = await panel.locator('.research-loop-output').innerText();
    assert.match(out, /Reported cost recorded: 20 units · remaining record allowance 5/);
    assert.match(out, /Best: iteration 2, score 65/);
    assert.match(out, /Evolve next \(keep\)/);
    assert.match(out, /No experiment was executed by AnF/);
    await panel.getByRole('button', { name: /Evolve next/ }).click();
    const draft = await panel.getByLabel('Hypothesis', { exact: true }).inputValue();
    assert.match(draft, /keeping this direction/);
    // A reported 10-unit cost would pass the 25 cap: stops; external spend unknown.
    await panel.getByLabel(/Score you measured/).fill('0');
    await panel.getByLabel(/Reported cost in budget units/).fill('10');
    await panel.getByRole('button', { name: /Record iteration/ }).click();
    out = await panel.locator('.research-loop-output').innerText();
    assert.match(out, /off\/stopped \(budget-cap\)/);
    assert.match(out, /Iterations recorded: 2/);
    await panel.getByLabel(/Iteration cap/).fill('2');
    await panel.getByLabel(/Budget cap/).fill('20');
    await panel.getByRole('button', { name: /Turn on with these caps/ }).click();
    assert.match(await panel.locator('.research-loop-output').innerText(), /off\/stopped \(budget-cap\)/);
    assert.match(await panel.locator('[role=status]').innerText(), /Previous caps and trace unchanged/);
    await panel.locator('.research-loop-output').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, name + '-research-loop.png') });
    await fx.closeContext(context);
  }
  console.log('research-loop QA ok; problems:', fx.problems?.length ?? 'n/a');
} finally { await fx.close?.(); }
