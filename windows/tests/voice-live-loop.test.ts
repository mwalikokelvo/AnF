import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  LatencyReceipt, MentionMemory, SentenceStreamer, VoiceLoopSession,
  amendRequest, classifyMidFlight,
} from '../src/workspace/jarvis/voice/voice-live-loop.js';
import { KevoEarsListener } from '../src/workspace/jarvis/voice/kevo-ears-listener.js';

// Synthetic voice-command fixtures, transcript-level: the exact words a
// recogniser would hand the desk, heard while Kevo works or speaks.
const working = { working: true, speaking: false, currentRequest: 'Draft an email to Andrew', lastReply: '' };
const speaking = { working: false, speaking: true, currentRequest: 'Draft an email to Andrew', lastReply: 'Drafting your email to Andrew now.' };

test('stop mid-flight stops; "stop the music" is a new intent, not swallowed', () => {
  assert.equal(classifyMidFlight('stop', working).kind, 'stop');
  assert.equal(classifyMidFlight('Kevo, stop please', speaking).kind, 'stop');
  assert.equal(classifyMidFlight('never mind', working).kind, 'stop');
  assert.equal(classifyMidFlight('stop the music', working).kind, 'new-intent');
});

test('correction folds into the job in flight; subject replaces, never stacks', () => {
  const d = classifyMidFlight('make the subject Skydive', working);
  assert.equal(d.kind, 'correction');
  assert.equal(d.amended, 'Draft an email to Andrew and make the subject Skydive');
  assert.equal(
    amendRequest('Draft an email to Andrew and make the subject Old', 'make the subject New'),
    'Draft an email to Andrew and make the subject New');
  assert.match(classifyMidFlight('actually make it shorter', working).amended!, /Correction: actually/);
});

test('new intent replaces; one stray word and own-voice echo do not', () => {
  assert.equal(classifyMidFlight('what is the weather tomorrow', working).kind, 'new-intent');
  assert.equal(classifyMidFlight('um', working).kind, 'ignore');
  assert.equal(classifyMidFlight('drafting your email to Andrew now', speaking).kind, 'echo');
  // Same words while not speaking are the user's, not echo.
  assert.notEqual(classifyMidFlight('drafting your email to Andrew now', working).kind, 'echo');
});

test('mentions: "this/it" resolves to session memory, named wins, none clarifies', () => {
  const mem = new MentionMemory(60_000);
  assert.match((mem.resolve('move this to tomorrow') as { clarify: string }).clarify, /will not guess/);
  mem.learnFrom('Draft an email to Andrew and make the subject Crit review', 1000);
  assert.equal((mem.resolve('send it tomorrow', 2000) as { label: string }).label, 'Crit review');
  assert.equal((mem.resolve('tell Andrew about it', 2000) as { label: string }).label, 'Andrew');
  assert.equal(mem.resolve('what time is it in Nairobi', 2000), null); // grammatical "it" is not a pointer
  assert.equal(mem.resolve('play some music', 2000), null);
  assert.match((mem.resolve('move this', 1000 + 61_000) as { clarify: string }).clarify, /nothing mentioned/);
});

test('sentence streamer speaks finished sentences, holds the fragment, flushes rest', () => {
  const st = new SentenceStreamer();
  assert.deepEqual(st.push('The crit moves to tomorrow. It starts at 3'), ['The crit moves to tomorrow.']);
  assert.deepEqual(st.push('.5 in the afternoon! And bring notes'), ['It starts at 3.5 in the afternoon!']);
  assert.deepEqual(st.flush(), ['And bring notes']);
});

test('latency receipt: measured deltas only, nothing invented', () => {
  let t = 1000;
  const r = new LatencyReceipt(() => t);
  r.mark('heard'); t = 1450; r.mark('first-sentence');
  t = 2000; r.mark('barge-in'); t = 2080; r.mark('speech-stopped');
  assert.equal(r.delta('heard', 'first-sentence'), 450);
  assert.deepEqual(r.lines(), [
    'heard → first spoken sentence: 450 ms',
    'barge-in → speech stopped: 80 ms',
  ]);
});

test('session states are honest per ears path', () => {
  const local = new VoiceLoopSession('local-ears');
  assert.match(local.sttLabel(), /audio stays here/);
  local.beginWork('Draft an email to Andrew');
  assert.match(local.label(), /keep talking/);
  local.beginSpeaking();
  assert.match(local.label(), /talk over me/);
  const browser = new VoiceLoopSession('browser');
  assert.match(browser.sttLabel(), /may send audio/);
  browser.beginWork('x'); browser.beginSpeaking();
  assert.match(browser.label(), /hold the talk button/);
  local.holdStart(); assert.match(local.label(), /release to send/);
});

