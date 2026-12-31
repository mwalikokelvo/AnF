import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './fixture.mjs';

// Synthetic only: consent refusal first, then a told-the-room session with
// a question line, visible typed/pasted-ready banner, suggestion cards, pause refusal.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = process.env.QA_OUTPUT || path.join(root, 'releases/meeting-copilot-previews');
await mkdir(output, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    const panel = page.locator('.meeting-copilot-panel');
    await panel.waitFor({ state: 'attached' });
    await panel.locator('summary').click();
    // No consent, nobody told: start must refuse and stay Off.
    await panel.getByRole('button', { name: /Start \(visible/ }).click();
    assert.match(await panel.locator('.copilot-banner').innerText(), /Off/);
    assert.match(await panel.innerText(), /Consent not confirmed/);
    await panel.getByLabel('I consent to local transcription').check();
    await panel.getByLabel('Everyone in the meeting has been told').check();
    await panel.getByLabel('My goal for this meeting').fill('agree the plan');
    await panel.getByRole('button', { name: /Start \(visible/ }).click();
    assert.match(await panel.locator('.copilot-banner').innerText(), /Ready for typed\/pasted lines/);
    await panel.getByLabel('Speaker name').fill('Ana');
    await panel.getByLabel('Transcript line').fill('When will the report be ready?');
    await panel.getByRole('button', { name: /Add line/ }).click();
    assert.match(await panel.locator('.copilot-cards').innerText(), /Buy time honestly/);
    await panel.getByRole('button', { name: 'Pause', exact: true }).click();
    assert.match(await panel.locator('.copilot-banner').innerText(), /Paused/);
    await panel.getByLabel('Transcript line').fill('aside that must not be kept');
    await panel.getByRole('button', { name: /Add line/ }).click();
    assert.ok(!(await panel.innerText()).includes('aside that must not be kept\nAna'), 'paused line refused');
    assert.match(await panel.innerText(), /refused, nothing kept/);
    await panel.getByRole('button', { name: 'Resume', exact: true }).click();
    assert.match(await panel.locator('.copilot-banner').innerText(), /Ready for typed\/pasted lines/);
    await panel.locator('.copilot-banner').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, name + '-meeting-copilot.png') });
    await fx.closeContext(context);
  }
  console.log('meeting-copilot QA ok; problems:', fx.problems?.length ?? 'n/a');
} finally { await fx.close?.(); }
