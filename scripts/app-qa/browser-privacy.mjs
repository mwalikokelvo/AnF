import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './fixture.mjs';

// Synthetic fixture profile answers only (IPC stub): scan detects, Apply
// flips, re-scan diffs. Real profile reading is Rust fixture-tested.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'releases/browser-privacy-previews');
await mkdir(output, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    await context.addInitScript(() => {
      let applied = false;
      window.__ipc = {
        browser_privacy_scan: () => ({
          browser: 'brave', profile: '/fixture/Brave/Default',
          note: 'Read locally. Nothing sent anywhere.',
          items: [
            { id: 'brave-p3a', status: applied ? 'hardened' : 'needs-change', evidence: `brave.p3a.enabled = ${!applied}`, applyable: !applied },
            { id: 'brave-session-restore', status: 'hardened', evidence: 'session.restore_on_startup = 1', applyable: false },
          ],
        }),
        browser_privacy_apply: () => { applied = true; return { backup: '/fixture/Local State.anf-backup-1', receipt: 'brave.p3a.enabled: true → false. Backup kept.' }; },
        browser_privacy_open: (a) => `Opened ${a.url} in Brave.`,
      };
    });
    await page.reload();
    const panel = page.locator('[aria-label="Browser privacy checklist"]');
    await panel.waitFor({ state: 'attached' });
    await panel.scrollIntoViewIfNeeded();
    await panel.getByRole('button', { name: /Scan my profile/ }).click();
    let text = await panel.innerText();
    assert.match(text, /Detected: needs-change — brave\.p3a\.enabled = true/);
    assert.match(text, /First scan/);
    await panel.getByRole('button', { name: 'Apply hardened value' }).click();
    await panel.getByRole('button', { name: /Tap again to apply/ }).click();
    await page.waitForTimeout(300);
    text = await panel.innerText();
    assert.match(text, /brave-p3a: needs-change → hardened/);
    await panel.screenshot({ path: path.join(output, name + '-browser-privacy.png') });
    await fx.closeContext(context);
  }
  console.log('browser-privacy QA ok; problems:', fx.problems?.length ?? 'n/a', fx.problems ?? '');
} finally { await fx.close?.(); }
