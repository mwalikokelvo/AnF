import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WATCHLIST_CAP, WATCH_PROVIDERS, addWatchItem, archiveSearchApiUrl,
  auditSubscriptions, cleanTitle, clearWatchLink, cycleWatchStatus,
  filterWatchlist, loadOwned, loadWatchlist, loadSubscriptions, matchOwned,
  normalizeWatchlist, parseArchiveHits, removeWatchItem, routesFor, saveOwned,
  saveSubscriptions, saveWatchlist, setWatchBasis, setWatchStatus,
  validateWhereToWatch, watchKey, watchlistCounts,
  type WatchItem, type WatchStore,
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
  assert.match(tubi.step, /manual search/);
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
    {title: 'Spirited Away', kind: 'anime', done: false, status: 'watching',
      basis: 'licensed', link: 'https://www.crunchyroll.com/series/example'},
    {title: 'spirited away', kind: 'anime', done: true, status: 'done',
      basis: 'own', link: ''},
    {title: '  ', kind: 'movie', done: false, status: 'want',
      basis: 'undecided', link: ''},
  ]);
  assert.deepEqual(loadWatchlist(store),
    [{title: 'Spirited Away', kind: 'anime', done: false, status: 'watching',
      basis: 'licensed', link: 'https://www.crunchyroll.com/series/example'}]);
  assert.deepEqual(normalizeWatchlist('nope'), []);
  assert.equal(WATCH_PROVIDERS.length, 25);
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
  assert.match(routes.find((r) => r.id === 'owned')!.step, /Manual check/);
  const anime = routesFor('Cowboy Bebop', 'anime').map((r) => r.id);
  assert.ok(anime.includes('hidive') && anime.includes('creator'));
});

test('owned shelf: exact match tells the truth, no fuzzy guessing', () => {
  const map = new Map<string, string>();
  const store: WatchStore = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
  saveOwned(store, ['Casablanca', 'casablanca', '  ', 'Spirited Away']);
  assert.deepEqual(loadOwned(store), ['Casablanca', 'Spirited Away']);
  assert.equal(matchOwned(' casablanca ', loadOwned(store)), true);
  assert.equal(matchOwned('Casablanca 2', loadOwned(store)), false);
  const ownedRoute = routesFor('Casablanca', 'movie', loadOwned(store))[0];
  assert.match(ownedRoute.step, /You own/);
  const missRoute = routesFor('Vertigo', 'movie', loadOwned(store))[0];
  assert.match(missRoute.step, /Manual check/);
});

test('split providers link to their own service, never a sibling', () => {
  const routes = routesFor('Casablanca', 'movie');
  assert.equal(routes.find((r) => r.id === 'hulu')!.url, 'https://www.hulu.com/');
  assert.equal(routes.find((r) => r.id === 'peacock')!.url, 'https://www.peacocktv.com/');
  assert.equal(routes.find((r) => r.id === 'disney')!.name, 'Disney+ (your subscription)');
});

test('archive check: API url encoded, hits parsed, junk refused', () => {
  const url = archiveSearchApiUrl('A "quoted" title');
  assert.match(url, /^https:\/\/archive\.org\/advancedsearch\.php\?q=/);
  assert.ok(!url.includes('"quoted"'));
  const hits = parseArchiveHits({response: {docs: [
    {identifier: 'casablanca_1942', title: 'Casablanca'},
    {identifier: '../evil', title: 'Nope'},
    {identifier: 'ok_id-1.2', title: ''},
  ]}});
  assert.deepEqual(hits.map((h) => h.identifier), ['casablanca_1942', 'ok_id-1.2']);
  assert.equal(hits[0].url, 'https://archive.org/details/casablanca_1942');
  assert.deepEqual(parseArchiveHits(null), []);
  assert.deepEqual(parseArchiveHits({response: {docs: 'nope'}}), []);
});

test('where-to-watch links: official hosts only, everything else refused', () => {
  const ok = validateWhereToWatch('https://www.netflix.com/title/123');
  assert.equal(ok.ok, true);
  assert.equal(ok.providerName, 'Netflix (your subscription)');
  // Exact host only: bare-domain and subdomain variants are refused.
  assert.equal(validateWhereToWatch('https://netflix.com/title/123').ok, false);
  assert.equal(validateWhereToWatch('https://help.netflix.com/title/123').ok, false);
  assert.equal(validateWhereToWatch('https://www.youtube.com/watch?v=x').ok, true);
  assert.equal(validateWhereToWatch('https://archive.org/details/example').ok, true);
  assert.equal(validateWhereToWatch('').ok, true);
  assert.equal(validateWhereToWatch('').url, '');
  for (const bad of [
    'http://www.netflix.com/title/123',
    'https://example.com/watch/123',
    'https://netflix.com.evil.example/title/123',
    'https://user:pass@www.netflix.com/title/123',
    'https://www.netflix.com:8443/title/123',
    'https://www.netflix.com/title/123?next=https://example.com/',
    'https://www.netflix.com/title/123?redirect_to=/elsewhere',
    'javascript:alert(1)',
    'not a link',
  ]) {
    const v = validateWhereToWatch(bad);
    assert.equal(v.ok, false, bad);
    assert.equal(v.url, '', bad);
    assert.ok(v.reason.length > 10, bad);
  }
});

