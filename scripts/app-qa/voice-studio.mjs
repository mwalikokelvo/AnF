import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './fixture.mjs';

// Synthetic only: long script -> chunks/estimate, pause insert, clone gate
// blocks without consent, truth table present. No audio is asserted (device
// voices are UNVERIFIED); nothing is uploaded or sent anywhere.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'releases/voice-studio-previews');
await mkdir(output, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    const panel = page.locator('.voice-studio-panel');
    await panel.waitFor({ state: 'attached' });
    await panel.getByLabel('Script title').fill('Spanish listening');
    await panel.getByLabel('Script to speak').fill(
      'Ana: Hola, ¿qué tal? Hoy practicamos la escucha. [break 2s]\nBen: Muy bien, gracias. '.repeat(6));
    let text = await panel.innerText();
    assert.match(text, /characters · .* words · about .* min/);
    assert.match(text, /chunk\(s\) here/);
    assert.match(text, /Ana:/);
    await panel.getByRole('button', { name: 'Insert short pause' }).click();
    assert.match(await panel.getByLabel('Script to speak').inputValue(), /\[break 1s\]/);
    await panel.getByRole('button', { name: 'Check clone gate + packet' }).click();
    text = await panel.innerText();
    assert.match(text, /Blocked: Consent not recorded/);
    assert.match(text, /Lovevoice \[misleading\]/);
    assert.match(text, /not your voice pack/);
    // Generate lane: cost calculator, pack preview-only, DEMO waveform.
    await panel.getByLabel('Text to generate as audio').fill('Hola niño, esto es una prueba.');
    text = await panel.innerText();
    assert.match(text, /UTF-8 bytes/);
    assert.match(text, /PREVIEW ONLY \(ears FAILED\)/);
    assert.match(text, /s3-pro-free still needs an account/);
    assert.match(text, /memory only/);
    await panel.getByRole('button', { name: 'Generate audio file' }).click();
    await page.waitForFunction(() =>
      document.querySelector('.voice-studio-panel')?.textContent?.includes('DEMO tone (synthetic, not speech) ready'));
    assert.match(await panel.innerText(), /waveform from the real decoded audio/);
    await panel.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, name + '-voice-studio.png') });
    await fx.closeContext(context);
  }
  console.log('voice-studio QA ok; problems:', fx.problems?.length ?? 'n/a');
} finally { await fx.close?.(); }
