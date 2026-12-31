import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {start} from './fixture.mjs';
// Synthetic harness only (labelled as such in reports): Outreach
// Desk journey — cost-before-search refusal, pipeline order,
// approval gate, opt-out honouring. The desk sends nothing.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = process.env.SHOT_DIR ||
  path.join(root, 'releases/outreach-desk-previews');
await mkdir(output, {recursive: true});
const fx = await start();
try {
  for (const [name, width, height] of
       [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const {context, page} = await fx.open({width, height});
    const panel = page.locator('.outreach-desk-panel');
    await panel.waitFor({state: 'attached'});
    let text = await panel.innerText();
    assert.match(text, /Outreach Desk/);
    assert.match(text, /sends nothing/);
    const summaries = panel.locator('details > summary');
    for (let i = 0; i < await summaries.count(); i++)
      await summaries.nth(i).click();
    // Paid search without cost confirmation is refused.
    await panel.getByLabel('Company').fill('Acme Clinics');
    await panel.getByLabel('Contact email (lawfully held)')
      .fill('ops@acme.example');
    await panel.getByLabel(
      'Estimated search cost (shown before search)').fill('12');
    await panel.getByRole('button', {name: 'Add lead (find)'}).click();
    text = await panel.innerText();
    assert.match(text, /cost shown before search/);
    await panel.getByLabel('I saw the cost and confirm this search')
      .check();
    await panel.getByRole('button', {name: 'Add lead (find)'}).click();
    text = await panel.innerText();
    assert.match(text, /Acme Clinics — found/);
    assert.match(text, /USD 12/);
    // Send mark before approval is refused.
    await panel.getByRole('button',
      {name: 'Mark sent by me (outside AnF)'}).click();
    text = await panel.innerText();
    assert.match(text, /needs stage approved/);
    // Walk the pipeline to a lint-clean personal draft.
    await panel.getByLabel('Signal (what changed there)')
      .fill('opened a second branch in March');
    await panel.getByRole('button', {name: 'Record signal'}).click();
    await panel.getByLabel('Decision-maker (name, role)')
      .fill('Wanjiku, Operations Lead');
    await panel.getByLabel('Lawful basis (your words)')
      .fill('B2B legitimate interest, one note, opt-out given');
    await panel.getByRole('button',
      {name: 'Record decision-maker'}).click();
    await panel.getByLabel('Sender identity').fill('A. Sender');
    // Over-long draft refused before the stage advances (no trap).
    await panel.getByLabel('Your offer line').fill('x'.repeat(1300));
    await panel.getByRole('button',
      {name: 'Build personal draft'}).click();
    text = await panel.innerText();
    assert.match(text, /draft not built/);
    assert.match(text, /1200/);
    assert.match(text, /Acme Clinics — decision_maker/);
    await panel.getByLabel('Your offer line')
      .fill('We help clinics fill weekday appointment gaps.');
    await panel.getByRole('button',
      {name: 'Build personal draft'}).click();
    text = await panel.innerText();
    assert.match(text, /second branch/);
    assert.match(text, /draft lint: clean/);
    // Unapproved draft can be rebuilt with a better offer line.
    await panel.getByLabel('Your offer line')
      .fill('We fill weekday appointment gaps for clinics.');
    await panel.getByRole('button',
      {name: 'Build personal draft'}).click();
    text = await panel.innerText();
    assert.match(text, /fill weekday appointment gaps for clinics/);
    assert.match(text, /Acme Clinics — drafted/);
    await panel.getByRole('button',
      {name: 'Submit for approval'}).click();
    await panel.getByLabel('Approver (human, by name)')
      .fill('the user');
    await panel.getByRole('button',
      {name: 'Approve (human)'}).click();
    text = await panel.innerText();
    assert.match(text, /approved by: the user/);
    // Opt-out after approval still stops the lead.
    await panel.getByLabel('Opt-out email or domain')
      .fill('ops@acme.example');
    await panel.getByRole('button',
      {name: 'Add opt-out (honoured now)'}).click();
    text = await panel.innerText();
    assert.match(text, /Acme Clinics — opted_out/);
    // Save failure: opt-out honoured in-session, warning shown,
    // retry persists it (never silently discarded).
    await page.evaluate(() => {
      window.__odSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) {
        if (k === 'anf-outreach-desk-v1') throw new Error('quota');
        return window.__odSetItem.call(this, k, v);
      };
    });
    await panel.getByLabel('Opt-out email or domain')
      .fill('other.example');
    await panel.getByRole('button',
      {name: 'Add opt-out (honoured now)'}).click();
    text = await panel.innerText();
    assert.match(text, /session only/i);
    assert.match(text, /other\.example/);
    await page.evaluate(() => {
      Storage.prototype.setItem = window.__odSetItem;
    });
    await panel.getByRole('button', {name: 'Retry save'}).click();
    text = await panel.innerText();
    assert.doesNotMatch(text, /session only/i);
    assert.match(text, /Saved on this device/);
    await page.reload();
    await panel.waitFor({state: 'attached'});
    text = await panel.innerText();
    assert.match(text, /other\.example/);
    await panel.scrollIntoViewIfNeeded();
    await page.screenshot(
      {path: path.join(output, name + '-outreach-desk.png')});
    await fx.closeContext(context);
    console.log(name, 'outreach-desk QA ok');
  }
} finally { await fx.close?.(); }