test('watchlist basis + link: add, dedupe-update, refuse, filter, counts', () => {
  let r = addWatchItem([], {title: 'Casablanca', kind: 'movie', basis: 'own'});
  assert.equal(r.added, true);
  r = addWatchItem(r.items, {title: 'Vertigo', kind: 'movie', basis: 'licensed',
    link: 'https://tubitv.com/movies/example'});
  assert.equal(r.added, true);
  // Duplicate title+kind updates basis/link instead of a second row.
  r = addWatchItem(r.items, {title: 'casablanca', kind: 'movie', basis: 'licensed',
    link: 'https://www.kanopy.com/example'});
  assert.equal(r.updated, true);
  assert.equal(r.items.length, 2);
  assert.equal(r.items[0].basis, 'licensed');
  assert.match(r.items[0].link, /kanopy/);
  // A refused link refuses the whole add and changes nothing.
  const before = JSON.stringify(r.items);
  const refused = addWatchItem(r.items, {title: 'New Title', kind: 'tv',
    basis: 'licensed', link: 'https://example.org/watch'});
  assert.equal(refused.added, false);
  assert.equal(JSON.stringify(refused.items), before);
  assert.match(refused.reason, /not exactly one of the official service hosts/);
  assert.deepEqual(watchlistCounts(r.items),
    {total: 2, own: 0, licensed: 2, undecided: 0, withLink: 2});
  assert.equal(filterWatchlist(r.items, {basis: 'own'}).length, 0);
  assert.equal(filterWatchlist(r.items, {basis: 'all'}).length, 2);
});

test('old watchlist rows migrate; stored bad links are dropped, never kept', () => {
  const migrated = normalizeWatchlist([
    {title: 'Old Row', kind: 'movie', done: true},
    {title: 'Bad Link', kind: 'tv', done: false, status: 'want',
      basis: 'bogus', link: 'https://example.com/x'},
  ]);
  assert.deepEqual(migrated[0], {title: 'Old Row', kind: 'movie', done: true,
    status: 'done', basis: 'undecided', link: ''});
  assert.equal(migrated[1].basis, 'undecided');
  assert.equal(migrated[1].link, '');
});

test('UGC hosts are labelled honestly; licensed hosts are not', () => {
  const yt = validateWhereToWatch('https://www.youtube.com/watch?v=example');
  assert.equal(yt.ok, true);
  assert.equal(yt.ugc, true);
  assert.match(yt.reason, /user uploads/);
  assert.match(yt.reason, /does not prove/);
  assert.equal(validateWhereToWatch('https://archive.org/details/example').ugc, true);
  assert.equal(validateWhereToWatch('https://www.netflix.com/title/123').ugc, false);
  const r = addWatchItem([], {title: 'Upload', kind: 'tv', basis: 'licensed',
    link: 'https://www.youtube.com/watch?v=example'});
  assert.match(r.reason, /user uploads possible/);
});

test('full watchlist refuses new entries instead of claiming success', () => {
  const full: WatchItem[] = Array.from({length: WATCHLIST_CAP}, (_, i) => ({
    title: `Title ${i}`, kind: 'movie', done: false, status: 'want',
    basis: 'undecided', link: '',
  }));
  const r = addWatchItem(full, {title: 'One More', kind: 'movie', basis: 'own'});
  assert.equal(r.added, false);
  assert.equal(r.updated, false);
  assert.equal(r.items.length, WATCHLIST_CAP);
  assert.ok(!r.items.some((i) => i.title === 'One More'));
  assert.match(r.reason, /full/);
  // Updating an existing row at the cap still works.
  const u = addWatchItem(full, {title: 'Title 0', kind: 'movie', basis: 'own'});
  assert.equal(u.updated, true);
  assert.equal(u.items[0].basis, 'own');
});

test('row actions address rows by key, not object identity', () => {
  // Filtered lists hold copies; acting on a copy's key must still hit
  // the stored row (the identity-based remove/status bug).
  let items = addWatchItem([], {title: 'Casablanca', kind: 'movie',
    basis: 'own', link: 'https://tubitv.com/movies/example'}).items;
  items = addWatchItem(items, {title: 'Vertigo', kind: 'movie',
    basis: 'licensed'}).items;
  const copy = filterWatchlist(items, {basis: 'own'})[0];
  assert.notEqual(copy, items[0]);
  let r = cycleWatchStatus(items, watchKey(copy));
  assert.equal(r.changed, true);
  assert.equal(r.items[0].status, 'watching');
  r = setWatchStatus(r.items, watchKey(copy), 'done');
  assert.equal(r.items[0].done, true);
  r = setWatchBasis(r.items, watchKey(copy), 'licensed');
  assert.equal(r.items[0].basis, 'licensed');
  r = clearWatchLink(r.items, watchKey(copy));
  assert.equal(r.items[0].link, '');
  const removed = removeWatchItem(r.items, watchKey(copy));
  assert.equal(removed.changed, true);
  assert.deepEqual(removed.items.map((i) => i.title), ['Vertigo']);
  assert.equal(removeWatchItem(removed.items, watchKey(copy)).changed, false);
});
