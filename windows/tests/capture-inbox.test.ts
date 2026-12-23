import test from 'node:test';
import assert from 'node:assert/strict';
import {
  captureCard, classifyCapture, completeCaptureCard, describeCaptureInbox,
  listCaptureCards, removeCaptureCard, reopenCaptureCard, resetCaptureInboxForTests,
} from '../src/workspace/jarvis/voice/kevo-capture-inbox.js';
import {JarvisVoiceAgent, splitRequests} from '../src/workspace/jarvis/voice/jarvis-voice-agent.js';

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

test('generic capture command is stripped, explicit kind inside it wins', () => {
  assert.deepEqual(classifyCapture('capture call the parish office'), {kind: 'task', text: 'call the parish office'});
  assert.deepEqual(classifyCapture('capture errand: stamps'), {kind: 'errand', text: 'stamps'});
  assert.deepEqual(classifyCapture('save this idea verb stories'), {kind: 'idea', text: 'verb stories'});
  assert.deepEqual(classifyCapture('capture buy candles'), {kind: 'idea', text: 'buy candles'});
});

test('capture payload is never split into a chained action', () => {
  assert.deepEqual(splitRequests('idea: write a book and open the library'), ['idea: write a book and open the library']);
  assert.deepEqual(splitRequests('capture play jazz and turn it up'), ['capture play jazz and turn it up']);
  assert.equal(splitRequests('open music and play jazz').length, 2);
});

test('voice triage: capture, mark done by voice, undo reopens, ambiguous asks', async () => {
  resetCaptureInboxForTests();
  const agent = new JarvisVoiceAgent({switchView: () => {}});
  const added = await agent.processVoiceInput('please capture call the parish office');
  assert.equal(added.actionName, 'capture_inbox_add');
  assert.deepEqual(listCaptureCards().map(c => [c.kind, c.text]), [['task', 'call the parish office']]);
  await agent.processVoiceInput('idea: parish picnic songs');
  const ambiguous = await agent.processVoiceInput('mark capture parish done');
  assert.equal(ambiguous.status, 'failure');
  assert.equal(listCaptureCards().length, 2);
  const done = await agent.processVoiceInput('mark capture parish office done');
  assert.equal(done.actionName, 'capture_inbox_done');
  assert.equal(listCaptureCards().length, 1);
  const undone = await agent.processVoiceInput('undo');
  assert.match(undone.speechReply, /capture reopened/);
  assert.equal(listCaptureCards().length, 2);
  const missing = await agent.processVoiceInput('mark capture nonexistent thing done');
  assert.equal(missing.status, 'failure');
  // Polite prefix routes to capture triage, not the to-do list; a full card
  // name containing a command is payload, never executed.
  await agent.processVoiceInput('idea: write a book and open the library');
  const polite = await agent.processVoiceInput('please mark capture parish office done');
  assert.equal(polite.actionName, 'capture_inbox_done');
  const full = await agent.processVoiceInput('done with capture write a book and open the library');
  assert.equal(full.actionName, 'capture_inbox_done');
  assert.deepEqual(listCaptureCards().map(c => c.text), ['parish picnic songs']);
  resetCaptureInboxForTests();
});

test('spoken readout caps at five cards', () => {
  resetCaptureInboxForTests();
  for (let i = 1; i <= 7; i++) captureCard(`idea: thought ${i}`, i * 1000);
  const said = describeCaptureInbox();
  assert.match(said, /7 captured cards waiting/);
  assert.match(said, /And 2 more\./);
  assert.ok(!said.includes('thought 6'));
  const card = completeCaptureCard('thought 1');
  assert.equal(reopenCaptureCard(card!.id), true);
  assert.equal(listCaptureCards().length, 7);
  resetCaptureInboxForTests();
});
