import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {start, go} from './fixture.mjs';
// Synthetic only: reactive companion in the real cloud-backup sign-in form
// (typing lean, secret look-away, success/error) + reduced-motion still.
// Fake values only; nothing is sent anywhere.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = process.env.SHOT_DIR || path.join(root, 'proof-pack/reactive-companion-dec31');
await mkdir(output, {recursive: true});
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const {context, page} = await fx.open({width, height});
    await go(page, 'settings');
    await page.getByRole('button', {name: 'Vault & Privacy'}).click();
    const panel = page.locator('.cloud-backup-panel');
    await panel.waitFor({state: 'attached'});
    await panel.scrollIntoViewIfNeeded();
    const companion = panel.locator('.anf-companion');
    await companion.waitFor({state: 'visible'});

    // Typing in an ordinary field: companion leans in.
    await panel.getByLabel('Bucket name').click();
    await panel.getByLabel('Bucket name').pressSequentially('my-anf-vault');
    assert.equal(await companion.getAttribute('data-mood'), 'typing', name + ' typing mood');
    await companion.scrollIntoViewIfNeeded();
    await page.screenshot({path: path.join(output, name + '-typing.png')});

    // Secret field: looks away, caption says so, value never echoed.
    await panel.getByLabel('Secret access key').click();
    await panel.getByLabel('Secret access key').pressSequentially('qa-fake-secret');
    assert.equal(await companion.getAttribute('data-mood'), 'secret', name + ' secret mood');
    assert.equal(await companion.getAttribute('data-look-away'), 'true');
    assert.match(await companion.innerText(), /Not looking/);
    await page.screenshot({path: path.join(output, name + '-secret-look-away.png')});

    // Pointer gaze: pupils move toward the pointer.
    await panel.getByLabel('Region').click();
    const box = await companion.boundingBox();
    await page.mouse.move(box.x + box.width + 220, box.y + 10);
    await page.waitForTimeout(200);
    const gx = await companion.locator('.anf-companion-face').evaluate(el => el.style.getPropertyValue('--ac-gx'));
    assert.ok(parseFloat(gx) > 0, name + ' gaze follows pointer: ' + gx);

    // Error then success from the real Validate journey.
    await panel.getByLabel('Bucket name').fill('');
    await panel.getByRole('button', {name: 'Validate target'}).click();
    assert.equal(await companion.getAttribute('data-mood'), 'error', name + ' error mood');
    await panel.getByLabel('Bucket name').fill('my-anf-vault');
    await panel.getByLabel('Access key ID').fill('qa-fake-access');
    await panel.getByRole('button', {name: 'Validate target'}).click();
    assert.equal(await companion.getAttribute('data-mood'), 'success', name + ' success mood');
    await companion.scrollIntoViewIfNeeded();
    await page.screenshot({path: path.join(output, name + '-success.png')});
    await fx.closeContext(context);
    console.log(name, 'reactive-companion QA ok');
  }
  // Reduced motion: still character, secret pose kept, no animation.
  const {context, page} = await fx.open({width: 390, height: 844});
  await page.emulateMedia({reducedMotion: 'reduce'});
  await page.reload();
  await go(page, 'settings');
  await page.getByRole('button', {name: 'Vault & Privacy'}).click();
  const panel = page.locator('.cloud-backup-panel');
  await panel.scrollIntoViewIfNeeded();
  await panel.getByLabel('Secret access key').click();
  const companion = panel.locator('.anf-companion');
  assert.equal(await companion.getAttribute('data-mood'), 'still');
  assert.equal(await companion.getAttribute('data-look-away'), 'true');
  const anim = await companion.locator('.anf-companion-face').evaluate(el => getComputedStyle(el).animationName);
  assert.equal(anim, 'none');
  await companion.scrollIntoViewIfNeeded();
  await page.screenshot({path: path.join(output, 'mobile-reduced-motion-still.png')});
  await fx.closeContext(context);
  console.log('reduced-motion QA ok');
} finally { await fx.close?.(); }
