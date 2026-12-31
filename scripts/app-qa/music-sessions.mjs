import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start, go } from './fixture.mjs';

// Synthetic library only: named queue restore, history threshold/most-played,
// smart-rule search, repeat-N and sleep-by-tracks controls. Desktop + mobile.
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, 'releases/music-sessions-previews');
await mkdir(output, { recursive: true });
const fx = await start();
try {
  for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    await page.locator('[data-view="music"]').waitFor({ state: 'attached' });
    await page.evaluate(async () => {
      const db = await new Promise((resolve, reject) => { const r = indexedDB.open('coucou-audio', 2); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
      const meta = [
        ['Blue Note Synthetic', 'Synthetic Trio', 'Jazz', 1962],
        ['City Signals Synthetic', 'Synthetic Band', 'Rock', 2020],
        ['Quiet Hours Synthetic', 'Synthetic Pianist', 'Classical', 1995],
      ];
      const bytes = new ArrayBuffer(44 + 16000 * 10); const view = new DataView(bytes);
      const text = (at, s) => Array.from(s).forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
      text(0, 'RIFF'); view.setUint32(4, bytes.byteLength - 8, true); text(8, 'WAVE'); text(12, 'fmt ');
      view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
      view.setUint32(24, 8000, true); view.setUint32(28, 16000, true); view.setUint16(32, 2, true);
      view.setUint16(34, 16, true); text(36, 'data'); view.setUint32(40, bytes.byteLength - 44, true);
      const tx = db.transaction('tracks', 'readwrite');
      meta.forEach(([title, artist, genre, year], i) => tx.objectStore('tracks').put({
        id: 'qa-' + i, name: title + '.wav', title, artist, album: 'Synthetic QA', genre, year,
        created: 100 - i, blob: new Blob([bytes], { type: 'audio/wav' }), duration: 200,
      }));
      await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); });
      db.close();
      const now = Date.now();
      localStorage.setItem('anf-online-lookups','0');
      localStorage.setItem('anf-music-player', JSON.stringify({
        position: 0, volume: .7, speed: 1, fade: 0, autoplay: false,
        recent: ['qa-0', 'qa-1'], favorites: ['qa-0'], queue: ['qa-0', 'qa-1', 'qa-2'],
        originalQueue: ['qa-0', 'qa-1', 'qa-2'], shuffle: false, repeat: 'off', sort: 'newest',
        namedQueues: [{ id: 'evening synthetic', name: 'Evening Synthetic', queue: ['qa-0', 'qa-1', 'qa-2'], current: 'qa-1', position: 42, updatedAt: now }],
        historyEvents: [
          { trackId: 'qa-0', at: now - 86400000, seconds: 120 },
          { trackId: 'qa-0', at: now - 3600000, seconds: 90 },
          { trackId: 'qa-1', at: now - 7200000, seconds: 60 },
        ],
        historyMinSeconds: 30, historyMinPercent: 50, repeatCount: 2,
      }));
    });
    await fx.reload(page);
    await go(page, 'music');
    await page.locator('.music-card').first().waitFor();
    // Mock every non-loopback request: neither a privacy regression nor the
    // positive Streaming control can reach a real provider.
    const origin = new URL(page.url()).origin;
    const remote = [];
    await context.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin === origin) return route.continue();
      remote.push(url);
      return route.fulfill({ json: { data: [] }, headers: { 'access-control-allow-origin': '*' } });
    });
    await page.evaluate(() => localStorage.setItem('anf-online-lookups', '1'));
    const search = page.getByLabel('Search music', { exact: true });
    const tab = name => page.getByRole('tab', { name, exact: true });
    const selected = async expected => {
      assert.equal(await tab(expected).getAttribute('aria-selected'), 'true');
    };
    await search.fill('with:SyntheticUnreleasedTrack');
    await search.press('Enter');
    await selected('Music');
    await page.getByText('No local tracks match these smart rules.', { exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: /Search online for/ }).count(), 0);
    await page.screenshot({ path: path.join(output, name + '-music-smart-local-empty.png') });

    await search.fill('genre:jazz year:1960-1969');
    await search.press('Enter');
    await selected('Music');
    await page.locator('.music-card').filter({ hasText: 'Blue Note Synthetic' }).waitFor();
    assert.equal(await page.locator('.music-card').count(), 1);
    await page.screenshot({ path: path.join(output, name + '-music-smart-local-match.png') });
    assert.equal(remote.length, 0, 'Music smart searches must not attempt provider requests');

    // A separate opt-in online query is still sent through the mock.
    await tab('Streaming').click();
    await tab('Audius').click();
    const query = 'Synthetic Online Control';
    await search.fill(query);
    const intercepted = page.waitForResponse(r => {
      const url = new URL(r.url());
      return url.pathname.endsWith('/tracks/search') && url.searchParams.get('query') === query;
    });
    await search.press('Enter');
    await intercepted;
    await selected('Streaming');
    assert.deepEqual(remote.map(url => url.searchParams.get('query')), [query]);
    await search.fill('');
    await tab('Music').click();
    await page.evaluate(() => localStorage.setItem('anf-online-lookups', '0'));
    // Smart rules in search.
    await page.getByLabel('Search music', { exact: true }).fill('genre:jazz year:1960-1969');
    await assert.doesNotReject(async()=>{for(let i=0;i<50&&await page.locator('.music-card').count()!==1;i++)await page.waitForTimeout(100);assert.equal(await page.locator('.music-card').count(),1);});
    await page.getByLabel('Search music', { exact: true }).fill('rating>=4');
    await assert.doesNotReject(async()=>{for(let i=0;i<50&&await page.locator('.music-card').count()!==1;i++)await page.waitForTimeout(100);assert.equal(await page.locator('.music-card').count(),1);});
    await page.getByLabel('Search music', { exact: true }).fill('');
    for(let i=0;i<50&&await page.locator('.music-card').count()!==3;i++)await page.waitForTimeout(100);assert.equal(await page.locator('.music-card').count(),3);
    // Play, open queue: named queue restore + repeat-N + sleep-by-tracks present.
    await page.locator('.music-card-play[aria-label="Play Blue Note Synthetic"]').click();
    await page.locator('.music-player button[aria-label="Pause"]').waitFor();
    assert.equal(await page.getByLabel('Repeat track N times').inputValue(), '2');
    const sleepOptions = await page.getByLabel('Sleep timer').locator('option').allTextContents();
    assert.ok(sleepOptions.includes('After 3 tracks'), sleepOptions.join(','));
    await page.evaluate(()=>{[...document.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')==='Show queue')?.click();});
    await page.getByRole('button', { name: 'Restore queue Evening Synthetic' }).waitFor();
    await page.screenshot({ path: path.join(output, name + '-music-queue.png') });
    await page.evaluate(()=>{[...document.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')==='Restore queue Evening Synthetic')?.click();});
    await page.locator('.music-player strong').filter({hasText:'City Signals'}).first().waitFor();
    // History: threshold + most-played.
    await page.evaluate(()=>{const q=document.querySelector('.music-queue');if(q)q.hidden=true;});
    await page.getByRole('tab', { name: 'History', exact: true }).click();
    await page.getByText('Most played', { exact: true }).waitFor();
    await page.getByText(/Blue Note Synthetic — 2 plays/).waitFor();
    assert.equal(await page.getByLabel('History minimum seconds').inputValue(), '30');
    await page.screenshot({ path: path.join(output, name + '-music-history.png') });
    await fx.closeContext(context);
    console.log('PASS ' + name);
  }
  assert.deepEqual(fx.problems, []);
  console.log('PASS: music sessions synthetic QA desktop+mobile');
} finally {
  await fx.close();
}
