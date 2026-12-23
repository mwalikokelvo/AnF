import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './fixture.mjs';

// Synthetic only: wins-first weekly review, compass sealed until fresh
// scores, goal tree check, work log from pasted local git output.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'releases/review-compass-previews');
await mkdir(output, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    await page.evaluate(() => {
      const now = new Date();
      const q = now.getFullYear() + '-Q' + (Math.floor(now.getMonth() / 3) + 1);
      const prev = q.endsWith('Q1') ? (now.getFullYear() - 1) + '-Q4' : q.slice(0, 6) + (Number(q.slice(6)) - 1);
      localStorage.setItem('anf-compass-by-quarter',
        JSON.stringify({ [prev]: { faith: 2, study: 2, health: 2, people: 2, work: 2, money: 2 } }));
    });
    await fx.reload(page);
    const panel = page.locator('.review-panel');
    await panel.waitFor({ state: 'attached' });
    await panel.locator('summary').click();
    // Anti-anchoring: last quarter's 2s are nowhere in the rendered panel.
    assert.ok(!(await panel.innerText()).includes('was 2/10'), 'previous scores sealed');
    await panel.getByLabel(/Wins this week/).fill('Shipped the wake ladder\nRead every morning');
    await panel.getByLabel('Misses', { exact: true }).fill('One late start');
    await panel.getByRole('button', { name: /Build weekly review/ }).click();
    const out = await panel.locator('.review-output').innerText();
    assert.ok(out.indexOf('Wins first') < out.indexOf('Misses'), 'wins lead');
    assert.ok(out.indexOf('Shipped the wake ladder') < out.indexOf('One late start'));
    for (const label of ['Faith & prayer', 'Study & reading', 'Health & rest', 'People & family', 'Work & building', 'Money'])
      await panel.getByLabel(label + ' score 1 to 10').fill('7');
    await panel.getByRole('button', { name: /Score fresh/ }).click();
    assert.match(await panel.locator('.review-output').innerText(), /was 2\/10, \+5/);
    await panel.getByLabel(/Goals, one per line/).fill(
      'annual 2027 | Grow in reading\nmonthly 2027-03 | Finish one book | Grow in reading\nweekly 2027-W10 | Read 20 pages | Finish one book');
    await panel.getByRole('button', { name: 'Check goal tree' }).click();
    assert.match(await panel.locator('.review-output').innerText(), /\[weekly 2027-W10\] Read 20 pages/);
    await panel.getByLabel('Repository label').fill('AnF');
    await panel.getByLabel(/Paste local git log/).fill(
      '2026-12-23 37055f99 feat(wake): wake ladder core (#485)\n2026-12-22 abc1234 fix: music queue (#484)');
    await panel.getByRole('button', { name: /Build work log/ }).click();
    assert.match(await panel.locator('.review-output').innerText(), /wake ladder core \(#485\)/);
    await panel.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, name + '-review-compass.png') });
    await fx.closeContext(context);
  }
  console.log('review-compass QA ok; problems:', fx.problems?.length ?? 'n/a');
} finally { await fx.close?.(); }