test('session mid-flight correction amends current request and receipts it', () => {
  const s = new VoiceLoopSession('local-ears');
  s.beginWork('Draft an email to Andrew');
  const d = s.midFlight('make the subject Skydive', { working: true, speaking: false });
  assert.equal(d.kind, 'correction');
  assert.equal(s.currentRequest, 'Draft an email to Andrew and make the subject Skydive');
  assert.equal(s.state, 'corrected');
  assert.ok(s.latency.delta('correction', 'correction-applied')! >= 0);
  const stop = s.midFlight('stop', { working: true, speaking: true });
  assert.equal(stop.kind, 'stop');
  assert.equal(s.state, 'stopped');
});

// Audio-boundary fixture: synthetic ears events (the on-PC pipeline's
// partial/final/barge-in events) driving the real listener into the
// session — the closest to audio feasible without a microphone.
// Real mic + recogniser behaviour stays UNVERIFIED on device.
test('synthetic ears events: barge-in, then "stop" final, routed mid-flight', async () => {
  const handlers: Record<string, (payload: never) => void> = {};
  const finals: string[] = [];
  let barged = 0;
  const session = new VoiceLoopSession('local-ears');
  session.beginWork('Draft an email to Andrew');
  session.beginSpeaking();
  const listener = new KevoEarsListener({
    requireWakeWord: false, settleMs: 0, followUpMs: 5000,
    eventSource: {
      onEvent: (name, handler) => { handlers[name] = handler as never; return () => {}; },
      start: async () => {}, stop: async () => {}, mute: async () => {},
    },
    onBargeIn: () => { barged++; session.bargeIn(); session.speechStopped(); },
    onFinalSpeech: (text) => {
      finals.push(text);
      const d = session.midFlight(text, { working: true, speaking: true });
      assert.equal(d.kind, 'stop');
    },
  });
  assert.equal(listener.start(), true);
  await listener.whenStarted();
  handlers['kevo-ears-barge-in'](undefined as never);
  handlers['kevo-ears-partial']('sto' as never);
  handlers['kevo-ears-final']('stop' as never);
  assert.equal(barged, 1);
  assert.deepEqual(finals, ['stop']);
  assert.equal(session.state, 'stopped');
  assert.ok(session.latency.delta('barge-in', 'speech-stopped')! >= 0);
  listener.stop();
});

test('measured: mid-flight classification latency (receipt)', () => {
  const fixtures = ['stop', 'make the subject Skydive', 'what is the weather tomorrow', 'um'];
  const t0 = performance.now();
  const N = 2000;
  for (let i = 0; i < N; i++) classifyMidFlight(fixtures[i % fixtures.length], working);
  const perCallMs = (performance.now() - t0) / N;
  console.log(`voice-loop classify latency: ${perCallMs.toFixed(4)} ms/call over ${N} synthetic utterances`);
  assert.ok(perCallMs < 5, `classify took ${perCallMs} ms/call`);
});

test('live transcription surface + session summary + spoken correction ack', () => {
  const s = new VoiceLoopSession('local-ears');
  assert.match(s.transcriptLabel(), /Nothing heard yet/);
  s.noteInterim('draft an email');
  assert.equal(s.transcriptLabel(), 'Hearing: draft an email');
  s.noteFinal('Draft an email to Andrew');
  assert.equal(s.transcriptLabel(), 'Heard: Draft an email to Andrew');
  s.beginWork('Draft an email to Andrew');
  const d = s.midFlight('make the subject Skydive', { working: true, speaking: false });
  assert.equal(s.correctionAck(d), 'Correction in. Subject: Skydive.');
  s.midFlight('stop', { working: true, speaking: false });
  const summary = s.summary();
  assert.match(summary, /\[request\] Draft an email to Andrew/);
  assert.match(summary, /\[correction\] make the subject Skydive/);
  assert.match(summary, /\[stop\] stop/);
  assert.match(summary, /Mentioned: .*Andrew/);
  assert.match(summary, /sent nothing and deleted nothing/);
});

test('keepAwake(ms) holds a long live-loop window, default resets it', async () => {
  const { JarvisVoiceListener } = await import('../src/workspace/jarvis/voice/jarvis-voice-listener.js');
  const l = new JarvisVoiceListener({ followUpMs: 30 });
  l.keepAwake(60_000);
  assert.equal(l.isAwake(), true);
  l.keepAwake(); // back to 30 ms
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(l.isAwake(), false);
});
