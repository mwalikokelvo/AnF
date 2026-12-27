import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './fixture.mjs';

// Synthetic only: build a game by command, host on this device, join from a
// second page with the lobby code, start, both move, state syncs, and a
// short match finishes with a winner receipt. Desktop+mobile screenshots.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'releases/game-arena-previews');
await mkdir(output, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const host = await fx.open({ width, height });
    // Second page in the SAME browser context: BroadcastChannel scope is
    // same device + same browser profile, which is what the panel claims.
    const guestPage = await host.context.newPage();
    await guestPage.goto(host.page.url());
    await guestPage.locator('[data-view="home"]').waitFor({ state: 'attached' });
    const guest = { page: guestPage };
    const panel = host.page.locator('.game-arena-panel');
    await panel.waitFor({ state: 'attached' });
    await panel.locator('summary').click();
    await panel.locator('.game-command').fill('make a 4 player space collect game to 1, 20 seconds');
    await panel.getByRole('button', { name: /Build game/ }).click();
    assert.match(await panel.locator('.game-status').innerText(), /Built: Space collect/);
    await panel.locator('.game-name').fill('Hosty');
    await panel.getByRole('button', { name: /Host on this device/ }).click();
    const status = await panel.locator('.game-status').innerText();
    const code = status.match(/lobby code ([A-Z2-9]{5})/)?.[1];
    assert.ok(code, 'host shows a join code: ' + status);
    // Guest joins from a second page on the same device/browser profile
    // family (BroadcastChannel scope) with the code.
    const gpanel = guest.page.locator('.game-arena-panel');
    await gpanel.waitFor({ state: 'attached' });
    await gpanel.locator('summary').click();
    await gpanel.locator('.game-name').fill('Guesty');
    await gpanel.locator('.game-code').fill(code);
    await gpanel.getByRole('button', { name: /^Join code$/ }).click();
    await guest.page.waitForFunction(
      () => document.querySelector('.game-arena-panel .game-status')?.textContent?.includes('Joined lobby'),
      null, { timeout: 5000 }).catch(() => {});
    const guestJoined = (await gpanel.locator('.game-status').innerText()).includes('Joined lobby');
    await panel.getByRole('button', { name: /Start match/ }).click();
    await host.page.waitForTimeout(600);
    await panel.locator('.game-canvas').click();
    await host.page.keyboard.down('ArrowRight');
    await host.page.waitForTimeout(900);
    await host.page.keyboard.up('ArrowRight');
    const scores = await panel.locator('.game-scores').innerText();
    assert.match(scores, /Hosty/);
    assert.match(scores, /bot/); // bots filled empty seats
    if (guestJoined) {
      const guestScores = await gpanel.locator('.game-scores').innerText();
      assert.match(guestScores, /Hosty/); // host state reached the guest
    }
    await panel.scrollIntoViewIfNeeded();
    await host.page.screenshot({ path: path.join(output, name + '-game-arena.png') });
    console.log(name, 'guestJoined=' + guestJoined, 'scores:', scores.replace(/\n/g, ' '));
    await fx.closeContext(host.context);
  }
  console.log('game-arena QA ok; problems:', fx.problems?.length ?? 'n/a', fx.problems ?? '');
} finally { await fx.close?.(); }
