import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SHELF_CATEGORIES, SHELF_PROVIDERS, analyzeMarket, calibration,
  comparePacket, loadJournal, loadQueue, modelRoutes, normalizeQueue,
  parseMarketText, pointsMath, researchShortlist, saveJournal, saveQueue,
  shelfRoutes, type ShelfStore,
} from '../../shared/domain/gatekept-shelf.js';

const store = (): ShelfStore & {map: Map<string, string>} => {
  const map = new Map<string, string>();
  return {map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); }};
};
const ALL_EVIDENCE = {resolutionSource: true, deadlineKnown: true, baseRate: true,
  datedSources: true, liquidityOk: true};

test('every shown category has legal routes; no unofficial destinations', () => {
  assert.equal(SHELF_CATEGORIES.length, 14);
  for (const cat of SHELF_CATEGORIES) {
    const routes = shelfRoutes('Test Title', cat.id);
    assert.ok(routes.length >= 2, `${cat.id} needs routes`);
    for (const r of routes) {
      assert.match(r.url, /^https:\/\//);
      assert.ok(!/yarrlist|soap2|goojara|torrent|popcornmovies/i.test(r.url + r.name),
        `unofficial destination leaked: ${r.name}`);
      assert.ok(r.cost.length > 5 && r.offline.length > 5, 'cost + offline truth');
    }
    const tiers = routes.map((r) => r.tier);
    if (tiers.includes('official-paid')) {
      assert.equal(tiers[tiers.length - 1], 'official-paid', `${cat.id}: paid last`);
    }
  }
  assert.ok(SHELF_PROVIDERS.length >= 30);
});

test('deep search encodes the title; browse routes copy it instead', () => {
  const routes = shelfRoutes('A "quoted" & <title>', 'ebooks');
  const gutenberg = routes.find((r) => r.id === 'gutenberg')!;
  assert.match(gutenberg.url, /^https:\/\/www\.gutenberg\.org\/ebooks\/search\/\?query=/);
  assert.ok(!gutenberg.url.includes('<title>'));
  const libby = routes.find((r) => r.id === 'libby')!;
  assert.equal(libby.url, 'https://libbyapp.com/');
  assert.match(libby.step, /title copied/);
  assert.ok(shelfRoutes('', 'games').every((r) => r.step.startsWith('Browse')));
});

test('queue normalizes, dedupes, persists locally', () => {
  const s = store();
  saveQueue(s, [
    {title: 'Spirited Away', category: 'anime', done: false},
    {title: 'spirited away', category: 'anime', done: true},
    {title: '  ', category: 'games', done: false},
  ]);
  assert.deepEqual(loadQueue(s), [{title: 'Spirited Away', category: 'anime', done: false}]);
  assert.deepEqual(normalizeQueue('nope'), []);
});

test('model shelf: every kind routed, local first, privacy labelled', () => {
  for (const kind of ['official','budget','search','image','video','audio','programming'] as const) {
    const routes = modelRoutes(kind);
    assert.ok(routes.length >= 2, kind);
    for (const r of routes) assert.ok(r.cost && r.truth && r.privacy);
  }
  assert.equal(modelRoutes('official')[0].privacy, 'local');
  assert.match(comparePacket('Explain tides', 'official'), /PROMPT:\nExplain tides/);
  assert.match(comparePacket('', 'image'), /type the prompt first/);
});

test('points math exposes metered access, exact arithmetic', () => {
  const free = pointsMath(0, 1000);
  assert.equal(free.messagesPerPeriod, 0); // 300 reported points < 1000/msg
  assert.match(free.verdict, /not unlimited/);
  const starter = pointsMath(1, 1000);
  assert.equal(starter.messagesPerPeriod, 10);
  assert.equal(starter.monthlyMessages, 300);
  assert.equal(starter.costPer1000Messages, 4.99 / 300 * 1000);
  const premium = pointsMath(2, 1000);
  assert.equal(premium.monthlyMessages, 660);
  assert.match(premium.note, /no rollover/);
  assert.equal(pointsMath(99, 0).plan, '8.25M points/month'); // clamped, never crashes
});

test('market parser reads screenshot-style text', () => {
  const parsed = parseMarketText(
    'Anthropic IPO Closing Market Cap <$1.25T?\nBuy Yes 4.9¢\nNo 96.5¢\nAmount $0\nTrade');
  assert.match(parsed.question, /Anthropic IPO/);
  assert.equal(parsed.yesCents, 4.9);
  assert.equal(parsed.noCents, 96.5);
  assert.equal(parseMarketText('Will X happen? Yes $0.40 No $0.61').yesCents, 40);
  assert.deepEqual(parseMarketText('hello'), {question: '', yesCents: null, noCents: null});
});

test('market verdict: PASS without evidence, YES only with edge+evidence', () => {
  const thin = analyzeMarket({question: 'Will it rain?', side: 'yes', priceCents: 40,
    userProb: 0.6, stake: 10, feePct: 0,
    evidence: {...ALL_EVIDENCE, baseRate: false, datedSources: false}});
  assert.equal(thin.verdict, 'PASS');
  assert.ok(thin.reasons.some((r) => /Evidence 3\/5/.test(r)));

  const noProb = analyzeMarket({question: 'Will it rain?', side: 'yes', priceCents: 40,
    userProb: null, stake: 10, feePct: 0, evidence: ALL_EVIDENCE});
  assert.equal(noProb.verdict, 'PASS');
  assert.equal(noProb.expectedValue, null);

  const good = analyzeMarket({question: 'Will it rain?', side: 'yes', priceCents: 40,
    userProb: 0.6, stake: 10, feePct: 1, evidence: ALL_EVIDENCE});
  assert.equal(good.verdict, 'YES');
  assert.equal(good.shares, 25);
  assert.equal(good.payoutIfWin, 25);
  assert.equal(good.profitIfWin, 25 - 10 - 0.1);
  assert.equal(good.expectedValue, 0.6 * 25 - 10 - 0.1);
  assert.ok(Math.abs((good.edge ?? 0) - 0.2) < 1e-9);

  const noEdge = analyzeMarket({question: 'Will it rain?', side: 'no', priceCents: 60,
    userProb: 0.61, stake: 10, feePct: 2, evidence: ALL_EVIDENCE});
  assert.equal(noEdge.verdict, 'PASS'); // 1pt edge < fees + buffer
});

test('paper journal: calibration, Brier, shortlist, persistence', () => {
  const s = store();
  const entries = [
    {question: 'A?', side: 'yes' as const, priceCents: 40, userProb: 0.6, stake: 10, settled: true, won: true},
    {question: 'B?', side: 'no' as const, priceCents: 50, userProb: 0.5, stake: 10, settled: true, won: false},
    {question: 'C?', side: 'yes' as const, priceCents: 30, userProb: 0.7, stake: 5, settled: false, won: null},
  ];
  saveJournal(s, entries);
  assert.deepEqual(loadJournal(s), entries);
  const cal = calibration(entries);
  assert.equal(cal.settled, 2);
  assert.ok(Math.abs((cal.brier ?? 0) - ((0.4 ** 2) + (0.5 ** 2)) / 2) < 1e-9);
  assert.equal(cal.paperPnl, 15 - 10);
  assert.deepEqual(researchShortlist(entries).map((e) => e.question), ['C?']);
  assert.equal(calibration([]).brier, null);
});
