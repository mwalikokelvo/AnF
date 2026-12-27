import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './fixture.mjs';

// Synthetic only: plan in the open, correct mid-flight, risky steps
// pause, safe steps run, receipt saves. No mail is sent, nothing deleted.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'releases/live-loop-previews');
await mkdir(output, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    const panel = page.locator('.live-loop-panel');
    await panel.waitFor({ state: 'attached' });
    await panel.scrollIntoViewIfNeeded();
    await panel.getByLabel('Current item this refers to').fill('Crit review');
    await panel.getByLabel('What do you want done?')
      .fill('Draft an email to Andrew and move this to tomorrow and delete this');
    await panel.getByRole('button', { name: 'Plan it' }).click();
    let text = await panel.innerText();
    assert.match(text, /Draft message/);
    assert.match(text, /Move to tomorrow/);
    assert.match(text, /needs approval/);
    assert.match(text, /Nothing has run yet/);
    await panel.getByLabel('Correction').fill('make the subject Skydive');
    await panel.getByRole('button', { name: 'Apply correction' }).click();
    text = await panel.innerText();
    assert.match(text, /Subject: Skydive/);
    await panel.getByRole('button', { name: 'Run safe steps' }).click();
    text = await panel.innerText();
    assert.match(text, /\[recorded\] Draft message/);
    assert.match(text, /\[recorded\] Move to tomorrow/);
    assert.match(text, /recorded as proposal \(not executed\)/);
    assert.match(text, /\[paused\] Delete item/);
    assert.match(text, /risky step\(s\) paused/);
    assert.doesNotMatch(text, /\[done\]/);
    await panel.screenshot({ path: path.join(output, name + '-live-loop.png') });
    await fx.closeContext(context);
  }
  console.log('live-loop QA ok; problems:', fx.problems?.length ?? 'n/a');
} finally { await fx.close?.(); }
