import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {start} from './fixture.mjs';
// Synthetic harness only (labelled as such in reports): Money Desk
// journey — planner, fee-drag exact figures, timing simulator,
// checklist, scam guard, catalogue. Education only, no advice, no
// network, no money moved.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = process.env.SHOT_DIR || path.join(root, 'releases/money-desk-previews');
await mkdir(output, {recursive: true});
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const {context, page} = await fx.open({width, height});
    const panel = page.locator('.money-desk-panel');
    await panel.waitFor({state: 'attached'});
    let text = await panel.innerText();
    assert.match(text, /Money Desk/);
    assert.match(text, /NOT financial advice/);
    const summaries = panel.locator('details > summary');
    for (let i = 0; i < await summaries.count(); i++) await summaries.nth(i).click();
    text = await panel.innerText();
    assert.match(text, /Total 100000/);
    assert.match(text, /614161/);
    assert.match(text, /914247/);
    assert.match(text, /112155/);
    assert.match(text, /Catalogue — 8 entries/);
    assert.match(text, /1,249 constituents/);
    // Planner reacts to user amounts and warns below bond minimum.
    await panel.getByLabel('Bonds amount KES').fill('10000');
    text = await panel.innerText();
    assert.match(text, /below the KES 50,000/);
    await panel.getByLabel('Bonds amount KES').fill('50000');
    // Fee-on-assets convention flips the exact figures.
    await panel.getByLabel('Fee-on-assets convention').check();
    text = await panel.innerText();
    assert.match(text, /581370/);
    await panel.getByLabel('Fee-on-assets convention').uncheck();
    // Scam guard: guaranteed + personal M-Pesa = STOP.
    await panel.getByLabel('Guaranteed returns promised').check();
    await panel.getByLabel('Send to personal M-Pesa').check();
    text = await panel.innerText();
    assert.match(text, /STOP — classic scam pattern/);
    // Checklist tick lands in the receipt.
    await panel.getByLabel('Start small').check();
    text = await panel.innerText();
    assert.match(text, /\[x\] Start small/);
    await panel.scrollIntoViewIfNeeded();
    await page.screenshot({path: path.join(output, name + '-money-desk.png')});
    await fx.closeContext(context);
    console.log(name, 'money-desk QA ok');
  }
} finally { await fx.close?.(); }
