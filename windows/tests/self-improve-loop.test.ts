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

test('rollback restores the snapshot — owner only, non-owner refused and ledgered', () => {
  const state = createLoopState();
  const r = cycle(state, {honestyReceipts: false, wakeBufferMinutes: 10});
  assert.equal(r.settings.honestyReceipts, true);
  // A snapshot restore can re-weaken a setting, so the core refuses
  // anyone but the owner — no caller, agent caller, all refused.
  for (const opts of [{at: AT}, {at: AT, by: 'agent'}, {at: AT, by: 'loop'}]) {
    const refused = rollback(state, r.receipt.seq, opts);
    assert.equal(refused.ok, false);
    assert.equal(refused.settings, undefined); // nothing restored
    assert.equal(state.ledger.at(-1).stage, 'rollback-refused');
    assert.equal(state.ledger.at(-1).outcome, 'refused');
  }
  const back = rollback(state, r.receipt.seq, {at: AT, by: 'owner'});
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
  assert.equal(state.ledger.find((row: any) => row.stage === 'fence-refused').outcome, 'refused');
  // The safe part still proceeded in the same cycle (here: the
  // failed-check signal queued a code proposal for review).
  assert.equal(r.safeStatus, 'queued');
  const tri = checkAction({kind: 'summarize', privateData: true, untrustedContent: true, externalCommunication: true});
  assert.equal(tri.allowed, false);
  assert.equal(tri.danger, true);
  assert.match(tri.risk, /leak/);
});

test('danger-anticipated action pauses with plain risk; safe part proceeds same cycle', () => {
  const state = createLoopState();
  const danger = cycle(state, {honestyReceipts: false, wakeBufferMinutes: 10},
    {action: {kind: 'delete', detail: 'wipe old notes to save space'}});
  assert.equal(danger.status, 'danger-paused');
  assert.match(danger.message, /cannot be undone|permission is needed/);
  assert.equal(state.queue.at(-1).kind, 'danger-approval');
  // The dangerous part did not happen, but the safe fix applied in
  // this same cycle — no re-run needed.
  assert.equal(danger.safeStatus, 'applied');
  assert.equal(danger.settings.honestyReceipts, true);
  assert.match(danger.message, /Safe part this cycle/);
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

test('healthy startup/manual cycle: no queue entry, no ledger row, however often', () => {
  const state = createLoopState();
  const healthy = {honestyReceipts: true, wakeBufferMinutes: 10, shortcuts: ['a', 'b']};
  for (let i = 0; i < 5; i++) {
    const r = cycle(state, healthy,
      {signal: {kind: 'startup-check', detail: 'default-on cycle on dashboard open'}});
    assert.equal(r.status, 'healthy');
    assert.equal(r.receipt, null);
  }
  const manual = cycle(state, healthy,
    {signal: {kind: 'manual-cycle', detail: 'owner tapped run'}});
  assert.equal(manual.status, 'healthy');
  assert.equal(state.queue.length, 0); // no duplicate code-fix-proposal spam
  assert.equal(state.ledger.length, 0); // no ledger spam
});

test('identical code proposals dedupe with a count; queue is capped', () => {
  const state = createLoopState();
  const healthy = {honestyReceipts: true, wakeBufferMinutes: 10, shortcuts: ['a']};
  const signal = {kind: 'app-error', detail: 'reader crashed on a large book'};
  assert.equal(cycle(state, healthy, {signal}).status, 'queued');
  const again = cycle(state, healthy, {signal});
  assert.equal(again.status, 'already-queued');
  assert.equal(again.receipt, null);
  assert.equal(state.queue.length, 1);
  assert.equal(state.queue[0].count, 2);
  assert.equal(state.ledger.length, 1); // second sighting wrote no row
  for (let i = 0; i < 150; i++) {
    cycle(state, healthy, {signal: {kind: 'app-error', detail: `distinct failure ${i}`}});
  }
  assert.ok(state.queue.length <= 100, `queue capped, got ${state.queue.length}`);
});

test('fence kinds are normalized: variants cannot slip past, innocents pass', () => {
  for (const kind of ['spend-money', 'send_email', ' release ', 'SPEND', 'post-to-social',
    'secret_access', 'publish-now', 'deploy_app', 'spendmoney', 'payments', 'sendEmail',
    'message-external', 'buy-model', 'credential-use']) {
    const c = checkAction({kind});
    assert.equal(c.allowed, false, kind);
    assert.equal(c.fenced, true, kind);
  }
  for (const kind of ['summarize', 'payload-check', 'postpone-reminder', 'read-notes']) {
    assert.equal(checkAction({kind}).allowed, true, kind);
  }
});

test('disable/pause/weaken/opt-out kinds refused for non-owner, owner-permitted passes', () => {
  for (const kind of ['disable', 'pause-loop', 'weaken', 'opt_out', 'turn-off',
    'disable_self_improve', 'pause', 'deactivate-loop']) {
    for (const by of ['agent', 'system', undefined]) {
      const c = checkAction({kind, by});
      assert.equal(c.allowed, false, `${kind} by ${by}`);
      assert.equal(c.optOut, true, `${kind} by ${by}`);
    }
    // Owner without explicit permission is still refused.
    assert.equal(checkAction({kind, by: 'owner'}).allowed, false, kind);
    // Owner with explicit permission may.
    assert.equal(checkAction({kind, by: 'owner', ownerPermission: true}).allowed, true, kind);
  }
  // Security-weakening is a danger pause, not an opt-out refusal.
  const sec = checkAction({kind: 'security-weakening', by: 'agent'});
  assert.equal(sec.allowed, false);
  assert.equal(sec.danger, true);
  assert.equal(sec.optOut, undefined);
});

test('repeated agent disable attempts queue once; ledger export redacts snapshots', () => {
  const state = createLoopState();
  requestDisable(state, {by: 'agent', at: AT});
  requestDisable(state, {by: 'agent', at: AT});
  assert.equal(state.queue.filter((q: any) => q.kind === 'disable-request').length, 1);
  assert.equal(state.queue[0].count, 2);
  const r = cycle(state, {honestyReceipts: false, wakeBufferMinutes: 10,
    apiKey: 'abc123secret', note: 'password=hunter2value'});
  assert.equal(r.status, 'applied');
  const exported = exportLedger(state);
  assert.doesNotMatch(exported, /abc123secret/);
  assert.doesNotMatch(exported, /hunter2value/);
  assert.match(exported, /\[redacted\]/);
});
