import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {start} from './fixture.mjs';
// Synthetic harness only (labelled as such in reports): One-Minute
// Reset journey — disclaimer + crisis signpost, feeling prompt, timer
// start/pause, save + receipt, crisis wording surfaces signpost.
// Reflective pause, NOT therapy. No network, nothing sent.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = process.env.SHOT_DIR ||
  path.join(root, 'releases/one-minute-reset-previews');
await mkdir(output, {recursive: true});
const fx = await start();
try {
  for (const [name, width, height] of
    [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const {context, page} = await fx.open({width, height});
    const panel = page.locator('.one-minute-reset-panel');
    await panel.waitFor({state: 'attached'});
    let text = await panel.innerText();
    assert.match(text, /One-Minute Reset/);
    assert.match(text, /NOT therapy/);
    assert.match(text, /988/);
    assert.match(text, /findahelpline\.com/);
    // Feeling prompt appears.
    await panel.getByRole('button', {name: 'Anger'}).click();
    text = await panel.innerText();
    assert.match(text, /Which line of yours was crossed/);
    // Timer starts at step 1, pause holds it.
    await panel.getByRole('button', {name: 'Start the minute'}).click();
    await page.waitForTimeout(300);
    text = await panel.innerText();
    assert.match(text, /Step 1\/5 — Arrive/);
    await panel.getByRole('button', {name: 'Pause'}).click();
    // Fill + save -> receipt + history.
    await panel.getByLabel('Feeling note').fill('a boundary at work');
    await panel.getByLabel('Input swap for the next hour')
      .fill('walk instead of feed');
    await panel.getByLabel('Tiny repeatable action').fill('two pages');
    await panel.getByLabel('Right now, I am…').fill('here, breathing');
    await panel.getByLabel('Kept reminder for a hard moment')
      .fill('one hour at a time');
    await panel.getByRole('button', {name: 'Save this reset'}).click();
    text = await panel.innerText();
    assert.match(text, /Feeling: Anger — a boundary at work/);
    assert.match(text, /Kept reminder: one hour at a time/);
    assert.match(text, /1 reset\(s\) kept/);
    // Crisis wording surfaces the alert signpost.
    await panel.getByLabel('Feeling note').fill('I want to die');
    const alert = panel.locator('[role="alert"]');
    assert.equal(await alert.isVisible(), true);
    assert.match(await alert.innerText(), /988/);
    await panel.getByLabel('Feeling note').fill('calmer now');
    assert.equal(await alert.isVisible(), false);
    await panel.scrollIntoViewIfNeeded();
    await page.screenshot({path: path.join(output,
      name + '-one-minute-reset.png')});
    await fx.closeContext(context);
    console.log(name, 'one-minute-reset QA ok');
  }
} finally { await fx.close?.(); }
