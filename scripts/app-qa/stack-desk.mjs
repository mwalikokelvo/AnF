import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {start} from './fixture.mjs';
// Synthetic harness only (labelled as such in reports): Stack Desk
// journey — house-rule picker, cost math, catalogue, consolidation
// plan. No network, no accounts created.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = process.env.SHOT_DIR || path.join(root, 'releases/stack-desk-previews');
await mkdir(output, {recursive: true});
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const {context, page} = await fx.open({width, height});
    const panel = page.locator('.stack-desk-panel');
    await panel.waitFor({state: 'attached'});
    let text = await panel.innerText();
    assert.match(text, /Stack Desk/);
    assert.match(text, /PASS Cloudflare Pages\/Workers/);
    assert.match(text, /blocked Google Analytics/);
    assert.match(text, /blocked Supabase/);
    assert.match(text, /"r2": 0\.6/);
    // Local-first narrows logins to Better Auth only passing.
    await panel.getByLabel('Local-first').check();
    text = await panel.innerText();
    assert.match(text, /PASS Better Auth/);
    assert.match(text, /blocked Clerk/);
    await panel.getByLabel('Local-first').uncheck();
    // Egress-heavy cost: S3 bill grows, R2 stays zero-egress.
    await panel.getByLabel('Egress GB/mo').fill('1100');
    await panel.getByLabel('Stored GB').fill('10');
    text = await panel.innerText();
    assert.match(text, /"s3": 90\.23/);
    const summaries = panel.locator('details > summary');
    for (let i = 0; i < await summaries.count(); i++) await summaries.nth(i).click();
    text = await panel.innerText();
    assert.match(text, /Catalogue — 24 picks/);
    assert.match(text, /consolidation plan/);
    await panel.scrollIntoViewIfNeeded();
    await page.screenshot({path: path.join(output, name + '-stack-desk.png')});
    await fx.closeContext(context);
    console.log(name, 'stack-desk QA ok');
  }
} finally { await fx.close?.(); }
