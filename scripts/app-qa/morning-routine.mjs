// Actual Settings route against a built frontend; all native calls are synthetic.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../', import.meta.url));
const dist = path.resolve(process.env.DIST_DIR || path.join(root, 'windows/dist'));
const config = JSON.parse(await readFile(path.join(root, 'windows/src-tauri/tauri.conf.json'), 'utf8'));
const types = { '.html':'text/html', '.js':'application/javascript', '.mjs':'application/javascript', '.css':'text/css', '.svg':'image/svg+xml' };
const server = createServer(async (req, res) => {
  if (req.url === '/favicon.ico') { res.statusCode = 204; return res.end(); }
  try {
    const file = path.resolve(dist, decodeURIComponent(new URL(req.url, 'http://localhost').pathname.slice(1)));
    if (!file.startsWith(dist + path.sep)) throw Error('Invalid path');
    res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
    if (file.endsWith('.html')) res.setHeader('Content-Security-Policy', config.app.security.csp);
    res.end(await readFile(file));
  } catch { res.statusCode = 404; res.end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ ...(process.env.CHROMIUM_BIN ? { executablePath: process.env.CHROMIUM_BIN } : { channel:'msedge' }), args:['--no-sandbox'], headless:true });
const out = process.env.SCREENSHOT_DIR;
try {
  if (out) await mkdir(out, { recursive:true });
  for (const width of [1280, 390]) for (const colorScheme of ['light','dark']) {
    const context = await browser.newContext({viewport:{ width,height:width===390?844:900 }, colorScheme, hasTouch:width===390});
    await context.addInitScript(() => {
      window.__calls = [];
      window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener(){} };
      window.__TAURI_INTERNALS__ = {
        transformCallback:()=>1,
        invoke:async (command, args={}) => { window.__calls.push({command,args}); return null; }
      };
    });
    const page = await context.newPage();
    const errors = []; const external = [];
    page.on('pageerror', err => errors.push(err.message));
    page.on('response', response => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
    await page.route('**/*', route => {
      if (!route.request().url().startsWith(origin + '/')) { external.push(route.request().url()); return route.abort(); }
      return route.continue();
    });
    await page.goto(origin + '/settings.html');
    const panel = page.locator('.morning-routine');
    const summary = panel.locator('summary');
    await summary.waitFor();
    await page.waitForFunction(() => window.__calls.length > 0);
    // Wait for existing boot log; do not count its calls as routine actions.
    await page.waitForFunction(() => window.__calls.some(c => JSON.stringify(c.args).includes('settings ready')));
    const baseline = await page.evaluate(() => JSON.stringify({calls:window.__calls, storage:{...localStorage}, session:{...sessionStorage}}));
    await summary.focus();
    await page.keyboard.press('Enter');
    const input = panel.getByLabel('Morning steps (one per line)');
    const preview = panel.getByRole('button',{name:'Preview my steps'});
    await preview.click();
    assert.match(await panel.getByRole('status').innerText(), /Enter 1–12/);
    await input.fill(Array.from({length:13},(_,i)=>'Step '+i).join('\n'));
    await preview.click();
    assert.match(await panel.getByRole('status').innerText(), /Enter 1–12/);
    await input.fill('x'.repeat(181));
    await preview.click();
    assert.match(await panel.getByRole('status').innerText(), /180 characters/);
    const original = 'Open calendar\n\nReview my list <sample>\nRead the plan';
    await input.fill(original);
    await preview.click();
    assert.deepEqual(await panel.locator('li').allTextContents(), ['Open calendar','Review my list <sample>','Read the plan']);
    assert.match(await panel.getByRole('status').innerText(), /no actions run/i);
    const heading = panel.getByRole('heading',{name:'Your morning plan'});
    assert.equal(await heading.evaluate(el=>el===document.activeElement), true);
    await panel.getByRole('button',{name:'Edit steps'}).click();
    assert.equal(await input.inputValue(), original);
    await input.fill('Review my list\nOpen calendar');
    await preview.click();
    await panel.getByRole('button',{name:'Try the checklist myself'}).click();
    const checks = panel.getByRole('checkbox');
    assert.equal(await checks.count(), 2);
    assert.equal(await checks.first().evaluate(el=>el===document.activeElement), true);
    await page.keyboard.press('Space');
    assert.match(await panel.getByRole('status').innerText(), /1 of 2 steps marked by you/);
    await checks.nth(1).check();
    assert.match(await panel.getByRole('status').innerText(), /2 of 2 steps marked by you. Kevo ran nothing/);
    for (const button of await panel.getByRole('button').all()) if (await button.isVisible()) assert.ok((await button.boundingBox()).height >= 44);
    assert.equal(await panel.evaluate(el=>el.scrollWidth <= el.clientWidth),true);
    if (out) await panel.screenshot({path:path.join(out,`morning-${width}-${colorScheme}.png`)});
    // An old, detached checkbox must not update the edit or a new practice.
    await checks.first().evaluate(el=>window.__oldMorningCheck=el);
    await panel.getByRole('button',{name:'Edit steps'}).click();
    await page.evaluate(()=>window.__oldMorningCheck.dispatchEvent(new Event('change')));
    assert.equal(await panel.getByRole('status').innerText(),'');
    await preview.click();
    await panel.getByRole('button',{name:'Try the checklist myself'}).click();
    assert.match(await panel.getByRole('status').innerText(), /0 of 2/);
    await summary.click();
    await summary.click();
    assert.equal(await input.inputValue(), '');
    await input.fill('Temporary coalesced draft');
    await preview.click();
    await panel.evaluate(el=>{el.open=false;el.open=true;});
    await input.waitFor();
    assert.equal(await input.inputValue(),'');
    await input.fill('Practice safe reset');
    await panel.getByRole('button',{name:'Clear draft'}).click();
    assert.equal(await input.inputValue(), '');
    await input.fill('Clear preview directly');
    await preview.click();
    await panel.getByRole('button',{name:'Clear draft'}).click();
    assert.equal(await input.inputValue(),'');
    await input.fill('Temporary private draft');
    await preview.click();
    await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
    assert.equal(await input.inputValue(), '');
    assert.equal(await panel.locator('li').count(),0);
    assert.equal(await page.evaluate(() => JSON.stringify({calls:window.__calls,storage:{...localStorage},session:{...sessionStorage}})),baseline);
    assert.deepEqual(external, []);
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`PASS Settings morning routine ${width} ${colorScheme}`);
  }
} finally {
  await browser.close();
  await new Promise(resolve=>server.close(resolve));
}
