import assert from 'node:assert/strict';
import test from 'node:test';
import {
  STACK_CATALOG, STACK_OURS, STACK_PLAN, pickStack, stackAgeDays,
  stackCost, stackReceipt,
} from '../../shared/domain/stack-desk';

test('catalogue: 24 picks, 8 categories, sourced + dated', () => {
  assert.equal(STACK_CATALOG.length, 24);
  const cats = new Map<string, string[]>();
  for (const e of STACK_CATALOG) {
    cats.set(e.cat, [...(cats.get(e.cat) ?? []), e.tier]);
    assert.ok(e.source.startsWith('https://'), e.name);
    assert.ok(['adopt', 'consider', 'skip'].includes(e.verdict));
  }
  assert.equal(cats.size, 8);
  for (const tiers of cats.values()) {
    assert.deepEqual([...tiers].sort(), ['best', 'better', 'good']);
  }
  assert.equal(STACK_OURS.length, 8);
  assert.ok(STACK_PLAN.every((s) => s.tap.length > 0));
  assert.equal(stackAgeDays('2026-12-28'), 0);
  assert.ok(stackAgeDays('not-a-date') > 45);
  assert.ok(stackAgeDays('2027-06-01') > 45);
});

test('picker: house rules block pause/tracker/no-free picks', () => {
  const p = pickStack();
  const dep = Object.fromEntries(p.deployment.map((r) => [r.name, r]));
  assert.equal(dep['Cloudflare Pages/Workers'].passes, true);
  assert.equal(dep['AWS Amplify'].passes, false);
  const ana = Object.fromEntries(p.analytics.map((r) => [r.name, r]));
  assert.equal(ana['Google Analytics'].passes, false);
  assert.equal(ana['PostHog'].passes, false);
  const db = Object.fromEntries(p.database.map((r) => [r.name, r]));
  assert.equal(db['Neon'].passes, true);
  assert.equal(db['Supabase'].passes, false);
  const local = pickStack({noSpend: false, trackerFree: false,
    localFirst: true, noCard: false, noPause: false});
  const passing = Object.values(local).flat()
    .filter((r) => r.passes).map((r) => r.name);
  assert.deepEqual(passing, ['Better Auth']);
});

test('cost: egress math, caps, fees', () => {
  const c = stackCost({storedGb: 10, egressGbMonth: 1100, mau: 60000,
    emailsMonth: 3000, emailsDayPeak: 500, eventsMonth: 100000,
    salePrice: 5, salesMonth: 20});
  assert.equal(c.storageMonthlyUsd.s3, 90.23);
  assert.equal(c.storageMonthlyUsd.r2, 0);
  assert.ok(c.storageMonthlyUsd.b2 > 0);
  assert.equal(c.logins.auth0FreeFits, false);
  assert.equal(c.logins.clerkOverageUsd, 220); // $20 Pro base + overage
  assert.equal(c.email.resendFreeFits, false); // daily cap
  assert.equal(c.paymentsMonthlyFeesUsd.paddle, 15);
  assert.equal(c.paymentsMonthlyFeesUsd.dodo, 12);
  assert.throws(() => stackCost({storedGb: -1, egressGbMonth: 0, mau: 0,
    emailsMonth: 0, emailsDayPeak: 0, eventsMonth: 0, salePrice: 0,
    salesMonth: 0}));
});

test('hostile regressions: skip never passes, mailgun monthly, R2 date rate', () => {
  const allOff = pickStack({noSpend: false, trackerFree: false,
    localFirst: false, noCard: false, noPause: false});
  const pay = Object.fromEntries(allOff.payments.map((r) => [r.name, r]));
  assert.equal(pay['Stripe'].passes, false);
  assert.equal(pay['Paddle'].passes, true);
  const noSpend = pickStack({noSpend: true, trackerFree: false,
    localFirst: false, noCard: false, noPause: false});
  assert.ok(noSpend.payments.every((r) => !r.passes));
  const c = stackCost({storedGb: 110, egressGbMonth: 0, mau: 0,
    emailsMonth: 1e9, emailsDayPeak: 100, eventsMonth: 0,
    salePrice: 0, salesMonth: 0}, '2026-12-28');
  assert.equal(c.email.mailgunFreeFits, false);
  assert.equal(c.storageMonthlyUsd.r2, 1.5);
  const c2 = stackCost({storedGb: 110, egressGbMonth: 0, mau: 0,
    emailsMonth: 0, emailsDayPeak: 0, eventsMonth: 0,
    salePrice: 0, salesMonth: 0}, '2027-02-01');
  assert.equal(c2.storageMonthlyUsd.r2, 1.85);
});

test('receipt names manual taps, creates nothing', () => {
  const r = stackReceipt({noSpend: true, trackerFree: true,
    localFirst: false, noCard: false, noPause: true},
    {storedGb: 50, egressGbMonth: 500, mau: 1000, emailsMonth: 3000,
     emailsDayPeak: 100, eventsMonth: 100000, salePrice: 5,
     salesMonth: 20});
  assert.ok(r.includes('Cloudflare Pages/Workers'));
  assert.ok(r.includes('no accounts created'));
});
