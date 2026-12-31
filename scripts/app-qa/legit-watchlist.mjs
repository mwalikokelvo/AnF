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
    assert.match(text, /not one of the official services/);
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
    await panel2.getByLabel('Watchlist filter')
      .scrollIntoViewIfNeeded();
    await page.screenshot({
      path: path.join(output, `${name}-legit-watchlist.png`)});
    await fx.closeContext(context);
  }
  console.log('legit-watchlist QA ok');
} finally { await fx.close?.(); }
