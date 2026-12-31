// Pending-message queue click-path: busy typed sends queue in the Waiting
// requests panel (position, source, honest steer note), edit/reorder/remove
// act on the real queue, steer queues instead of pretending to inject, and
// interrupt abandons the running turn and runs next. The model call
// (kevo_ask) is held by the fixture so "busy" is deterministic.
// Browser fixture only, synthetic data. Run `npx vite build` in windows/ first.
import assert from 'node:assert/strict';
import {start, go} from './fixture.mjs';

const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const {page, context} = await fx.open({width, height});
    await context.addInitScript(() => {
      window.__fixtureSpeech = [];
      window.__queries = [];
      window.__held = [];
      window.__releaseAll = () => {
        for (const held of window.__held.splice(0)) held.resolve('Synthetic answer about ' + held.query);
      };
      window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
      window.__ipc = {
        kevo_log_append: () => {},
        kevo_cancel: () => {},
        kevo_ask: ({query}) => {
          window.__queries.push(query);
          return new Promise(resolve => window.__held.push({query, resolve}));
        },
      };
      Object.defineProperty(window, 'speechSynthesis', {value: {
        getVoices: () => [{name: 'Fixture online', lang: 'en-US', localService: false}],
        cancel() {}, addEventListener() {}, removeEventListener() {},
        speak(utterance) {
          window.__fixtureSpeech.push(utterance.text);
          queueMicrotask(() => { utterance.onstart?.(); utterance.onend?.(); });
        },
      }});
    });
    await fx.reload(page);
    await go(page, 'jarvis');
    const input = page.getByRole('textbox', {name: 'Type a request for Kevo'});
    const mode = page.getByLabel('If Kevo is busy when you send');
    const panel = page.locator('.jarvis-queue-panel');
    const rows = () => panel.locator('.jarvis-queue-item .jarvis-queue-text').allInnerTexts();
    async function submit(request) {
      await input.fill(request);
      await input.press('Enter');
    }

    // First request runs and stays busy (model call held).
    await submit('write a short poem about harbours');
    await page.waitForFunction(() => window.__queries.length === 1);
    assert.equal(await panel.isVisible(), false, 'no panel while nothing waits');

    // Two busy sends queue with positions and source labels.
    await submit('second request about tides');
    await submit('third request about lighthouses');
    await panel.waitFor({state: 'visible'});
    assert.deepEqual(await rows(), ['second request about tides', 'third request about lighthouses']);
    assert.match(await panel.innerText(), /Waiting requests \(2\)/);
    assert.match(await panel.innerText(), /Steering the running answer is not available yet/);
    assert.equal(await panel.locator('.jarvis-queue-source').first().innerText(), 'TYPED HERE');

    // Reorder: Down on the first row swaps the run order.
    await panel.getByRole('button', {name: 'Move waiting request 1 later'}).click();
    assert.deepEqual(await rows(), ['third request about lighthouses', 'second request about tides']);

    // Edit: the saved text is what will run.
    await panel.getByRole('button', {name: 'Edit waiting request 1'}).click();
    await panel.getByLabel('Edit waiting request 1').fill('edited request about beacons');
    await panel.getByRole('button', {name: 'Save waiting request 1'}).click();
    assert.deepEqual(await rows(), ['edited request about beacons', 'second request about tides']);

    // Remove: it never runs.
    await panel.getByRole('button', {name: 'Remove waiting request 2'}).click();
    assert.deepEqual(await rows(), ['edited request about beacons']);
    await panel.scrollIntoViewIfNeeded();
    await page.screenshot({path: `${process.env.SHOT_DIR || '/tmp'}/pending-queue-${name}.png`});

    // Steer mode queues honestly: no new model call, position 2.
    await mode.selectOption('steer');
    await submit('steer attempt about fog');
    assert.deepEqual(await rows(), ['edited request about beacons', 'steer attempt about fog']);
    assert.equal(await page.evaluate(() => window.__queries.length), 1, 'steer did not inject into the running turn');

    // Interrupt mode abandons the running turn and runs next, ahead of the queue.
    await mode.selectOption('interrupt');
    await submit('interrupt request about storms');
    await page.waitForFunction(() => window.__queries.length === 2);
    assert.match(await page.evaluate(() => window.__queries[1]), /storms/);
    assert.deepEqual(await rows(), ['edited request about beacons', 'steer attempt about fog']);

    // Release held model calls until the queue drains in order.
    for (let i = 0; i < 20; i++) {
      await page.evaluate(() => window.__releaseAll());
      await page.waitForTimeout(250);
      if (!(await panel.isVisible()) && await page.evaluate(() => window.__held.length === 0)) break;
    }
    assert.equal(await panel.isVisible(), false, 'queue drained');
    const queries = await page.evaluate(() => window.__queries);
    assert.equal(queries.length, 4, JSON.stringify(queries));
    assert.match(queries[0], /harbours/);
    assert.match(queries[1], /storms/);
    assert.match(queries[2], /beacons/, 'edited text ran, in queue order');
    assert.match(queries[3], /fog/, 'steer send ran from the queue');
    assert.ok(!queries.some(q => /tides|lighthouses/.test(q)), 'removed/edited-away text never ran');
    const speech = await page.evaluate(() => window.__fixtureSpeech.join(' '));
    assert.ok(!speech.includes('Synthetic answer about write a short poem about harbours'),
      'interrupted answer was not spoken');
    await fx.closeContext(context);
    console.log(`pending-queue ${name} ok; queries:`, queries);
  }
  assert.deepEqual(fx.problems, []);
  console.log('PASS: waiting-requests panel edit/reorder/remove, honest steer queueing and interrupt click-path at desktop and mobile. Browser fixture, not the installed app.');
} finally {
  await fx.close();
}
