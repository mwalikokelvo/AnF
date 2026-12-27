import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PushToTalkGuard,
  isTypingTarget,
  PTT_MAX_HOLD_MS,
  PTT_RELEASE_GRACE_MS,
} from '../src/workspace/jarvis/voice/kevo-push-to-talk';

test('press opens the mic, release stops it after the grace', () => {
  const g = new PushToTalkGuard();
  assert.equal(g.press(1000), 'start');
  assert.equal(g.release(3000), 'stop-after-grace');
  assert.equal(g.settle(3000 + PTT_RELEASE_GRACE_MS - 1).action, 'ignore');
  const done = g.settle(3000 + PTT_RELEASE_GRACE_MS);
  assert.equal(done.action, 'stop');
  assert.equal(done.receipt?.reason, 'released');
  assert.equal(done.receipt?.heldMs, 2000 + PTT_RELEASE_GRACE_MS);
  assert.equal(g.isHolding, false);
});

test('letting go never stops a mic that was already on', () => {
  const g = new PushToTalkGuard();
  assert.equal(g.press(0, { alreadyListening: true }), 'keep');
  assert.equal(g.release(1000), 'ignore');
  assert.equal(g.settle(1000 + PTT_RELEASE_GRACE_MS).action, 'ignore');
});

test('auto-repeat, typing and double press are ignored', () => {
  const g = new PushToTalkGuard();
  assert.equal(g.press(0, { repeat: true }), 'ignore');
  assert.equal(g.press(0, { typing: true }), 'ignore');
  assert.equal(g.press(0), 'start');
  assert.equal(g.press(10), 'ignore');
});

test('focus loss stops at once: a missed key-up cannot stick the mic', () => {
  const g = new PushToTalkGuard();
  g.press(0);
  const done = g.focusLost(5000);
  assert.equal(done.action, 'stop');
  assert.equal(done.receipt?.reason, 'focus-lost');
});

test('cancel stops at once with no grace', () => {
  const g = new PushToTalkGuard();
  g.press(0);
  assert.equal(g.cancel(100).action, 'stop');
  assert.equal(g.cancel(200).action, 'ignore');
});

test('stuck key: real key state up with no release still stops', () => {
  const g = new PushToTalkGuard();
  g.press(0);
  assert.equal(g.check(2000, false).action, 'stop-after-grace');
  assert.equal(g.check(2000 + PTT_RELEASE_GRACE_MS, false).action, 'stop');
});

test('maximum hold caps a forgotten press', () => {
  const g = new PushToTalkGuard();
  g.press(0);
  assert.equal(g.check(PTT_MAX_HOLD_MS - 1, true).action, 'ignore');
  const done = g.check(PTT_MAX_HOLD_MS, true);
  assert.equal(done.action, 'stop');
  assert.equal(done.receipt?.reason, 'max-hold');
});

test('typing targets are recognised, plain elements are not', () => {
  assert.equal(isTypingTarget({ tagName: 'INPUT' } as unknown as EventTarget), true);
  assert.equal(isTypingTarget({ tagName: 'TEXTAREA' } as unknown as EventTarget), true);
  assert.equal(isTypingTarget({ isContentEditable: true } as unknown as EventTarget), true);
  assert.equal(isTypingTarget({ tagName: 'DIV' } as unknown as EventTarget), false);
  assert.equal(isTypingTarget(null), false);
});

test('release of a keep-session ends the guard so the next press works', () => {
  const g = new PushToTalkGuard();
  assert.equal(g.press(0, {alreadyListening: true}), 'keep');
  assert.equal(g.release(1000), 'ignore', 'never stops a mic already on');
  assert.equal(g.isHolding, false);
  assert.equal(g.press(2000), 'start', 'next press not stuck');
});
