import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  EXAMPLE_PILE_ITEMS, confirmAction, movePile,
  proposeAction, sortItem, sortPiles, type PileItem,
} from '../src/workspace/pile-triage.js';

const now = new Date('2026-12-23T15:00:00Z');
const item = (p: Partial<PileItem>): PileItem =>
  ({ id: 'x', kind: 'message', title: 'Hello', source: 'Example data — not connected', ...p });

describe('three-pile triage', () => {
  test('sorts into Needs you / Worth a look / Low with one-line summary and why', () => {
    const needs = sortItem(item({ title: 'Can you approve this?', mentionsYou: true, asksReply: true, unread: true }), now);
    assert.equal(needs.pile, 'needs-you');
    assert.match(needs.why, /mentions you and asks for a reply/);
    assert.ok(!needs.summary.includes('\n'));

    const worth = sortItem(item({ kind: 'task', title: 'Renew the card', dueAt: '2026-12-27T15:00:00Z' }), now);
    assert.equal(worth.pile, 'worth-a-look');
    assert.match(worth.why, /due this week/);

    const low = sortItem(item({ kind: 'notification', title: 'Weekly digest', body: 'FYI, no reply needed.', unread: true }), now);
    assert.equal(low.pile, 'low');
    assert.match(low.why, /FYI/);

    assert.ok(EXAMPLE_PILE_ITEMS.every((i) => i.title.startsWith('Example: ')
      && i.source === 'Example data — not connected'));
    const piles = sortPiles(EXAMPLE_PILE_ITEMS, now);
    assert.ok(piles['needs-you'].length >= 1 && piles.low.length >= 1);
    assert.equal(Object.values(piles).flat().length, EXAMPLE_PILE_ITEMS.length);
    for (const s of Object.values(piles).flat()) {
      assert.ok(s.summary.length > 0 && !s.summary.includes('\n'));
      assert.match(s.why, /^Here because /);
    }
  });

  test('overdue and due-within-a-day need you; quiet items stay low', () => {
    assert.equal(sortItem(item({ kind: 'task', title: 'Pay the bill', dueAt: '2026-12-22T15:00:00Z' }), now).pile, 'needs-you');
    assert.equal(sortItem(item({ kind: 'task', title: 'Pack a bag', dueAt: '2026-12-24T10:00:00Z' }), now).pile, 'needs-you');
    assert.equal(sortItem(item({ kind: 'notification', title: 'Backup finished' }), now).pile, 'low');
  });

  test('sorting and moving never mutate, delete, or archive the source', () => {
    const src = item({ title: 'Can you decide today?', mentionsYou: true, asksReply: true });
    const frozen = { ...src };
    const sorted = sortItem(src, now);
    const moved = movePile(sorted, 'low');
    assert.deepEqual(src, frozen);
    assert.equal(moved.item, src);
    assert.match(moved.why, /you moved it/);
    assert.match(moved.why, /Source unchanged/);
  });

  test('draft is a proposal until confirmed; confirm cannot run twice', () => {
    const proposal = proposeAction(sortItem(item({ title: 'Can you approve this?' }), now));
    assert.equal(proposal.status, 'proposed');
    assert.equal(proposal.sourcePreserved, true);
    assert.throws(() => confirmAction(proposal, false), /Not confirmed/);
    const confirmed = confirmAction(proposal, true);
    assert.equal(confirmed.status, 'confirmed');
    assert.throws(() => confirmAction(confirmed, true), /Already confirmed/);
  });

  test('no AI quota is claimed; local sorting is the whole summary', () => {
    // AI summaries are not connected, so there is no quota to spend.
    assert.equal(sortItem(item({ title: 'Hello' }), now).pile, 'low');
    // A date-only deadline is due through its day, not overdue in it.
    const dueToday = sortItem(item({
      kind: 'task', title: 'Submit report', dueAt: '2026-12-23T00:00:00Z', dueDateOnly: true,
    }), now);
    assert.match(dueToday.why, /due within a day/);
    assert.ok(!dueToday.why.includes('overdue'));
  });

  test('credential-looking text is redacted from summaries and drafts', () => {
    const s = sortItem(item({ title: 'key is sk-abcdefghijklmnop ok' }), now);
    assert.ok(!s.summary.includes('sk-abcdefghijklmnop'));
    assert.match(s.summary, /\[redacted\]/);
    assert.ok(!proposeAction(s).draft.includes('sk-abcdefghijklmnop'));
    // Google-shaped key (synthetic) via the existing secret scanner.
    const g = sortItem(item({ title: `key AIzaSy${'A'.repeat(33)} here` }), now);
    assert.ok(!g.summary.includes('AIzaSy'));
    assert.ok(!proposeAction(g).draft.includes('AIzaSy'));
  });
});
