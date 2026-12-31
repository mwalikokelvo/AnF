import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {start} from './fixture.mjs';

// Synthetic only: calm toggles remove sections from the DOM,
// daily limit stops/refuses, shelf persists locally, offline
// caption translation. Nothing is sent anywhere.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'proof-pack/calm-media-dec31');
await mkdir(output, {recursive: true});
const fx = await start();
try {
  for (const [name, width, height] of
      [['desktop', 1440, 1800], ['mobile', 390, 1750]]) {
    const {context, page} = await fx.open({width, height});
    const panel = page.locator('.calm-media-panel');
    await panel.waitFor({state: 'attached'});
    await panel.scrollIntoViewIfNeeded();
    // Default calm: no feed/comments/recommendations in the DOM.
    for (const s of ['feed', 'comments', 'recommendations'])
      assert.equal(await panel.locator(
        `[data-section="${s}"]`).count(), 0, s);
    for (const label of ['Hide feed', 'Hide comments',
        'Hide recommendations'])
      assert.equal(await panel.getByLabel(label).isChecked(), true);
    // Add a shelf item (local only); https items get an honest
    // open-at-source link, labelled leaves app.
    await panel.getByLabel('Shelf item title')
      .fill('Morning podcast');
    await panel.getByLabel('Shelf source')
      .selectOption('rss-podcast');
    await panel.getByLabel('Shelf item locator')
      .fill('https://example.org/feed.xml');
    await panel.getByRole('button', {name: 'Add to shelf'}).click();
    assert.match(await panel.innerText(), /Morning podcast/);
    const open = panel.getByRole('link',
      {name: 'Open at source (leaves app)'});
    assert.equal(await open.getAttribute('href'),
      'https://example.org/feed.xml');
    assert.equal(await open.getAttribute('rel'),
      'noopener noreferrer');
    // Showing the feed renders it; hiding removes it again.
    await panel.getByLabel('Hide feed').uncheck();
    assert.equal(await panel.locator(
      '[data-section="feed"]').count(), 1);
    await panel.getByLabel('Hide feed').check();
    assert.equal(await panel.locator(
      '[data-section="feed"]').count(), 0);
    // Offline translation with honest coverage.
    await panel.getByLabel('Caption text to translate offline')
      .fill('Hola amigos, gracias por la música');
    await panel.getByRole('button',
      {name: 'Translate offline'}).click();
    const text = await panel.innerText();
    assert.match(text, /Hello friends/);
    assert.match(text, /coverage/);
    // Clean screenshot: toggles checked, translation visible,
    // shelf item with open link, usage still zero.
    await panel.evaluate((el) =>
      el.scrollIntoView({block: 'start'}));
    await page.waitForTimeout(300);
    await page.screenshot({
      path: path.join(output, `${name}-calm-media.png`)});
    // Double-start guard: second start is refused and time is
    // counted once, not twice.
    await panel.getByRole('button',
      {name: 'Start watch timer'}).click();
    await panel.getByRole('button',
      {name: 'Start watch timer'}).click();
    assert.match(await panel.innerText(), /already running/);
    await page.waitForTimeout(2300);
    await panel.getByRole('button', {name: 'Stop timer'}).click();
    const usage = await panel.innerText();
    const secs = Number(usage.match(/\((\d+) sec\)/)?.[1]);
    assert.ok(secs >= 2 && secs <= 3,
      `double-start counted once, got ${secs} sec`);
    // Daily limit: 1 minute, log past it, next minute refused.
    await panel.getByLabel('Daily limit in minutes').fill('1');
    await panel.getByLabel('Daily limit in minutes')
      .dispatchEvent('change');
    await panel.getByRole('button',
      {name: 'Log 1 minute watched'}).click();
    assert.match(await panel.innerText(), /Limit reached/);
    await panel.getByRole('button',
      {name: 'Log 1 minute watched'}).click();
    assert.match(await panel.innerText(), /Refused/);
    // Shelf + limit survive a reload (local storage, no account).
    await fx.reload(page);
    const panel2 = page.locator('.calm-media-panel');
    await panel2.waitFor({state: 'attached'});
    assert.match(await panel2.innerText(), /Morning podcast/);
    assert.match(await panel2.innerText(), /Limit reached/);
    await fx.closeContext(context);
  }
  console.log('calm-media QA ok');
} finally { await fx.close?.(); }
