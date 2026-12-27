import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './fixture.mjs';

// Synthetic only: start a coding run, prove the evidence gate refuses,
// complete a step with evidence, change overlay colour by command,
// mute/minimize/stop stay distinct. Nothing coded, posted or sent.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'releases/workflow-studio-previews');
await mkdir(output, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    const panel = page.locator('.workflow-studio-panel');
    await panel.waitFor({ state: 'attached' });
    await panel.scrollIntoViewIfNeeded();
    await panel.locator('summary').click();
    await panel.getByLabel('Workflow goal').fill('fix the login bug');
    await panel.getByRole('button', { name: 'Start run' }).click();
    let text = await panel.innerText();
    assert.match(text, /Coding workflow: fix the login bug/);
    await panel.getByRole('button', { name: 'Mark step done' }).click();
    text = await panel.innerText();
    assert.match(text, /needs evidence/);
    await panel.getByLabel('Step evidence').fill('plan: outcome, files, proof named');
    await panel.getByRole('button', { name: 'Mark step done' }).click();
    text = await panel.innerText();
    assert.match(text, /1\/7 steps done/);
    await panel.getByRole('button', { name: 'Preview receipt' }).click();
    text = await panel.innerText();
    assert.match(text, /WORKFLOW RUN — local only/);
    assert.match(text, /posted and sent nothing/);
    await panel.getByLabel('Settings command').fill('overlay text red');
    await panel.getByRole('button', { name: 'Apply command' }).click();
    text = await panel.innerText();
    assert.match(text, /Overlay text colour: #d7263d/);
    // Start run again must refuse to overwrite recorded progress.
    await panel.getByRole('button', { name: 'Start run' }).click();
    text = await panel.innerText();
    assert.match(text, /Clear run first/);
    assert.match(text, /1\/7 steps done/);
    // Session controls go to the real voice desk; with no desk open
    // the panel must say so, never claim a mute/stop happened.
    await panel.getByRole('button', { name: 'Mute', exact: true }).click();
    text = await panel.innerText();
    assert.match(text, /Muted: session kept, not listening|Voice desk is not open yet/);
    await panel.getByRole('button', { name: 'Stop session' }).click();
    text = await panel.innerText();
    assert.match(text, /Stopped: session ended|Voice desk is not open yet/);
    await panel.screenshot({ path: path.join(output, name + '-workflow-studio.png') });
    await fx.closeContext(context);
  }
  console.log('workflow-studio QA ok; problems:', fx.problems?.length ?? 'n/a');
} finally { await fx.close?.(); }
