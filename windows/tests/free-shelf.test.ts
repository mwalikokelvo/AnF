import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  BANNED_DOMAINS, BOOKMARKS_LABEL, FREE_SHELF, FREE_SHELF_DISCLAIMER,
  SHELF_CATEGORIES, classifyLinkStatus, exportBookmarks,
  importBookmarks, isBannedUrl, isStale, linkCheckBlocked,
  JUNK_NAMES, SHELF_PAGE_SIZE, linkStatusLabel,
  makeBookmark, paginateShelf, searchShelf, validateBookmarkUrl,
  validateCatalogue,
} from '../../shared/domain/free-shelf';

test('catalogue ships 500-800 legit entries across every category', () => {
  assert.ok(FREE_SHELF.length >= 500 && FREE_SHELF.length <= 850,
    String(FREE_SHELF.length));
  assert.deepEqual(validateCatalogue(), []);
  for (const c of SHELF_CATEGORIES)
    assert.ok(FREE_SHELF.some((e) => e.category === c), c);
  assert.match(FREE_SHELF_DISCLAIMER, /No piracy/);
});

test('banned piracy domains never ship, subdomains included', () => {
  assert.ok(BANNED_DOMAINS.length >= 25);
  for (const e of FREE_SHELF) assert.equal(isBannedUrl(e.url), false, e.id);
  assert.equal(isBannedUrl('https://thepiratebay.org/x'), true);
  assert.equal(isBannedUrl('https://mirror.annas-archive.org/x'), true);
  assert.equal(isBannedUrl('https://www.z-lib.org/'), true);
  assert.equal(isBannedUrl('not a url'), true);
  // The free-resource index itself never ships: it mixes legit
  // free with piracy, so only curated official sites are listed.
  assert.ok(BANNED_DOMAINS.includes('fmhy.net'));
  assert.equal(isBannedUrl('https://fmhy.net/'), true);
  assert.equal(isBannedUrl('https://www.fmhy.net/video'), true);
  assert.equal(isBannedUrl('https://beginners.fmhy.net/'), true);
  for (const e of FREE_SHELF)
    assert.ok(!/fmhy/i.test(e.url + e.blurb), e.id);
  const indexPoison = [...FREE_SHELF, {...FREE_SHELF[0],
    id: 'poison-index', url: 'https://fmhy.net/'}];
  assert.ok(validateCatalogue(indexPoison)
    .some((p) => p.includes('banned piracy-class')));
  const poisoned = [...FREE_SHELF, {...FREE_SHELF[0],
    id: 'poison', url: 'https://sci-hub.se/10.1/x'}];
  assert.ok(validateCatalogue(poisoned)
    .some((p) => p.includes('banned piracy-class')));
});

test('honest labels: https, cost truth, download only PD/CC/OSS', () => {
  for (const e of FREE_SHELF) {
    assert.ok(e.url.startsWith('https://'), e.id);
    assert.ok(['2026-12-30', '2026-12-31'].includes(e.checked), e.id);
    if (e.downloadAllowed)
      assert.ok(['public-domain', 'cc', 'open-source']
        .includes(e.licence), e.id);
    if (e.cost === 'account') assert.equal(e.accountNeeded, true, e.id);
  }
  const lying = [{...FREE_SHELF[0], id: 'x', licence: 'freemium' as const,
    downloadAllowed: true}];
  assert.ok(validateCatalogue(lying)
    .some((p) => p.includes('downloadAllowed only')));
});

test('search + category/licence/cost filters + sort work', () => {
  const rae = searchShelf({text: 'rae'});
  assert.ok(rae.some((e) => e.id === 'rae'));
  assert.ok(searchShelf({category: 'spanish'})
    .every((e) => e.category === 'spanish'));
  assert.ok(searchShelf({licence: 'open-source', cost: 'free'})
    .every((e) => e.licence === 'open-source' && e.cost === 'free'));
  assert.equal(searchShelf({text: 'zzz-no-match'}).length, 0);
  const byCat = searchShelf({sort: 'category'});
  assert.equal(byCat[0].category, 'ai');
  const byName = searchShelf({});
  assert.deepEqual(byName.map((e) => e.name),
    [...byName.map((e) => e.name)].sort((a, b) => a.localeCompare(b)));
});

