import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { planWake, nextWakeStage } from '../../shared/domain/wake-ladder.js';

const MIN = 60_000;
// 08:00 commitment; wake 06:30, prep 45, travel 30, buffer 10.
const COMMITMENT = Date.UTC(2026, 11, 24, 8, 0);
const WAKE = Date.UTC(2026, 11, 24, 6, 30);

describe('wake ladder plan (back-timed morning)', () => {
  it('derives leave-by, latest wake and slack from supplied facts only', () => {
    const plan = planWake({
      wakeAt: WAKE,
      firstCommitmentAt: COMMITMENT,
      prepMinutes: 45,
      travelMinutes: 30,
      bufferMinutes: 0,
    });
    assert.equal(plan.state, 'ok');
    assert.equal(plan.leaveBy, COMMITMENT - 30 * MIN);
    assert.equal(plan.latestWake, COMMITMENT - 75 * MIN);
    assert.equal(plan.slackMinutes, 15); // latest wake 06:45, wake 06:30
    assert.deepEqual(plan.missing, []);
  });

  it('calls small slack tight and negative slack late', () => {
    const tight = planWake({
      wakeAt: WAKE, firstCommitmentAt: COMMITMENT,
      prepMinutes: 45, travelMinutes: 30, bufferMinutes: 10, tightSlackMinutes: 10,
    });
    assert.equal(tight.state, 'tight');
    const late = planWake({
      wakeAt: WAKE + 20 * MIN, firstCommitmentAt: COMMITMENT,
      prepMinutes: 45, travelMinutes: 30, bufferMinutes: 10,
    });
    assert.equal(late.state, 'late');
    assert.equal(late.slackMinutes, -15);
    assert.match(late.summary, /15 minutes past/);
  });

  it('never invents leave-by when prep or travel is missing', () => {
    const plan = planWake({ wakeAt: WAKE, firstCommitmentAt: COMMITMENT });
    assert.equal(plan.state, 'unknown');
    assert.equal(plan.leaveBy, null);
    assert.equal(plan.latestWake, null);
    assert.deepEqual(plan.missing, ['prep minutes', 'travel minutes']);
    assert.match(plan.summary, /No leave-by time invented/);
  });

  it('rejects negative buffer instead of silently shifting times', () => {
    const plan = planWake({
      wakeAt: WAKE, firstCommitmentAt: COMMITMENT,
      prepMinutes: 10, travelMinutes: 10, bufferMinutes: -5,
    });
    assert.equal(plan.state, 'invalid');
    assert.equal(plan.leaveBy, null);
  });
});

describe('wake ladder escalation (never ends in silence)', () => {
  it('climbs gentle -> briefing -> firm -> loud-repeat without a response', () => {
    assert.equal(nextWakeStage({ stage: 'gentle', responded: false }).stage, 'briefing');
    assert.equal(nextWakeStage({ stage: 'briefing', responded: false }).stage, 'firm');
    assert.equal(nextWakeStage({ stage: 'firm', responded: false }).stage, 'loud-repeat');
    const repeat = nextWakeStage({ stage: 'loud-repeat', responded: false });
    assert.equal(repeat.stage, 'loud-repeat');
    assert.equal(repeat.nextInMinutes, 5);
    assert.match(repeat.reason, /does not end in silence/);
  });

  it('stops only on a real response, from any stage', () => {
    for (const stage of ['gentle', 'briefing', 'firm', 'loud-repeat'] as const) {
      const out = nextWakeStage({ stage, responded: true });
      assert.equal(out.stage, 'done');
      assert.equal(out.nextInMinutes, null);
    }
  });

  it('allows snoozes up to the cap, then climbs instead', () => {
    const first = nextWakeStage({ stage: 'gentle', responded: false, snoozeRequested: true, snoozes: 0 });
    assert.equal(first.stage, 'gentle');
    assert.equal(first.nextInMinutes, 9);
    assert.equal(first.snoozeRefused, false);
    const capped = nextWakeStage({ stage: 'gentle', responded: false, snoozeRequested: true, snoozes: 2 });
    assert.equal(capped.stage, 'briefing');
    assert.equal(capped.snoozeRefused, true);
  });

  it('keeps done terminal and honours snooze spoken as the response', () => {
    assert.equal(nextWakeStage({ stage: 'done', responded: false }).stage, 'done');
    const snoozed = nextWakeStage({ stage: 'gentle', responded: true, snoozeRequested: true, snoozes: 0 });
    assert.equal(snoozed.stage, 'gentle');
    assert.equal(snoozed.nextInMinutes, 9);
    const late20s = planWake({
      wakeAt: COMMITMENT - 75 * MIN + 20_000, firstCommitmentAt: COMMITMENT,
      prepMinutes: 45, travelMinutes: 30,
    });
    assert.equal(late20s.state, 'late');
  });

  it('treats an unknown stage as gentle rather than crashing or going silent', () => {
    const out = nextWakeStage({ stage: 'bogus' as never, responded: false });
    assert.equal(out.stage, 'briefing');
    assert.ok((out.nextInMinutes ?? 0) > 0);
  });
});
