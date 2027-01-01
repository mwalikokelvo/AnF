import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './fixture.mjs';

// Synthetic only: voice-command deck, homograph guard, paste hygiene.
// Browser fixture, not the installed app; device UNVERIFIED.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'proof-pack');
await mkdir(output, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    const panel = page.locator('.presentation-panel');
    await panel.waitFor({ state: 'attached' });
    await page.evaluate(() => {
      let el = document.querySelector('.presentation-panel');
      while (el) { if (el.tagName === 'DETAILS') el.open = true; el = el.parentElement; }
    });
    const add = async (ref, en, es, vName, vText) => {
      await panel.getByLabel('Slide reference').fill(ref);
      await panel.getByLabel('English text').fill(en);
      await panel.getByLabel('Spanish text').fill(es);
      await panel.getByLabel(/Translation name/).fill(vName);
      await panel.getByLabel(/Translation text/).fill(vText);
      await panel.getByRole('button', { name: 'Add slide' }).click();
    };
    await add('Genesis 1:2', 'The earth was formless.', 'La tierra estaba desordenada.', 'KJV', 'And the earth was without form.');
    await add('Genesis 1:5', 'God called the light Day.', 'Dios llamó a la luz Día.', 'KJV', 'And God called the light Day.');
    const audience = panel.locator('[aria-label="Audience surface"]');
    assert.match(await audience.innerText(), /La tierra estaba desordenada/);
    const command = async (spoken) => {
      await panel.getByLabel(/Voice command/).fill(spoken);
      await panel.getByRole('button', { name: 'Run command' }).click();
    };
    await command('Genesis 1 verse 5');
    assert.match(await audience.innerText(), /Genesis 1:5/);
    await command('give me the KJV translation');
    assert.match(await audience.innerText(), /And God called the light Day/);
    await command('banana hammock');
    assert.match(await panel.innerText(), /Not understood/);
    assert.match(await audience.innerText(), /Genesis 1:5/); // fail safe
    await command('go back');
    assert.match(await audience.innerText(), /Genesis 1:2/);
    // Homograph guard: Cyrillic а in the host.
    await panel.getByLabel('Link to check').fill('https://am\u0430zon.com/login');
    await panel.getByRole('button', { name: 'Check link' }).click();
    assert.match(await panel.innerText(), /Warning — do not open yet/);
    await panel.getByLabel('Link to check').fill('https://www.amazon.com/dp/example');
    await panel.getByRole('button', { name: 'Check link' }).click();
    assert.match(await panel.innerText(), /No lookalike signals/);
    // Paste hygiene: 3 hidden characters.
    await panel.getByLabel('Text to clean').fill('Hel\u200Blo\u202E world\uFEFF');
    await panel.getByRole('button', { name: 'Strip invisible characters' }).click();
    assert.match(await panel.innerText(), /Removed 3 invisible/);
    assert.equal(await panel.getByLabel('Cleaned text').inputValue(), 'Hello world');
    await panel.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, `anf-presentation-${name}.png`) });
    await fx.closeContext(context);
  }
  assert.equal(fx.problems?.length ?? 0, 0, JSON.stringify(fx.problems));
  console.log('presentation-guard QA ok; problems: 0');
} finally { await fx.close?.(); }
