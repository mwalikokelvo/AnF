import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {start} from './fixture.mjs';

// Synthetic only: watchlist entries carry an own/licensed basis and a
// user-pasted where-to-watch link that is kept only for official
// provider hosts. Unknown hosts are refused and nothing is saved.
// No link is opened or fetched by this QA.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'proof-pack/legit-watchlist-dec31');
await mkdir(output, {recursive: true});
const fx = await start();
try {
  for (const [name, width, height] of
      [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const {context, page} = await fx.open({width, height});
    const panel = page.locator('.legal-watch-panel');
    await panel.waitFor({state: 'attached'});
    await panel.scrollIntoViewIfNeeded();
    // Owned entry, no link: lands on watchlist and owned shelf.
    await panel.getByLabel('Movie, show or anime title')
      .fill('Casablanca');
    await panel.getByLabel('Watchlist basis').selectOption('own');
    await panel.getByRole('button', {name: 'Add to watchlist'}).click();
    let text = await panel.innerText();
    assert.match(text, /Casablanca \(movie\) — I own it/);
    assert.match(text, /1 on the watchlist: 1 owned/);
    // Licensed entry with an official where-to-watch link.
    await panel.getByLabel('Movie, show or anime title')
      .fill('Vertigo');
    await panel.getByLabel('Watchlist basis').selectOption('licensed');
    await panel.getByLabel('Where-to-watch link (official site only)')
      .fill('https://tubitv.com/movies/example');
    await panel.getByRole('button', {name: 'Add to watchlist'}).click();
    text = await panel.innerText();
    assert.match(text, /Vertigo \(movie\) — licensed route/);
    assert.match(text, /Open where to watch \(Tubi\)/);
    // Unknown host: refused, entry not saved, reason shown.
    await panel.getByLabel('Movie, show or anime title')
      .fill('Refused Title');
    await panel.getByLabel('Where-to-watch link (official site only)')
      .fill('https://example.org/watch/123');
    await panel.getByRole('button', {name: 'Add to watchlist'}).click();
    text = await panel.innerText();
    assert.match(text, /not exactly one of the official service hosts/);
    assert.doesNotMatch(text, /Refused Title \(movie\)/);
    // Filter to owned only.
    await panel.getByLabel('Watchlist filter').selectOption('own');
    text = await panel.innerText();
    assert.match(text, /Casablanca \(movie\)/);
    assert.doesNotMatch(text, /Vertigo \(movie\)/);
    await panel.getByLabel('Watchlist filter').selectOption('all');
    // Entries + link survive a reload (local storage, no account).
    await fx.reload(page);
    const panel2 = page.locator('.legal-watch-panel');
    await panel2.waitFor({state: 'attached'});
    await panel2.scrollIntoViewIfNeeded();
    text = await panel2.innerText();
    assert.match(text, /2 on the watchlist: 1 owned, 1 licensed route/);
    assert.match(text, /Open where to watch \(Tubi\)/);
    // Row actions address rows by title+kind, not object identity:
    // cycle status, watched checkbox, per-row basis (owned shelf
    // follows both ways), clear link, and remove a temporary row.
    await panel2.getByRole('button', {name: /Status of Casablanca/}).click();
    assert.match(await panel2.innerText(), /Status of Casablanca: watching|watching/);
    await panel2.getByLabel('Watched Vertigo').check();
    await panel2.getByLabel('Basis for Vertigo').selectOption('own');
    await panel2.getByLabel('Basis for Casablanca').selectOption('licensed');
    await panel2.getByRole('button',
      {name: 'Clear where-to-watch link for Vertigo'}).click();
    text = await panel2.innerText();
    assert.doesNotMatch(text, /Open where to watch/);
    assert.match(text, /Casablanca \(movie\) — licensed route/);
    assert.match(text, /Vertigo \(movie\) — I own it/);
    await panel2.getByLabel('Movie, show or anime title').fill('Temp Title');
    await panel2.getByRole('button', {name: 'Add to watchlist'}).click();
    assert.match(await panel2.innerText(), /Temp Title \(movie\)/);
    await panel2.getByRole('button',
      {name: 'Remove Temp Title from watchlist'}).click();
    assert.doesNotMatch(await panel2.innerText(), /Temp Title \(movie\)/);
    // Row-action results survive a reload.
    await fx.reload(page);
    const panel3 = page.locator('.legal-watch-panel');
    await panel3.waitFor({state: 'attached'});
    text = await panel3.innerText();
    assert.match(text, /2 on the watchlist: 1 owned, 1 licensed route/);
    assert.match(text, /Casablanca \(movie\) — licensed route/);
    assert.match(text, /Vertigo \(movie\) — I own it/);
    assert.doesNotMatch(text, /Open where to watch/);
    assert.equal(await panel3.getByLabel('Watched Vertigo').isChecked(), true);
    // Cropped screenshot of the watchlist section only.
    const heading = panel3.getByText(/My watchlist — owned/);
    await heading.evaluate((el) => el.scrollIntoView({block: 'start'}));
    await page.waitForTimeout(300);
    const box = await heading.boundingBox();
    const clip = {
      x: Math.max(0, box.x - 16),
      y: Math.max(0, box.y - 12),
      width: Math.min(width - Math.max(0, box.x - 16), box.width + 32),
      height: Math.min(height - Math.max(0, box.y - 12), 620),
    };
    await page.screenshot({
      path: path.join(output, `${name}-legit-watchlist.png`), clip});
    await fx.closeContext(context);
  }
  console.log('legit-watchlist QA ok');
} finally { await fx.close?.(); }
