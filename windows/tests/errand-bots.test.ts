import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  approveRefundDraft, cleanErrandLink, listingClues, markRefundSent,
  planSessionStop, recordRefundReply, recordSale, sessionReceipt,
  startPriceWatch, startRefundCase, verifySessionStopped,
} from '../src/workspace/errand-bots.js';

describe('errand bots', () => {
  test('clues + queries from pasted text, tracking stripped', () => {
    const w = startPriceWatch('https://www.tiktok.com/t/EXAMPLE/?utm_source=x&igsh=y',
      'Touring 123 Example Ave! 3 bed 2 bath 1,800 sqft listed at $900,000', 'Anytown');
    assert.equal(w.link, 'https://www.tiktok.com/t/EXAMPLE/');
    assert.deepEqual(w.clues.addresses, ['123 Example Ave']);
    assert.deepEqual([w.clues.beds, w.clues.baths, w.clues.sqft], [3, 2, 1800]);
    assert.match(w.queries[0], /"123 Example Ave" Anytown/);
    const r = recordSale(w, 950000);
    assert.deepEqual([r.delta, r.deltaPct, w.status], [50000, 5.6, 'done']);
    assert.throws(() => cleanErrandLink('ftp://x.example'), /http/);
    assert.equal(listingClues('sold $1.2m').prices[0], 1200000);
  });

  test('refund: exact-draft approval, cap, voucher closes, denial does not', () => {
    const c = startRefundCase('Example Chicken Co.', 'Biscuits were missing.', 'receipt.jpg');
    assert.throws(() => markRefundSent(c), /approval/);
    approveRefundDraft(c);
    c.draft += ' edited';
    assert.throws(() => markRefundSent(c), /approval/); // edit revokes
    c.draft = c.draft.replace(' edited', '');
    markRefundSent(c);
    assert.equal(c.sends, 1);
    assert.equal(recordRefundReply(c, 'Can you confirm the order number?'), false);
    assert.equal(c.status, 'awaiting_approval');
    approveRefundDraft(c); markRefundSent(c);
    assert.equal(recordRefundReply(c, 'Two free meal vouchers sent. Code MEAL-0000. Case closed.'), true);
    assert.deepEqual([c.status, c.resolutionCodes], ['done', ['MEAL-0000']]);
    const d = startRefundCase('Other', 'Cold food.', 'r.jpg');
    approveRefundDraft(d); markRefundSent(d);
    assert.equal(recordRefundReply(d, 'We cannot offer a refund.'), false);
    assert.notEqual(d.status, 'done');
    for (const reply of ['Refund denied.', 'Your refund request was denied. Case closed.',
      'We cannot offer a free meal.', 'No replacement sent.',
      'Regarding your refund, please send the receipt.',
      'We are reviewing your voucher request.', 'We have not refunded you.',
      "We didn't send free meal vouchers.", 'Refund issued? No.',
      'Refund approved? Not yet.', 'If a refund issued, it would take 5 days.',
      'Credit issued in error and reversed.', 'Have you been refunded?',
      'Was a refund issued? Unfortunately no.', 'Refund approved pending review.',
      'Credit issued was a mistake.', 'Voucher sent? Check spam - actually no.',
      'Should we mark refund issued?', 'Made it right?',
      'Mistakenly refunded you.', 'Accidentally refunded you.',
      'Refund issued accidentally.', 'Refund issued incorrectly.',
      'Mistaken refund issued.', 'Refund issued wrongfully.',
      'Refund issued by oversight.']) {
      const e = startRefundCase('Shop', 'Missing.', 'r.jpg');
      approveRefundDraft(e); markRefundSent(e);
      assert.equal(recordRefundReply(e, reply), false, reply);
      assert.notEqual(e.status, 'done', reply);
    }
    const f = startRefundCase('Shop', 'Missing.', 'r.jpg');
    assert.throws(() => recordRefundReply(f, 'Refund issued.'), /only after a send/);
    assert.throws(() => startRefundCase('X', '', ''), /nothing invented/);
  });

  test('session stopper: buffer, receipt, unnegated proof only', () => {
    const start = 1_000_000_000;
    const p = planSessionStop('charger', start, 240, 3, 5, start);
    assert.equal(p.stopAt, start + 235 * 60_000);
    assert.match(p.warning, /idle/);
    assert.deepEqual(
      [sessionReceipt(p, p.stopAt).minutesEarly, sessionReceipt(p, p.stopAt).overageCost], [5, 0]);
    assert.equal(sessionReceipt(p, start + 300 * 60_000).overageCost, 3);
    assert.throws(() => planSessionStop('x', start, 10, 0, 10, start), /buffer/);
    assert.equal(verifySessionStopped('Not Charging', 'Status: Not Charging'), true);
    assert.equal(verifySessionStopped('Cancelled', 'Not cancelled yet'), false);
    assert.equal(verifySessionStopped('Cancelled', 'Cancelled? No, still charging'), false);
    assert.equal(verifySessionStopped('Stop', 'Stopping failed'), false);
    assert.equal(planSessionStop('x', start, 240, null, 5, start).ratePerHour, null);
    assert.equal(sessionReceipt(planSessionStop('x', start, 240, null, 5, start), start).overageCost, null);
    assert.throws(() => planSessionStop('x', start, 10, null, 5, start + 999_000), /already over/);
    assert.equal(verifySessionStopped('', 'Cancelled'), false);
  });
});
