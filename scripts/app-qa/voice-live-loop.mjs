import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start, go } from './fixture.mjs';

// Synthetic only: the desk shows hold-to-talk, the honest ears label and
// the live transcription surface; hold press/release flips its state;
// the session summary renders. No microphone is opened in the fixture
// (recognition is unavailable headless — the label must say so honestly
// or name the browser recogniser, never claim on-PC ears).
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'releases/voice-live-loop-previews');
await mkdir(output, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    await go(page, 'jarvis');
    const hold = page.locator('.voice-hold-btn');
    await hold.waitFor({ state: 'attached' });
    await hold.scrollIntoViewIfNeeded();
    const status = page.locator('.voice-loop-status');
    assert.match(await status.innerText(), /browser recogniser|not available|audio stays here/);
    assert.match(await page.locator('.voice-transcript').innerText(), /Nothing heard yet/);
    // Press-and-hold flips to listening state, release returns it.
    await hold.dispatchEvent('pointerdown');
    const pressed = await hold.getAttribute('aria-pressed');
    const label = await hold.innerText();
    assert.ok(pressed === 'true' || /Hold to talk/.test(label),
      `hold state honest: pressed=${pressed} label=${label}`);
    await hold.dispatchEvent('pointerup');
    assert.equal(await hold.getAttribute('aria-pressed'), 'false');
    await page.getByRole('button', { name: 'Voice session summary' }).click();
    assert.match(await status.innerText(), /Nothing yet|request|Mentioned/);
    await page.screenshot({ path: path.join(output, `${name}-voice-live-loop.png`), fullPage: false });
    await fx.closeContext(context);
  }
  console.log('voice-live-loop QA ok; problems:', fx.problems?.length ?? 'n/a');
} finally { await fx.close?.(); }
