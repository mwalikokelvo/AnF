import test from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error plain ESM on purpose: node runs it with no build step
import {
  checkAction, createLoopState, exportLedger, observe, requestDisable,
  requestEnable, rollback, runCycle,
} from '../../shared/domain/self-improve-loop.mjs';
// @ts-expect-error plain ESM eval gate, reused not duplicated
import {digestCases, evaluatePromotion} from '../../shared/domain/self-improvement.mjs';

const AT = '2026-12-28T06:45:00Z';
const cycle = (state: any, settings: any, extra: any = {}) => runCycle(state, {
  at: AT, settings, proposerId: 'loop-proposer', reviewerId: 'loop-hostile-reviewer',
  evaluatePromotion, digestCases,
  signal: {kind: 'failed-check', detail: 'honesty receipts missing'},
  ...extra,
});

test('default ON in the buildup: fresh and never-turned-off states run', () => {
  assert.equal(createLoopState().enabled, true);
  assert.equal(createLoopState(null).enabled, true);
  assert.equal(createLoopState({ledger: []}).enabled, true);
  assert.equal(createLoopState({enabled: false}).enabled, false); // only explicit owner-off persists
});

test('synthetic weakness: detect -> propose -> hostile review -> fix -> proof -> ledger', () => {
  const state = createLoopState();
  const settings = {honestyReceipts: false, wakeBufferMinutes: 10, theme: 'glass'};
  const r = cycle(state, settings);
  assert.equal(r.status, 'applied');
  assert.equal(r.settings.honestyReceipts, true);
  assert.equal(r.settings.theme, 'glass'); // guard: other settings untouched
  const row = state.ledger.at(-1);
  assert.equal(row.stage, 'fix-applied');
  assert.equal(row.verdict, 'keep'); // existing eval gate graded it
  assert.match(row.proof, /not proposer/);
  assert.ok(row.snapshot); // rollback snapshot recorded
  assert.match(exportLedger(state), /self-improvement-ledger/);
});

test('rollback restores the snapshot', () => {
  const state = createLoopState();
  const r = cycle(state, {honestyReceipts: false, wakeBufferMinutes: 10});
  assert.equal(r.settings.honestyReceipts, true);
  const back = rollback(state, r.receipt.seq, {at: AT});
  assert.equal(back.ok, true);
  assert.equal(back.settings.honestyReceipts, false);
  assert.equal(state.ledger.at(-1).outcome, 'rolled-back');
});

test('agent cannot opt itself out; owner-permitted disable works and stops the loop', () => {
  const state = createLoopState();
  const refused = requestDisable(state, {by: 'agent', at: AT, reason: 'loop is inconvenient'});
  assert.equal(refused.ok, false);
  assert.equal(state.enabled, true); // still on
  assert.equal(state.ledger.at(-1).stage, 'disable-refused');
  assert.equal(state.queue.at(-1).status, 'awaiting-owner');
  // Even claiming permission, a non-owner cannot disable.
  assert.equal(requestDisable(state, {by: 'agent', ownerPermission: true, at: AT}).ok, false);
  assert.equal(state.enabled, true);
  // Owner with explicit permission can.
  const off = requestDisable(state, {by: 'owner', ownerPermission: true, at: AT});
  assert.equal(off.ok, true);
  assert.equal(state.enabled, false);
  // Paused actually stops the loop: no observation, no proposal, no fix.
  const before = state.ledger.length;
  const r = cycle(state, {honestyReceipts: false});
  assert.equal(r.status, 'paused');
  assert.equal(r.settings.honestyReceipts, false);
  assert.equal(observe(state, {kind: 'app-error', detail: 'boom'}).ok, false);
  assert.equal(state.ledger.length, before);
  // Owner resumes.
  assert.equal(requestEnable(state, {by: 'owner', at: AT}).ok, true);
  assert.equal(cycle(state, {honestyReceipts: false, wakeBufferMinutes: 10}).status, 'applied');
});

test('fences refuse spend/post/secret/release; trifecta pauses', () => {
  for (const kind of ['spend', 'post', 'send', 'secret-use', 'release', 'publish']) {
    const c = checkAction({kind});
    assert.equal(c.allowed, false, kind);
    assert.equal(c.fenced, true, kind);
  }
  const state = createLoopState();
  const r = cycle(state, {honestyReceipts: true, wakeBufferMinutes: 10},
    {action: {kind: 'spend', detail: 'buy a model'}});
  assert.equal(r.status, 'fence-refused');
  assert.equal(state.ledger.at(-1).outcome, 'refused');
  const tri = checkAction({kind: 'summarize', privateData: true, untrustedContent: true, externalCommunication: true});
  assert.equal(tri.allowed, false);
  assert.equal(tri.danger, true);
  assert.match(tri.risk, /leak/);
});

test('danger-anticipated action pauses with plain risk; safe improvement proceeds freely', () => {
  const state = createLoopState();
  const danger = cycle(state, {honestyReceipts: false, wakeBufferMinutes: 10},
    {action: {kind: 'delete', detail: 'wipe old notes to save space'}});
  assert.equal(danger.status, 'danger-paused');
  assert.match(danger.message, /cannot be undone|permission is needed/);
  assert.equal(danger.settings.honestyReceipts, false); // nothing changed
  assert.equal(state.queue.at(-1).kind, 'danger-approval');
  // The safe part proceeds freely on re-run without the dangerous action.
  const safe = cycle(state, danger.settings);
  assert.equal(safe.status, 'applied');
  assert.equal(safe.settings.honestyReceipts, true);
});

test('self-review refused; code weakness queues a labelled proposal, never auto-applies', () => {
  const state = createLoopState();
  const self = cycle(state, {honestyReceipts: false},
    {proposerId: 'same', reviewerId: 'same'});
  assert.equal(self.status, 'self-review-refused');
  const queued = cycle(state, {honestyReceipts: true, wakeBufferMinutes: 10, shortcuts: ['a']},
    {signal: {kind: 'app-error', detail: 'reader crashed on a large book'}});
  assert.equal(queued.status, 'queued');
  assert.match(queued.message, /NOT auto-applied/);
  assert.equal(state.queue.at(-1).kind, 'code-fix-proposal');
});

test('secret-shaped signal text is redacted before storage', () => {
  const state = createLoopState();
  observe(state, {kind: 'app-error', detail: 'failed with api_key=abc123secret'});
  assert.doesNotMatch(JSON.stringify(state.signals), /abc123secret/);
});