test('stale flag after 45 days, fresh before', () => {
  const e = FREE_SHELF[0];
  assert.equal(isStale(e, '2026-12-30'), false);
  assert.equal(isStale(e, '2027-02-13'), false);
  assert.equal(isStale(e, '2027-02-14'), true);
  assert.equal(isStale({...e, checked: 'bogus'}, '2026-12-30'), true);
});

test('link checker never fakes green', () => {
  assert.equal(classifyLinkStatus({status: 200}), 'reachable');
  assert.equal(classifyLinkStatus({status: 404}), 'unreachable');
  assert.equal(classifyLinkStatus({status: 410}), 'unreachable');
  assert.equal(classifyLinkStatus({status: 403}), 'unknown');
  assert.equal(classifyLinkStatus({status: 429}), 'unknown');
  assert.equal(classifyLinkStatus({opaque: true}), 'unknown-cors');
  assert.equal(classifyLinkStatus({networkError: true}), 'unreachable');
  assert.match(linkStatusLabel('unknown-cors'), /unknown-CORS/);
});

test('bookmarks: add validates, duplicates and scripts rejected', () => {
  assert.match(BOOKMARKS_LABEL, /not shipped, not vetted/);
  const ok = makeBookmark('Mine', 'https://example.org/a', '2026-12-30');
  assert.ok(ok.bookmark);
  assert.ok(makeBookmark('x', 'javascript:alert(1)', '2026-12-30').error);
  assert.ok(makeBookmark('x', 'data:text/html,hi', '2026-12-30').error);
  assert.ok(makeBookmark('x', 'https://u:p@example.org/', '2026-12-30')
    .error);
  assert.ok(makeBookmark('again', 'https://example.org/a', '2026-12-30',
    [ok.bookmark!]).error);
  assert.equal(validateBookmarkUrl('https://example.org/'), null);
});

test('bookmark export/import round-trips and re-validates', () => {
  const a = makeBookmark('A', 'https://example.org/a', '2026-12-30')
    .bookmark!;
  const json = exportBookmarks([a]);
  const back = importBookmarks(json);
  assert.equal(back.added, 1);
  assert.equal(back.bookmarks[0].url, a.url);
  const dirty = JSON.stringify({bookmarks: [
    {name: 'ok', url: 'https://example.org/b', added: '2026-12-30'},
    {name: 'evil', url: 'javascript:alert(1)'},
    {name: 'dup', url: 'https://example.org/b'},
    {name: 'junk'},
  ]});
  const r = importBookmarks(dirty);
  assert.equal(r.added, 1);
  assert.equal(r.skipped, 3);
  assert.ok(importBookmarks('not json').error);
  assert.ok(importBookmarks('{"nope":1}').error);
});

test('bookmark ids unique under hash collision (Aa vs BB)', () => {
  const a = makeBookmark('a', 'https://example.org/Aa', '2026-12-30')
    .bookmark!;
  const b = makeBookmark('b', 'https://example.org/BB', '2026-12-30', [a])
    .bookmark!;
  assert.notEqual(a.id, b.id);
});

test('max-size bookmark collection survives export/import reload', () => {
  const many = [];
  for (let i = 0; i < 500; i++) {
    const made = makeBookmark('n'.repeat(120),
      `https://example.org/${i}/${'x'.repeat(900)}`, '2026-12-30', many);
    assert.ok(made.bookmark, String(i));
    many.push(made.bookmark!);
  }
  const back = importBookmarks(exportBookmarks(many));
  assert.equal(back.error, undefined);
  assert.equal(back.added, 500);
  assert.ok(makeBookmark('x',
    'https://example.org/' + 'y'.repeat(1100), '2026-12-30').error);
});

test('CSP-closed hosts report unknown, never false unreachable', () => {
  assert.equal(linkCheckBlocked('https://huggingface.co/'), true);
  assert.equal(linkCheckBlocked('https://www.gutenberg.org/'), false);
});

