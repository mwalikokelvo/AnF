// Production command-desk browser fixture. No microphone, live voice, provider or user data.
import assert from 'node:assert/strict';
import {start, go} from './fixture.mjs';

const fx = await start();
try {
  for (const [width, height, storageDenied] of [[1280, 800, false], [390, 844, true]]) {
    const {page, context} = await fx.open({width, height});
    await context.addInitScript(denied => {
      localStorage.setItem('jarvis-allow-online-voices', '1');
      if (denied) {
        const set = Storage.prototype.setItem;
        Storage.prototype.setItem = function (key, value) {
          if (key === 'anf-kevo-capture-inbox') throw new Error('Fixture denies inbox storage');
          return set.call(this, key, value);
        };
      }
      window.__fixtureSpeech = [];
      window.__fixtureLogs = [];
      window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
      window.__ipc = {kevo_log_append: args => window.__fixtureLogs.push(args)};
      Object.defineProperty(window, 'speechSynthesis', {value: {
        getVoices: () => [{name: 'Fixture online', lang: 'en-US', localService: false}],
        cancel() {}, addEventListener() {}, removeEventListener() {},
        speak(utterance) {
          window.__fixtureSpeech.push(utterance.text);
          queueMicrotask(() => { utterance.onstart?.(); utterance.onend?.(); });
        },
      }});
    }, storageDenied);
    const origin = new URL(page.url()).origin;
    const external = [];
    await page.route('**/*', route => {
      if (new URL(route.request().url()).origin === origin) return route.continue();
      external.push(route.request().url());
      return route.abort();
    });
    await fx.reload(page);
    await go(page, 'jarvis');
    const secret = 'fixture <private text> and open the library';
    const input = page.getByRole('textbox', {name: 'Type a request for Kevo'});
    const inbox = page.locator('[aria-label="Capture inbox on this device"]');
    async function ask(request, expected) {
      const spoken = await page.evaluate(() => window.__fixtureSpeech.length);
      await input.fill(request);
      await input.press('Enter');
      await page.waitForFunction(([count, prefix]) =>
        window.__fixtureSpeech.slice(count).some(part => part.startsWith(prefix)), [spoken, expected]);
    }
    await ask('Kevo, please idea: ' + secret, storageDenied ? 'Kept for this session only' : 'Saved to your capture inbox');
    assert.equal(await page.locator('#panel-jarvis').isVisible(), true, 'nothing in the payload changed views');
    assert.equal(await inbox.isVisible(), false);
    await ask('show my capture inbox', 'You can read your capture inbox on this device');
    assert.match(await inbox.textContent(), /fixture <private text> and open the library/);
    assert.equal(await inbox.isVisible(), true);
    assert.equal(await inbox.locator('private').count(), 0, 'private text did not become markup');
    const box = await inbox.boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= width, 'inbox fits the viewport');
    await inbox.scrollIntoViewIfNeeded();
    await page.screenshot({path: `${process.env.SHOT_DIR || '/tmp'}/capture-inbox-${width}.png`});

    await ask('say that again', 'You can read your capture inbox on this device');
    assert.equal(await inbox.isVisible(), false);
    assert.equal(await inbox.textContent(), '');
    await ask('idea: fixture <private second>', storageDenied ? 'Kept for this session only' : 'Saved to your capture inbox');
    await ask('mark capture fixture <private done', 'More than one capture matches');
    await ask('complete capture fixture <private absent>', 'No waiting capture matches');
    await ask('could you please mark capture ' + secret + ' done?', storageDenied ? 'Marked done for this session only' : 'Capture marked done');
    assert.equal(await page.locator('#panel-jarvis').isVisible(), true, 'completion fragment did not navigate');
    await ask('show my capture inbox', 'You can read your capture inbox on this device');
    assert.doesNotMatch(await inbox.textContent(), /private text/);
    assert.match(await inbox.textContent(), /private second/);
    await ask('undo', 'Undone, sir');
    await ask('show my capture inbox', 'You can read your capture inbox on this device');
    assert.match(await inbox.textContent(), /fixture <private text> and open the library/);
    assert.match(await inbox.textContent(), /private second/);
    await inbox.scrollIntoViewIfNeeded();
    await page.screenshot({path: `${process.env.SHOT_DIR || '/tmp'}/capture-triage-${width}.png`});
    const evidence = await page.evaluate(() => ({speech: window.__fixtureSpeech, logs: window.__fixtureLogs}));
    assert.ok(evidence.logs.some(({entry}) => entry?.text === 'Capture inbox request'), 'the production log sink was exercised');
    assert.doesNotMatch(JSON.stringify(evidence), /private text|private second|private absent|fixture <private|open the library/);
    assert.deepEqual(external, []);
    await fx.closeContext(context);
  }
  assert.deepEqual(fx.problems, []);
  console.log('PASS: built command desk kept capture bodies out of online-only speech and diagnostics at desktop and narrow widths.');
} finally {
  await fx.close();
}
