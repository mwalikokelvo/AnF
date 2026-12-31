// Study Opening core journey: open shelf -> tap Play -> audio actually
// plays (bundled file, currentTime advances) -> chant ends -> 1-minute
// silence timer runs and completes -> reading prompt appears.
// Browser fixture only (real panel + real bundled audio over local HTTP).
// Not an installed-app/device test.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const root = fileURLToPath(new URL('../../', import.meta.url));
const {build} = createRequire(path.join(root, 'windows/package.json'))('esbuild');
const out = await fs.mkdtemp(path.join(os.tmpdir(), 'study-opening-'));
const shotsDir = process.env.SHOTS_DIR || path.join(root, '.cursor/verification-artifacts');
await fs.mkdir(shotsDir, {recursive: true});
await build({
  stdin: {
    contents: `import {createStudyOpeningPanel} from './src/workspace/study-opening-panel.ts';
const panel=createStudyOpeningPanel(async md=>{document.body.dataset.receipt=md;},m=>{document.body.dataset.notify=m;});
document.body.append(panel);document.body.dataset.ready='1';`,
    resolveDir: path.join(root, 'windows'),
    loader: 'ts',
  },
  bundle: true, format: 'iife', outfile: path.join(out, 'study-opening.js'),
  loader: {'.ogg': 'file'},
});
await fs.writeFile(path.join(out, 'index.html'),
  '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
  '<style>body{font-family:system-ui;margin:16px;max-width:900px}.callout{border:1px solid #888;border-radius:12px;padding:12px;margin:12px 0}.row{display:flex;gap:8px;flex-wrap:wrap}.hint{opacity:.75}</style>' +
  '<body><script src="study-opening.js"></script>');
const types = {'.html': 'text/html', '.js': 'text/javascript', '.ogg': 'audio/ogg'};
const server = http.createServer(async (req, res) => {
  const name = path.basename(decodeURIComponent(req.url.split('?')[0])) || 'index.html';
  try {
    const data = await fs.readFile(path.join(out, name));
    const type = types[path.extname(name)] || 'application/octet-stream';
    const range = /bytes=(\d+)-(\d*)/.exec(req.headers.range || '');
    if (range) {
      const start = Number(range[1]);
      const end = range[2] ? Number(range[2]) : data.length - 1;
      res.writeHead(206, {'content-type': type, 'accept-ranges': 'bytes',
        'content-range': `bytes ${start}-${end}/${data.length}`,
        'content-length': end - start + 1});
      res.end(data.subarray(start, end + 1));
    } else {
      res.writeHead(200, {'content-type': type, 'accept-ranges': 'bytes',
        'content-length': data.length});
      res.end(data);
    }
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/index.html`;
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_BIN || '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
try {
  const page = await browser.newPage({viewport: {width: 1100, height: 900}});
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url);
  await page.waitForSelector('body[data-ready="1"]');
  assert.match(await page.textContent('body'), /No frequency is proven/);
  for (const title of ['Veni Creator Spiritus', 'Veni Sancte Spiritus', 'O Sapientia', 'Salve Regina']) {
    assert.match(await page.textContent('body'), new RegExp(title));
  }
  await page.screenshot({path: path.join(shotsDir, 'study-opening-desktop.png'), fullPage: true});
  // Tap Play on O Sapientia (49 s bundled recording).
  await page.click('button:has-text("Play O Sapientia")');
  await page.waitForFunction(() => {
    const a = document.querySelector('audio');
    return a && !a.paused && a.currentTime > 0.5 && a.duration > 40;
  }, null, {timeout: 15000});
  const playing = await page.evaluate(() => {
    const a = document.querySelector('audio');
    return {paused: a.paused, currentTime: a.currentTime, duration: a.duration, src: a.currentSrc};
  });
  console.log('PLAYING', JSON.stringify(playing));
  assert.ok(playing.duration > 48 && playing.duration < 50.5, `duration ${playing.duration}`);
  // Jump to the end: 'ended' must start the silence timer automatically.
  await page.evaluate(() => { const a = document.querySelector('audio'); a.currentTime = a.duration - 0.3; });
  await page.waitForFunction(() => document.body.textContent.includes('Silence:'), null, {timeout: 10000});
  await page.waitForFunction(() => /Silence: 0:5\d remaining/.test(document.body.textContent), null, {timeout: 10000});
  console.log('SILENCE RUNNING');
  // Fast-forward the page clock: silence must complete and reveal the
  // reading prompt, then the receipt must state both honestly.
  await page.clock.install();
  await page.clock.fastForward(65000);
  await page.waitForFunction(() => document.body.textContent.includes('Silence complete. One minute kept.'));
  await page.waitForFunction(() => document.body.textContent.includes('one-sentence summary'));
  console.log('SILENCE COMPLETE + READING PROMPT');
  await page.click('button:has-text("Save opening receipt")');
  await page.waitForFunction(() => document.body.dataset.receipt?.includes('1 minute completed'));
  console.log('RECEIPT', await page.evaluate(() => document.body.dataset.receipt));
  const mobile = await browser.newPage({viewport: {width: 390, height: 844}});
  await mobile.goto(url);
  await mobile.waitForSelector('body[data-ready="1"]');
  await mobile.screenshot({path: path.join(shotsDir, 'study-opening-mobile.png'), fullPage: true});
  assert.deepEqual(errors, []);
  console.log('STUDY-OPENING QA PASS');
} finally {
  await browser.close();
  server.close();
}
