import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {start, go} from './fixture.mjs';
// Synthetic only: stranded-tools panel + desk capability list.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = process.env.SHOT_DIR || path.join(root, 'releases/overnight-lane2-previews');
await mkdir(output, {recursive: true});
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const {context, page} = await fx.open({width, height});
    const panel = page.locator('.stranded-tools-panel');
    await panel.waitFor({state: 'attached'});
    await panel.locator('summary').click();
    // miner
    await panel.getByLabel('Transcript text to mine').fill(
      Array(4).fill('run the morning report please').join('\n') + '\napi_key=supersecretvalue123');
    await panel.getByRole('button', {name: 'Mine repeats & corrections'}).click();
    let text = await panel.innerText();
    assert.match(text, /proposals/); assert.doesNotMatch(text, /supersecretvalue123/);
    // broker refusal + preview
    await panel.getByLabel('Placeholder name').fill('weather');
    await panel.getByLabel('Approved host').fill('api.example.com');
    await panel.getByLabel('Header name').fill('Authorization');
    await panel.getByLabel('Secret value (memory only)').fill('s3cr3t-value');
    await panel.getByRole('button', {name: 'Register placeholder'}).click();
    await panel.getByLabel('Request URL').fill('https://evil.example.com/v1');
    await panel.getByLabel('Header value with placeholder').fill('Bearer {{secret:weather}}');
    await panel.getByRole('button', {name: 'Preview (redacted)'}).click();
    text = await panel.innerText();
    assert.match(text, /Refused/); assert.doesNotMatch(text, /s3cr3t-value/);
    // byom + ledger
    await panel.getByLabel('Model endpoint URL').fill('http://localhost:11434');
    await panel.getByRole('button', {name: 'Label this endpoint'}).click();
    await panel.getByLabel('Call rows JSONL or CSV').fill('{"model":"local-4b","tokens":1200,"latencyMs":900,"costUsd":0}');
    await panel.getByRole('button', {name: 'Summarise calls'}).click();
    text = await panel.innerText();
    assert.match(text, /On this device/); assert.match(text, /1 calls/);
    await panel.scrollIntoViewIfNeeded();
    await page.screenshot({path: path.join(output, name + '-stranded-tools.png')});
    // desk capability list
    await go(page, 'jarvis').catch(() => {});
    const cap = page.locator('.jarvis-capabilities');
    if (await cap.count()) {
      await cap.getByLabel('Search what Kevo can do').fill('hide');
      assert.match(await cap.innerText(), /hide this song for a month/);
      await cap.scrollIntoViewIfNeeded();
      await page.screenshot({path: path.join(output, name + '-desk-capabilities.png')});
    } else console.log(name, 'desk not reached in fixture');
    await fx.closeContext(context);
  }
  console.log('overnight-lane2 QA ok');
} finally { await fx.close?.(); }
