import test from 'node:test';
import assert from 'node:assert/strict';
import {
  captureCard, classifyCapture, completeCaptureCard, describeCaptureInbox,
  listCaptureCards, removeCaptureCard, resetCaptureInboxForTests,
} from '../src/workspace/jarvis/voice/kevo-capture-inbox.js';

test('classification: explicit prefix wins, errand/task guessed, idea is the safe default', () => {
  assert.deepEqual(classifyCapture('idea: verb stories for Spanish'), {kind: 'idea', text: 'verb stories for Spanish'});
  assert.deepEqual(classifyCapture('errand: stamps'), {kind: 'errand', text: 'stamps'});
  assert.equal(classifyCapture('buy milk from the store').kind, 'errand');
  assert.equal(classifyCapture('call the parish office').kind, 'task');
  assert.equal(classifyCapture('a garden that waters itself').kind, 'idea');
});

test('capture offline, list, triage done, undo by removal', () => {
  resetCaptureInboxForTests();
  const card = captureCard('idea: verb stories', 1000);
  assert.ok(card);
  captureCard('buy candles from the market', 2000);
  assert.equal(listCaptureCards().length, 2);
  assert.match(describeCaptureInbox(), /2 captured cards waiting\. 1\. idea: verb stories 2\. errand:/);
  const done = completeCaptureCard('verb stories');
  assert.equal(done?.done, true);
  assert.equal(listCaptureCards().length, 1);
  assert.equal(listCaptureCards(true).length, 2);
  // Undo of a capture removes exactly that card.
  assert.equal(removeCaptureCard(card!.id), true);
  assert.equal(removeCaptureCard(card!.id), false);
  assert.equal(listCaptureCards(true).length, 1);
});

test('empty capture is refused, long capture is capped', () => {
  resetCaptureInboxForTests();
  assert.equal(captureCard('   '), null);
  assert.equal(captureCard('idea: '), null);
  const long = captureCard('x'.repeat(900), 3000);
  assert.equal(long?.text.length, 500);
  resetCaptureInboxForTests();
  assert.equal(describeCaptureInbox(), 'Your capture inbox is empty.');
});
