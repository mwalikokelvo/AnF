import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isWakePlanPreview, previewWakePlan } from '../src/workspace/jarvis/voice/wake-plan-preview';
const now = new Date(2026, 11, 23, 12, 0);
const sample = 'plan my wake tomorrow at 6 AM for 8 AM, prep 30 minutes, travel 20 minutes, buffer 0 minutes';
describe('private wake plan preview', () => {
  it('back-times explicit commitment in local time with no scheduling', () => {
    const result = previewWakePlan('Kevo, please ' + sample, now);
    assert.match(result!, /Preview only — no alarm set/);
    assert.match(result!, /7:40/);
    assert.match(result!, /7:10/);
    assert.match(result!, /70 minutes of slack/);
  });
  it('detects whitespace runs before any dispatch', () => {
    for (const variant of ['plan  my wake', 'plan\tmy  wake', 'plan\nmy\twake']) {
      const request = sample.replace('plan my wake', variant);
      assert.equal(isWakePlanPreview(request), true);
      assert.match(previewWakePlan(request, now)!, /Preview only — no alarm set/);
    }
  });
  it('requires all inputs and explicit day and periods without inventing them', () => {
    for (const s of [
      'plan my wake', sample.replace(' tomorrow', ''),
      sample.replace('6 AM', '6'), sample.replace('8 AM', '8'),
      sample.replace(', buffer 0 minutes', ''), sample.replace('6 AM', '13 AM'),
      sample.replace('30 minutes', '-30 minutes'), sample + ' and open the library', 'open the library then ' + sample
    ]) {
      const result = previewWakePlan(s, now);
      assert.match(result!, /Type: plan my wake/);
      assert.doesNotMatch(result!, /Leave by/);
    }
  });
  it('rejects past clocks and reports late or previous-day outcomes honestly', () => {
    assert.match(previewWakePlan(sample.replace('tomorrow', 'today'), now)!, /must be in the future/);
    assert.match(previewWakePlan(sample.replace('6 AM', '8 AM'), now)!, /past the latest wake/);
    const prior = previewWakePlan(sample.replace('6 AM for 8 AM', '12 AM for 12:10 AM'), now)!;
    assert.match(prior, /Dec 23/);
    assert.match(prior, /past the latest wake/);
  });
  it('rejects missing and repeated daylight-saving clock times', () => {
    const saved = process.env.TZ;
    try {
      process.env.TZ = 'America/New_York';
      const request = sample.replace('6 AM', '2:30 AM');
      assert.match(previewWakePlan(request, new Date(2026, 2, 7, 12))!, /ambiguous or unavailable/);
      assert.match(previewWakePlan(request.replace('2:30 AM', '1:30 AM'), new Date(2026, 9, 31, 12))!, /ambiguous or unavailable/);
    } finally {
      if(saved===undefined) delete process.env.TZ; else process.env.TZ=saved;
    }
  });
  it('does not intercept normal alarms or ordinary reminders', () => {
    for (const s of ['wake me at 7 AM', 'set an alarm for 6 AM', 'remind me at 8 AM']) {
      assert.equal(isWakePlanPreview(s), false);
      assert.equal(previewWakePlan(s, now), null);
    }
  });
});