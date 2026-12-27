import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { go, start } from './fixture.mjs';

// Synthetic only: generated colour+tone clips, typed commands, and a stubbed
// native receipt for the screenshot. The real FFmpeg export (order, trim,
// captions, sound gate, probe) is proven by the Rust tests in
// windows/src-tauri/src/video_native.rs, not by this fixture.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'releases/video-timeline-previews');
await mkdir(output, { recursive: true });

async function fixture(name, colour, freq) {
  const file = path.join(output, name);
  execFileSync('ffmpeg', ['-nostdin', '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'lavfi', '-i', `color=${colour}:size=320x240:rate=30:duration=2`,
    '-f', 'lavfi', '-i', `sine=frequency=${freq}:duration=2`,
    '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', file]);
  return { name, mimeType: 'video/mp4', buffer: await readFile(file) };
}
const clips = [await fixture('red.mp4', 'red', 440), await fixture('blue.mp4', 'blue', 880)];

const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    await context.addInitScript(() => {
      window.__ipc = {
        video_ffmpeg_status: () => ({ available: true, detail: 'Local export ready: ffmpeg (fixture)' }),
        video_export: () => ({
          path: '/fixture/AnF-video-proof.mp4', sidecarPath: '/fixture/AnF-video-proof.srt',
          thumbnailPath: '/fixture/AnF-video-proof.jpg', durationSec: 2.5, width: 720, height: 1280,
          audioPresent: true, audioLabel: 'original clip audio', audioMeanVolumeDb: -23.4, audioMaxVolumeDb: -3.1, sizeBytes: 123456,
          sha256: 'a'.repeat(64), captionMode: 'both', segmentOrder: ['blue.mp4', 'red.mp4'],
        }),
      };
    });
    await fx.reload(page);
    await go(page, 'audio');
    await page.getByRole('tab', { name: 'Screen & Clip Studio' }).click();
    const panel = page.locator('.video-timeline-panel');
    await panel.waitFor({ state: 'attached' });
    await panel.scrollIntoViewIfNeeded();
    assert.match(await panel.locator('.video-timeline-status').innerText(), /Local export ready/);
    assert.match(await panel.innerText(), /generative pixel edits/);
    await panel.getByLabel('Add video clips you own').setInputFiles(clips);
    await panel.locator('.video-timeline-row').first().waitFor();
    assert.equal(await panel.locator('.video-timeline-row').count(), 2);
    const command = panel.getByLabel('Timeline command');
    for (const text of ['move 2 to 1', 'trim 1 0 1.5', 'caption 0 1.4 Blue first, by command', 'aspect vertical']) {
      await command.fill(text);
      await panel.getByRole('button', { name: 'Apply command' }).click();
    }
    assert.match(await panel.locator('.video-timeline-row').first().innerText(), /1\. blue\.mp4/);
    await panel.getByRole('button', { name: /Export video/ }).click();
    const receipt = panel.locator('.video-timeline-receipt');
    await receipt.waitFor({ state: 'visible' });
    assert.match(await receipt.innerText(), /Order: blue\.mp4 → red\.mp4/);
    assert.match(await receipt.innerText(), /Audio: present/);
    await panel.scrollIntoViewIfNeeded();
    await panel.screenshot({ path: path.join(output, `${name}-video-timeline.png`) });
    await fx.closeContext(context);
  }
  console.log('video-timeline QA ok; problems:', fx.problems);
  assert.deepEqual(fx.problems, []);
} finally { await fx.close?.(); }
