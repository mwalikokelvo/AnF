import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WATCH_PROVIDERS, auditSubscriptions, cleanTitle, loadWatchlist,
  loadSubscriptions, normalizeWatchlist, routesFor, saveSubscriptions,
  saveWatchlist, type WatchStore,
} from '../../shared/domain/legal-watch.js';

test('movie routes rank free-ads, library, public-domain; official hosts only', () => {
  const routes = routesFor('Casablanca', 'movie');
  assert.ok(routes.length >= 7);
  assert.equal(routes[0].tier, 'owned');
  const tiers = routes.map((r) => r.tier);
  assert.ok(tiers.indexOf('library') > tiers.lastIndexOf('free-ads'));
  assert.ok(tiers.indexOf('public-domain') > tiers.lastIndexOf('library'));
  for (const r of routes) {
    if (r.url) assert.match(r.url, /^https:\/\//);
    assert.ok(!/cinejoy|reelix|vidbox/i.test(r.url + r.name), 'no unofficial aggregators');
    assert.ok(r.cost.length > 5 && r.offline.length > 5, 'cost + offline truth stated');
  }
});

test('anime corner: RetroCrush free, Crunchyroll labelled paid last', () => {
  const routes = routesFor('Cowboy Bebop', 'anime');
  const ids = routes.map((r) => r.id);
  assert.ok(ids.includes('retrocrush') && ids.includes('tubi') && ids.includes('hoopla'));
  assert.ok(!ids.includes('kanopy'));
  assert.equal(routes[routes.length - 1].tier, 'official-paid');
  assert.match(routes.find((r) => r.id === 'crunchyroll')!.cost, /Paid/);
});

test('deep search only where proven; title encoded, never injected raw', () => {
  const routes = routesFor('A "quoted" & <title>', 'movie');
  const archive = routes.find((r) => r.id === 'archive')!;
  assert.match(archive.url, /^https:\/\/archive\.org\/search\?query=/);
  assert.ok(!archive.url.includes('<title>'));
  const tubi = routes.find((r) => r.id === 'tubi')!;
  assert.equal(tubi.url, 'https://tubitv.com/movies');
  assert.match(tubi.step, /title copied/);
  assert.equal(cleanTitle('  a\n b  '), 'a b');
  assert.ok(routesFor('', 'tv').filter((r) => r.url).every((r) => r.step.startsWith('Browse')));
});

test('subscription audit: idle savings are exact', () => {
  const a = auditSubscriptions([
    {name: 'Netflix', monthly: 15.49, usedThisMonth: false},
    {name: 'Prime', monthly: 8.99, usedThisMonth: true},
    {name: '', monthly: 99, usedThisMonth: false},
    {name: 'Bad', monthly: -5, usedThisMonth: false},
  ]);
  assert.equal(a.count, 3);
  assert.equal(a.monthlyTotal, 24.48);
  assert.equal(a.idleMonthly, 15.49);
  assert.equal(a.idleYearly, 15.49 * 12);
  assert.deepEqual(a.idle.map((s) => s.name), ['Netflix', 'Bad']);
});

test('watchlist normalizes, dedupes, persists locally', () => {
  const map = new Map<string, string>();
  const store: WatchStore = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
  saveWatchlist(store, [
    {title: 'Spirited Away', kind: 'anime', done: false, status: 'watching'},
    {title: 'spirited away', kind: 'anime', done: true, status: 'done'},
    {title: '  ', kind: 'movie', done: false, status: 'want'},
  ]);
  assert.deepEqual(loadWatchlist(store),
    [{title: 'Spirited Away', kind: 'anime', done: false, status: 'watching'}]);
  assert.deepEqual(normalizeWatchlist('nope'), []);
  assert.equal(WATCH_PROVIDERS.length, 23);
});

test('subscriptions persist locally and normalize', () => {
  const map = new Map<string, string>();
  const store: WatchStore = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
  saveSubscriptions(store, [
    {name: 'Netflix', monthly: 15.49, usedThisMonth: false},
    {name: ' ', monthly: 5, usedThisMonth: true},
  ]);
  assert.deepEqual(loadSubscriptions(store),
    [{name: 'Netflix', monthly: 15.49, usedThisMonth: false}]);
});

test('every legal route class present, ranked owned-first to paid-last', () => {
  const routes = routesFor('Casablanca', 'movie');
  const tiers = [...new Set(routes.map((r) => r.tier))];
  assert.deepEqual(tiers, ['owned', 'free-ads', 'library', 'public-domain', 'creator', 'rent-buy', 'official-paid']);
  const ids = routes.map((r) => r.id);
  for (const id of ['owned', 'antenna', 'pbs', 'school-library', 'creator', 'apple-tv-store', 'netflix']) {
    assert.ok(ids.includes(id), id);
  }
  assert.equal(routes.find((r) => r.id === 'owned')!.url, '');
  assert.match(routes.find((r) => r.id === 'owned')!.step, /your own shelf/);
  const anime = routesFor('Cowboy Bebop', 'anime').map((r) => r.id);
  assert.ok(anime.includes('hidive') && anime.includes('creator'));
});
