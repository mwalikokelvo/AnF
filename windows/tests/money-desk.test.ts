import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTOMATION_STEPS, COMPARISON, MONEY_CATALOG, MONEY_CHECKED,
  MONEY_DISCLAIMER, NASI_YEARS, STEWARDSHIP_NOTE, adviceGuard,
  checklistReceipt, feeDrag, moneyAgeDays, moneyReceipt, moneyStale,
  planBaskets, scamCheck, timingMiss,
} from '../../shared/domain/money-desk';

test('catalogue: baskets, sources, checked dates, claim-check facts', () => {
  assert.equal(MONEY_CATALOG.length, 8);
  for (const b of ['kenya-bonds', 'kenya-shares', 'global', 'us'])
    assert.ok(MONEY_CATALOG.some((e) => e.basket === b), b);
  for (const e of MONEY_CATALOG) {
    assert.match(e.source, /^https:\/\//);
    assert.equal(e.checked, MONEY_CHECKED);
  }
  const all = JSON.stringify(MONEY_CATALOG);
  for (const fact of ['50,000', 'DhowCSD', '1.84%', 'Nominee', '1,249',
    '23 developed', '0.25%', '72.85%', 'coupon', 'rediscount',
    'tax-free', 'broker'])
    assert.ok(all.includes(fact), fact);
  assert.equal(moneyAgeDays('2026-12-28'), 0);
  assert.equal(moneyStale('2026-12-28'), false);
  assert.equal(moneyStale('2027-03-01'), true);
  assert.equal(moneyStale('not-a-date'), true);
});

test('planner: user split arithmetic, warnings, never recommends', () => {
  const p = planBaskets({bonds: 50000, shares: 20000, global: 30000});
  assert.equal(p.total, 100000);
  assert.deepEqual(p.rows.map((r) => r.pct), [50, 20, 30]);
  assert.match(p.note, /does not recommend any split/);
  assert.match(p.note, /NOT financial advice/);
  const small = planBaskets({bonds: 10000, shares: 0, global: 0});
  assert.ok(small.warnings.some((w) => w.includes('50,000')));
  assert.throws(() => planBaskets({bonds: 0, shares: 0, global: 0}));
  assert.throws(() => planBaskets({bonds: -1, shares: 0, global: 0}));
  assert.throws(() => planBaskets({bonds: NaN, shares: 0, global: 0}));
  assert.throws(() =>
    planBaskets({bonds: Infinity, shares: 0, global: 0}));
});

test('fee drag exact figures, both conventions labelled', () => {
  const input = {principal: 100000, grossPct: 12, years: 20,
    feeAPct: 2.5, feeBPct: 0.3};
  const net = feeDrag(input);
  assert.equal(net.a, 614161);
  assert.equal(net.b, 914247);
  assert.equal(net.noFee, 964629);
  assert.equal(net.difference, 300086);
  assert.match(net.convention, /net return = gross/);
  const assets = feeDrag(input, 'assets');
  assert.equal(assets.a, 581370);
  assert.equal(assets.b, 908372);
  assert.match(assets.convention, /% of assets/);
  const monthly = feeDrag({...input, principal: 0, monthly: 1000,
    years: 10});
  assert.equal(monthly.contributed, 120000);
  assert.ok(monthly.b > monthly.a && monthly.a > 120000);
});

test('fee drag hostile inputs', () => {
  const base = {principal: 100000, grossPct: 12, years: 20,
    feeAPct: 2.5, feeBPct: 0.3};
  assert.throws(() => feeDrag({...base, principal: -1}));
  assert.throws(() => feeDrag({...base, grossPct: NaN}));
  assert.throws(() => feeDrag({...base, years: 2.5}));
  assert.throws(() => feeDrag({...base, years: -1}));
  assert.throws(() => feeDrag({...base, feeAPct: -0.1}));
  assert.throws(() => feeDrag({...base, monthly: -5}));
  assert.throws(() => feeDrag({...base, principal: 0}));
  // Fee above gross: labelled model still computes (shrinks), fee at
  // gross+100 wipes the growth factor and is refused, never NaN.
  const shrinks = feeDrag({...base, feeAPct: 15});
  assert.ok(shrinks.a < 100000 && Number.isFinite(shrinks.a));
  assert.throws(() => feeDrag({...base, feeAPct: 112}));
  assert.throws(() => feeDrag({...base, feeAPct: 200}, 'assets'));
  assert.throws(() => feeDrag({...base, grossPct: 1000000, years: 100,
    feeAPct: 0, feeBPct: 0}));
});

test('timing miss: NASI sequence compounds +12.1%, best/worst shown', () => {
  assert.deepEqual(NASI_YEARS.map((y) => y.pct),
    [-23.42, -27.7, 34.06, 51.10]);
  const t = timingMiss(100000);
  assert.equal(t.stayedIn, 112155);
  assert.ok(Math.abs(t.compoundPct - 12.1) <= 0.1, String(t.compoundPct));
  assert.equal(t.bestYear, 2025);
  assert.equal(t.worstYear, 2023);
  assert.equal(t.missedBest, 74225);
  assert.equal(t.missedWorst, 155124);
  assert.match(t.note, /78\.8% of US active large-cap/);
  assert.match(t.note, /92\.9% over 20 years/);
  assert.match(t.note, /dividends excluded/);
  assert.throws(() => timingMiss(0));
  assert.throws(() => timingMiss(-100));
  assert.throws(() => timingMiss(NaN));
});

test('comparison table carries Kenya tax assumptions', () => {
  const all = JSON.stringify(COMPARISON);
  for (const fact of ['15% (<10yr)', '10% (≥10yr)', '0% IFB',
    '5% qualifying resident', 'CGT-exempt', 'exempt itself',
    'deemed tax-paid', '72.85%'])
    assert.ok(all.includes(fact), fact);
});

test('automation checklist state + receipt export', () => {
  assert.ok(AUTOMATION_STEPS.some((s) => s.id === 'emergency-first'));
  assert.ok(AUTOMATION_STEPS.some((s) => s.id === 'payday'));
  const r = checklistReceipt({'emergency-first': true, payday: true});
  assert.match(r, /\[x\] Emergency fund first/);
  assert.match(r, /Done: 2\/6/);
  assert.match(r, /NOT financial advice/);
  assert.match(r, /Nothing was sent/);
});

test('scam guard verdicts and report steps, sends nothing', () => {
  const none = {guaranteedReturns: false, tipsterChat: false,
    personalMpesa: false, urgency: false, unlicensed: false,
    secrecy: false};
  assert.equal(scamCheck(none).level, 'no-flags');
  assert.equal(scamCheck({...none, urgency: true}).level, 'caution');
  const stop = scamCheck({...none, guaranteedReturns: true,
    tipsterChat: true, personalMpesa: true});
  assert.equal(stop.level, 'stop');
  assert.equal(stop.flags.length, 3);
  const steps = stop.steps.join(' ');
  assert.match(steps, /CMA/);
  assert.match(steps, /NSE/);
  assert.match(steps, /sends nothing/);
  assert.equal(scamCheck({...none, personalMpesa: true}).level, 'stop');
});

test('no-advice copy guard over all desk copy', () => {
  const copy = [MONEY_DISCLAIMER, STEWARDSHIP_NOTE,
    JSON.stringify(MONEY_CATALOG), JSON.stringify(COMPARISON),
    JSON.stringify(AUTOMATION_STEPS),
    planBaskets({bonds: 1, shares: 1, global: 1}).note,
    timingMiss().note,
    feeDrag({principal: 1, grossPct: 1, years: 1, feeAPct: 1,
      feeBPct: 0}).note,
    scamCheck({guaranteedReturns: true, tipsterChat: true,
      personalMpesa: true, urgency: true, unlicensed: true,
      secrecy: true}).verdict];
  assert.deepEqual(adviceGuard(copy), []);
  assert.match(MONEY_DISCLAIMER, /Education only — NOT financial advice/);
  assert.match(STEWARDSHIP_NOTE, /interpretation is open/);
  assert.match(STEWARDSHIP_NOTE, /endorses nothing/);
  // Guard itself catches advice slipping in.
  assert.equal(adviceGuard(['You should invest in bonds']).length, 1);
  assert.equal(adviceGuard(['We recommend a split']).length, 1);
});

test('receipt bundles plan, fee math, checklist, disclaimer', () => {
  const r = moneyReceipt(
    planBaskets({bonds: 50000, shares: 20000, global: 30000}),
    feeDrag({principal: 100000, grossPct: 12, years: 20,
      feeAPct: 2.5, feeBPct: 0.3}), {boring: true});
  assert.match(r, /614161/);
  assert.match(r, /914247/);
  assert.match(r, /No money moved, no account opened, nothing sent/);
});
