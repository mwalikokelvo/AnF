import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  TRACKER_STEPS, evaluateLocalSignals, initialTrackerState, sanitizeTrackerState, setStepStatus,
  trackerProgress, trackerReceipt,
} from '../src/workspace/tracker-hardening.js';

describe('tracker hardening', () => {
  test('six steps, all pending at start, first is next', () => {
    const s = initialTrackerState();
    assert.equal(TRACKER_STEPS.length, 6);
    const p = trackerProgress(s);
    assert.deepEqual([p.done, p.skipped, p.pending, p.total], [0, 0, 6, 6]);
    assert.equal(p.next?.id, 'browser');
  });

  test('meta step states the correct direction and limit', () => {
    const meta = TRACKER_STEPS.find((s) => s.id === 'meta-activity')!;
    assert.match(meta.doIt, /Activity from other businesses/);
    assert.match(meta.doIt, /Don’t allow us to use this activity/);
    assert.match(meta.limit, /Businesses may still send/);
    assert.doesNotMatch(meta.doIt + meta.limit, /Meta sends your activity to other businesses/);
  });

  test('every step names a limit; none claims tracking stops', () => {
    for (const step of TRACKER_STEPS) {
      assert.ok(step.limit.length > 40, step.id);
      assert.doesNotMatch((step.title + step.doIt).replace(/Ask Apps to Stop Tracking/g, ''), /stop(s|ped)? (all )?tracking/i, step.id);
    }
    const receipt = trackerReceipt(initialTrackerState(), '2026-12-25');
    assert.match(receipt, /make tracking harder; they do not stop it/);
    assert.match(receipt, /No account setting was changed by AnF/);
  });

  test('done/skip/pending transitions and progress', () => {
    let s = initialTrackerState();
    s = setStepStatus(s, 'browser', 'done').state;
    s = setStepStatus(s, 'cookies', 'skipped').state;
    const p = trackerProgress(s);
    assert.deepEqual([p.done, p.skipped, p.pending], [1, 1, 4]);
    assert.equal(p.next?.id, 'meta-activity');
    const allSkipped = Object.fromEntries(TRACKER_STEPS.map((x) => [x.id, 'skipped'])) as typeof s;
    assert.equal(trackerProgress(allSkipped).next?.id, 'browser');
    assert.match(trackerReceipt(allSkipped, '2026-12-27'), /skipped steps above are not done/);
    s = setStepStatus(s, 'browser', 'pending').state;
    assert.equal(trackerProgress(s).done, 0);
  });

  test('unknown step or status refuses without changing state', () => {
    const s = initialTrackerState();
    const bad = setStepStatus(s, 'nope', 'done');
    assert.equal(bad.ok, false);
    assert.deepEqual(bad.state, s);
    // @ts-expect-error deliberate invalid status
    assert.equal(setStepStatus(s, 'browser', 'maybe').ok, false);
  });

  test('stored state is sanitized: junk dropped, valid kept', () => {
    const s = sanitizeTrackerState({ browser: 'done', evil: 'done', cookies: 'yes', 'meta-activity': 3 });
    assert.equal(s.browser, 'done');
    assert.equal(s.cookies, 'pending');
    assert.equal(s['meta-activity'], 'pending');
    assert.equal('evil' in s, false);
    assert.deepEqual(sanitizeTrackerState('junk'), initialTrackerState());
    assert.deepEqual(sanitizeTrackerState(null), initialTrackerState());
  });

  test('receipt counts, marks and next step; complete state re-checks', () => {
    let s = initialTrackerState();
    for (const step of TRACKER_STEPS) s = setStepStatus(s, step.id, 'done').state;
    const receipt = trackerReceipt(s, '2026-12-25');
    assert.match(receipt, /Done: 6\/6 · skipped: 0 · pending: 0/);
    assert.match(receipt, /All six steps done\. Re-check after app updates/);
    assert.equal((receipt.match(/\[x\]/g) ?? []).length, 6);
  });

  test('phone step covers iOS and Android; alias step names free route', () => {
    const phone = TRACKER_STEPS.find((s) => s.id === 'phone-tracking')!;
    assert.match(phone.doIt, /Allow Apps to Request to Track/);
    assert.match(phone.doIt, /Delete advertising ID/);
    const alias = TRACKER_STEPS.find((s) => s.id === 'email-alias')!;
    assert.match(alias.doIt, /Hide My Email/);
    assert.match(alias.doIt, /DuckDuckGo Email Protection/);
  });
});

describe('functioning: deep links + local detection', () => {
  test('meta/google steps deep-link to exact settings pages, https only', () => {
    const meta = TRACKER_STEPS.find((s) => s.id === 'meta-activity')!;
    assert.ok(meta.actions.some((a) => a.url === 'https://accountscenter.facebook.com/info_and_permissions'));
    assert.ok(meta.actions.some((a) => a.url === 'https://accountscenter.facebook.com/ad_preferences'));
    const google = TRACKER_STEPS.find((s) => s.id === 'google-ads')!;
    assert.ok(google.actions.some((a) => a.url === 'https://myadcenter.google.com/'));
    for (const step of TRACKER_STEPS) for (const a of step.actions) assert.match(a.url, /^https:\/\//, a.url);
    assert.equal(meta.verify, 'manual');
    assert.match(meta.verifyNote, /no way to read/);
  });
  test('local signals evaluated honestly: detected vs unavailable', () => {
    const on = evaluateLocalSignals({ globalPrivacyControl: true, doNotTrack: '1', cookieEnabled: true, firstPartyCookie: true, brave: true });
    assert.equal(on.find((f) => f.id === 'gpc')?.state, 'detected-on');
    assert.equal(on.find((f) => f.id === 'brave')?.state, 'detected-on');
    const off = evaluateLocalSignals({ globalPrivacyControl: false, doNotTrack: '0', cookieEnabled: true, firstPartyCookie: false, brave: false });
    assert.equal(off.find((f) => f.id === 'gpc')?.state, 'detected-off');
    const none = evaluateLocalSignals({ globalPrivacyControl: null, doNotTrack: null, cookieEnabled: null, firstPartyCookie: null, brave: null });
    assert.ok(none.every((f) => f.state === 'unavailable'));
  });
  test('receipt carries verify mode, deep links and findings; never claims AnF flipped a switch', () => {
    const findings = evaluateLocalSignals({ globalPrivacyControl: true, doNotTrack: null, cookieEnabled: true, firstPartyCookie: true, brave: null });
    const receipt = trackerReceipt(initialTrackerState(), '2026-12-27', findings);
    assert.match(receipt, /Verify: manual/);
    assert.match(receipt, /accountscenter\.facebook\.com\/info_and_permissions/);
    assert.match(receipt, /Local check \[detected-on\] Global Privacy Control/);
    assert.doesNotMatch(receipt, /AnF (turned|changed|disabled) (your|the) (Meta|Google)/);
  });
  test('phone step: manual verify, android intent guidance, no ad-id collection claim', () => {
    const phone = TRACKER_STEPS.find((s) => s.id === 'phone-tracking')!;
    assert.equal(phone.verify, 'manual');
    assert.match(phone.verifyNote, /PRIVACY_SETTINGS/);
    assert.match(phone.verifyNote, /must not collect/);
  });
});
