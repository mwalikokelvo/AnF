import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start, go } from './fixture.mjs';

// Session timeline replay panel in the real Kevo desk (browser fixture,
// synthetic/no-mic state): panel mounts, static /camera fact is honest,
// cursor + Back to live exist. Populated scrubbing is unit-tested in
// windows/tests/session-timeline.test.ts. Desktop + mobile.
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
    const text = await panel.innerText();
    assert.match(text, /Session replay \(ears \/ vision\)/);
    assert.match(text, /\/camera/);
    assert.match(text, /not connected in this session \(static\)/);
    assert.match(text, /\/mic/);
    assert.equal(await panel.locator('input[type="range"]').count(), 1);
    assert.equal(await panel.getByRole('button', { name: 'Back to live' }).count(), 1);
    await page.screenshot({ path: path.join(output, `session-replay-${name}.png`) });
    await fx.closeContext(context);
    console.log(name, 'ok');
  }
} finally {
  await fx.close();
}
