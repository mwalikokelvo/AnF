import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start, go } from './fixture.mjs';

// Session timeline replay in the real Kevo desk, populated through the real
// typed-command path (synthetic fixture session, labelled as such: no mic,
// no wake word, typed text must NOT appear as heard). A capture-shaped
// synthetic secret must never enter the replay. Then the click-path:
// scrub to start, step event-to-event, switch to the turn timeline, Play,
// Back to live, screenshot populated, Clear (static /camera fact remains).
// Desktop + mobile.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'releases/session-replay-previews');
await mkdir(output, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    await go(page, 'jarvis');
    const panel = page.locator('.session-replay');
    await panel.waitFor({ state: 'visible' });
    await panel.scrollIntoViewIfNeeded();
    let text = await panel.innerText();
    assert.match(text, /Session replay \(ears \/ vision\)/);
    assert.match(text, /not connected in this session \(static\)/);
    assert.match(text, /No session events yet/);
    const typeInput = page.locator('.jarvis-type input');
    await typeInput.fill('what time is it');
    await typeInput.press('Enter');
    await page.waitForFunction(
      () => /Live · media \d+ ms/.test(document.querySelector('.session-replay')?.textContent ?? ''),
      null, { timeout: 15000 },
    );
    text = await panel.innerText();
    assert.match(text, /Events at or before cursor/);
    assert.match(text, /\/tts (state|text|scalar)/);
    assert.doesNotMatch(text, /\/asr text/);
    await typeInput.fill('capture synthetic-secret-491');
    await typeInput.press('Enter');
    await page.waitForFunction(
      () => document.querySelector('.session-replay')?.textContent?.includes('Capture inbox reply'),
      null, { timeout: 15000 },
    );
    text = await panel.innerText();
    assert.doesNotMatch(text, /synthetic-secret-491/);
    const liveEvents = await panel.locator('.session-replay-events li').count();
    assert.ok(liveEvents > 0, 'populated event list');
    await panel.locator('input[type="range"]').evaluate((el) => {
      el.value = el.min;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    text = await panel.innerText();
    assert.match(text, /Scrubbing/);
    assert.ok(await panel.locator('.session-replay-events li').count() <= liveEvents);
    await panel.getByRole('button', { name: 'Next event' }).click();
    await panel.locator('select[aria-label="Replay timeline"]').selectOption('turn');
    text = await panel.innerText();
    assert.match(text, /turn \d+/);
    await panel.locator('select[aria-label="Replay timeline"]').selectOption('media');
    await panel.locator('input[type="range"]').evaluate((el) => {
      el.value = el.min;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await panel.getByRole('button', { name: 'Play' }).click();
    await page.waitForFunction(
      () => [...document.querySelectorAll('.session-replay button')]
        .some((b) => b.textContent === 'Play')
        && /Live/.test(document.querySelector('.session-replay')?.textContent ?? ''),
      null, { timeout: 15000 },
    );
    await panel.getByRole('button', { name: 'Back to live' }).click();
    text = await panel.innerText();
    assert.match(text, /Live · media/);
    assert.doesNotMatch(text, /synthetic-secret-491/);
    await panel.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, `session-replay-${name}.png`) });
    await panel.getByRole('button', { name: 'Clear session replay' }).click();
    text = await panel.innerText();
    assert.match(text, /No session events yet/);
    assert.match(text, /not connected in this session \(static\)/);
    assert.equal(await panel.locator('.session-replay-events li').count(), 0);
    await fx.closeContext(context);
    console.log(name, 'ok');
  }
} finally {
  await fx.close();
}
