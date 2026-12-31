import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {start} from './fixture.mjs';
// Synthetic only: Key Shield panel — register, countdown, refusal, DEMO fake
// journey, redacted audit. No real key, no network send (preview + mock demo).
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = process.env.SHOT_DIR || path.join(root, 'releases/key-shield-previews');
await mkdir(output, {recursive: true});
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const {context, page} = await fx.open({width, height});
    const panel = page.locator('.stranded-tools-panel');
    await panel.waitFor({state: 'attached'});
    await panel.locator('summary').click();
    await panel.getByLabel('Placeholder name').fill('weather');
    await panel.getByLabel('Approved host').fill('api.example.com');
    await panel.getByLabel('Header name').fill('Authorization');
    await panel.getByLabel('Secret value (memory only)').fill('qa-fake-secret-value');
    await panel.getByLabel(/Lifetime in minutes/).fill('15');
    await panel.getByRole('button', {name: 'Register placeholder'}).click();
    let text = await panel.innerText();
    assert.match(text, /Key Shield — the agent moves a key it never sees/);
    assert.match(text, /\{\{secret:weather\}\} → api\.example\.com \(Authorization\) · auto-deletes in 1[45]:\d\d/);
    assert.match(text, /OS keychain is not wired/);
    assert.doesNotMatch(text, /qa-fake-secret-value/);
    await panel.getByLabel('Request URL').fill('https://evil.example.com/v1');
    await panel.getByLabel('Header value with placeholder').fill('Bearer {{secret:weather}}');
    await panel.getByRole('button', {name: 'Preview (redacted)'}).click();
    text = await panel.innerText();
    assert.match(text, /Refused/); assert.doesNotMatch(text, /qa-fake-secret-value/);
    await panel.getByRole('button', {name: 'Run DEMO (fake key)'}).click();
    await panel.getByText(/DEMO finished/).waitFor({timeout: 15000});
    text = await panel.innerText();
    assert.match(text, /DEMO transfer \(fake key/);
    assert.match(text, /\{\{secret:demo\}\}/);
    assert.match(text, /auto-deleted \(demo\)/);
    assert.doesNotMatch(text, /demo-fake-not-a-real-key/);
    assert.doesNotMatch(text, /qa-fake-secret-value/);
    const section = panel.locator('section', {hasText: 'Key Shield'});
    await section.scrollIntoViewIfNeeded();
    await page.screenshot({path: path.join(output, name + '-key-shield.png')});
    await fx.closeContext(context);
    console.log(name, 'key-shield QA ok');
  }
} finally { await fx.close?.(); }