test('verify-on-site/check honesty: unknown never dressed as free', () => {
  const unknown = FREE_SHELF.filter((e) => e.licence === 'verify-on-site');
  assert.ok(unknown.length > 100, String(unknown.length));
  for (const e of unknown) {
    assert.equal(e.cost, 'check', e.id);
    assert.equal(e.downloadAllowed, false, e.id);
    assert.match(e.blurb, /not verified/, e.id);
  }
  for (const e of FREE_SHELF)
    if (e.cost === 'check') assert.equal(e.licence, 'verify-on-site', e.id);
  const dressed = [{...FREE_SHELF[0], id: 'x',
    licence: 'verify-on-site' as const, cost: 'free' as const}];
  assert.ok(validateCatalogue(dressed)
    .some((p) => p.includes('go together')));
});

test('no junk names, no duplicate urls, poison caught', () => {
  for (const e of FREE_SHELF)
    assert.ok(!JUNK_NAMES.includes(e.name.trim().toLowerCase()), e.id);
  const urls = FREE_SHELF.map((e) => e.url.toLowerCase()
    .replace('://www.', '://').replace(/\/$/, ''));
  assert.equal(new Set(urls).size, urls.length);
  const dup = [...FREE_SHELF, {...FREE_SHELF[0], id: 'dup-url'}];
  assert.ok(validateCatalogue(dup)
    .some((p) => p.includes('duplicate url')));
  const junk = [{...FREE_SHELF[0], id: 'junk', name: 'Demo'}];
  assert.ok(validateCatalogue(junk)
    .some((p) => p.includes('junk/generic name')));
});

test('pagination renders one 50-row slice, clamped', () => {
  assert.equal(SHELF_PAGE_SIZE, 50);
  const all = searchShelf({});
  const p1 = paginateShelf(all, 1);
  assert.equal(p1.slice.length, 50);
  assert.equal(p1.total, FREE_SHELF.length);
  assert.equal(p1.pages, Math.ceil(FREE_SHELF.length / 50));
  const last = paginateShelf(all, 9999);
  assert.equal(last.page, last.pages);
  assert.ok(last.slice.length >= 1 && last.slice.length <= 50);
  assert.equal(paginateShelf(all, 0).page, 1);
  assert.equal(paginateShelf([], 3).pages, 1);
  assert.deepEqual(paginateShelf([], 3).slice, []);
  const seen = new Set<string>();
  for (let p = 1; p <= p1.pages; p++)
    for (const e of paginateShelf(all, p).slice) {
      assert.ok(!seen.has(e.id), e.id);
      seen.add(e.id);
    }
  assert.equal(seen.size, FREE_SHELF.length);
});

test('open-source twins + NOCA: verified licence/cost, honest self-host notes', () => {
  const byId = new Map(FREE_SHELF.map((e) => [e.id, e]));
  const twins = {
    twenty: /AGPLv3.*self-host.*enterprise.*commercial.*hosted cloud is paid/,
    bigcapital: /AGPL-3\.0, self-host free/,
    plane: /AGPL-3\.0 self-host via Docker, or free cloud for up to 12 users/,
    handy: /MIT, on-device and offline/,
    activepieces: /MIT core to self-host \(enterprise parts separate\)/,
    appflowy: /AGPL-3\.0, download or self-host free/,
  };
  for (const [id, note] of Object.entries(twins)) {
    const e = byId.get(id);
    assert.ok(e, id);
    assert.equal(e.licence, 'open-source', id);
    assert.equal(e.downloadAllowed, true, id);
    assert.equal(e.checked, '2026-12-31', id);
    assert.match(e.blurb, note, id);
    // Search finds each twin by name (the panel journey).
    assert.ok(searchShelf({text: e.name}).some((x) => x.id === id), id);
  }
  assert.equal(byId.get('handy').cost, 'free');
  for (const id of ['twenty', 'bigcapital', 'plane', 'activepieces', 'appflowy'])
    assert.equal(byId.get(id).cost, 'freemium', `${id}: hosted tier costs, not plain free`);
  const noca = byId.get('nvidia-noca');
  assert.ok(noca);
  assert.match(noca.blurb, /Apache-2\.0.*UNVERIFIED/);
  assert.deepEqual(validateCatalogue(), []);
});
