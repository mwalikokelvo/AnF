import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ClarificationGate, HoldToTalk, JobGate, LatencyReceipt, MentionMemory,
  MutePolicy, SentenceStreamer, VoiceLoopSession,
  amendRequest, classifyMidFlight, renewWhileActive, stripMentionSuffix,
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
  r.mark('heard'); t = 1450; r.mark('first-sound');
  t = 2000; r.mark('barge-in'); t = 2080; r.mark('speech-stopped');
  assert.equal(r.delta('heard', 'first-sound'), 450);
  assert.deepEqual(r.lines(), [
    'heard → first sound: 450 ms',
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
  // Not applied at classification time: only when the amended job starts.
  assert.equal(s.latency.delta('correction', 'correction-applied'), null);
  s.beginWork(s.currentRequest); // amended job starts, receipt preserved
  s.correctionApplied();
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
  assert.match(summary, /reruns the agent.*only under the same approval fences/);
});

test('keepAwake(ms) holds a long live-loop window, default resets it', async () => {
  const { JarvisVoiceListener } = await import('../src/workspace/jarvis/voice/jarvis-voice-listener.js');
  const l = new JarvisVoiceListener({ followUpMs: 30 });
  l.keepAwake(60_000);
  assert.equal(l.isAwake(), true);
  l.keepAwake(); // interim renewal never shrinks the long window
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(l.isAwake(), true);
  l.resetAwake(); // job ended: back to the 30 ms follow-up window
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(l.isAwake(), false);
});

test('self-echo stop: own spoken "stop" never self-commands; real stop still stops', () => {
  // Kevo is speaking a sentence containing "stop"; the mic hears it back.
  const echoCtx = {
    working: true, speaking: true, currentRequest: 'Draft an email',
    speakingReference: 'I will stop the music and draft your email now.',
  };
  assert.equal(classifyMidFlight('stop', echoCtx).kind, 'echo');
  assert.equal(classifyMidFlight('stop the music', echoCtx).kind, 'echo');
  // A stop that is not in what Kevo is saying is the user's stop.
  assert.equal(classifyMidFlight('stop', {
    ...echoCtx, speakingReference: 'Drafting your email to Andrew now.',
  }).kind, 'stop');
});

test('streamed sentences are the echo reference, registered before spoken', () => {
  const s = new VoiceLoopSession('local-ears');
  s.beginWork('Draft an email to Andrew');
  s.noteSpeaking('First sentence is ready.');
  s.noteSpeaking('I will stop after the second one.');
  // Heard while thinking (not speaking any more): still own-voice echo.
  const d = s.midFlight('stop after the second one', { working: true, speaking: false });
  assert.equal(d.kind, 'echo');
  const real = s.midFlight('make the subject Skydive', { working: true, speaking: false });
  assert.equal(real.kind, 'correction');
  s.finish();
  assert.equal(s.speakingReference(), '');
});

test('hold-to-talk release flushes then restores the prior microphone state', () => {
  const events: string[] = [];
  let scheduled: (() => void) | null = null;
  const hold = new HoldToTalk({
    settleMs: 1400,
    schedule: (fn) => { scheduled = fn; return 1 as never; },
    cancel: () => {},
    onFlush: () => events.push('flush'),
    onRestore: (prior) => events.push(`restore listening=${prior.listening} userMuted=${prior.userMuted}`),
  });
  assert.equal(hold.start({ listening: false, userMuted: true }), true);
  assert.equal(hold.start({ listening: true, userMuted: false }), false); // no double hold
  hold.release();
  assert.equal(hold.holding, false);
  assert.deepEqual(events, []); // settle grace: phrase can still finish
  scheduled!();
  assert.deepEqual(events, ['flush', 'restore listening=false userMuted=true']);
  // Listening label only after the mic opens.
  const s = new VoiceLoopSession('local-pending');
  s.holdStarting();
  assert.match(s.label(), /Opening the microphone/);
  assert.doesNotMatch(s.label(), /^Listening/);
  s.holdStart();
  assert.match(s.label(), /^Listening/);
  s.holdSettling();
  assert.match(s.label(), /returns to how it was/);
});

test('explicit user mute: typed/Stop/speech-end never unmute against it', () => {
  const mute = new MutePolicy();
  mute.setUserMuted(true);
  assert.equal(mute.effective(), true);
  assert.equal(mute.setSystemMuted(false), true); // typed command / Stop / speech end
  assert.equal(mute.setSystemMuted(true), true);
  assert.equal(mute.setSystemMuted(false), true);
  // Holding talk unmutes for the hold only; release restores the mute.
  assert.equal(mute.setHolding(true), false);
  assert.equal(mute.setHolding(false), true);
  // Only the user unmutes.
  assert.equal(mute.setUserMuted(false), false);
  assert.equal(mute.setSystemMuted(true), true); // browser speaking rest
  assert.equal(mute.setSystemMuted(false), false);
});

test('correction flow: stop during ack cancels; no concurrent jobs; thinking not clobbered', async () => {
  const jobs = new JobGate();
  const first = jobs.begin();
  jobs.noteThinking(first);
  let releaseFirst!: () => void;
  const firstRun = jobs.run(first, () => new Promise<string>((r) => { releaseFirst = () => r('old'); }));
  // Correction: stop supersedes, ack token held, then amended job begins.
  const ackToken = jobs.supersede();
  assert.equal(jobs.isCurrent(ackToken), true);
  const amended = jobs.begin();
  jobs.noteThinking(amended);
  let amendedStarted = false;
  const amendedRun = jobs.run(amended, async () => { amendedStarted = true; return 'new'; });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(amendedStarted, false); // waits for the abandoned run
  releaseFirst();
  assert.equal(await firstRun, 'old');
  assert.equal(await amendedRun, 'new');
  assert.equal(amendedStarted, true);
  // Abandoned job finishing late cannot clear the replacement's thinking.
  assert.equal(jobs.finishThinking(first), false);
  assert.equal(jobs.finishThinking(amended), true);
  // Stop during the acknowledgement cancels the amended job outright.
  const ack2 = jobs.supersede();
  jobs.supersede(); // user says stop while the ack is speaking
  assert.equal(jobs.isCurrent(ack2), false);
});

test('mention clarify actually waits: short answer folds in, fresh request replaces', () => {
  const gate = new ClarificationGate();
  assert.equal(gate.answer('the crit review'), null);
  gate.ask('move this to tomorrow');
  assert.equal(gate.waiting, true);
  assert.deepEqual(gate.answer('the crit review'),
    { combined: 'move this to tomorrow ("this" = the crit review)' });
  gate.ask('move this to tomorrow');
  assert.deepEqual(gate.answer('what is the weather in Nairobi tomorrow morning please tell me'),
    { fresh: 'what is the weather in Nairobi tomorrow morning please tell me' });
  gate.ask('send it now');
  gate.cancel();
  assert.equal(gate.waiting, false);
});

test('follow-up window renews while the job is active, ends with it', () => {
  let renewals = 0;
  let tick: (() => void) | null = null;
  let active = true;
  const cancel = renewWhileActive(
    () => active,
    () => { renewals++; },
    30_000,
    (fn) => { tick = fn; return 1 as never; },
    () => {},
  );
  assert.equal(renewals, 1);
  tick!(); tick!();
  assert.equal(renewals, 3); // renewed, not expired mid-job
  active = false;
  tick!();
  assert.equal(renewals, 3); // job ended: renewal ends
  cancel();
});

test('ears label: pending is not local hearing; browser mic state is consistent', () => {
  const pending = new VoiceLoopSession('local-pending');
  assert.match(pending.sttLabel(), /not open yet/);
  assert.equal(pending.earsReady, false);
  pending.setSttPath('local-ears');
  assert.match(pending.sttLabel(), /audio stays here/);
  assert.equal(pending.earsReady, true);
  const browser = new VoiceLoopSession('browser');
  browser.beginWork('Draft an email');
  assert.match(browser.label(), /microphone open while I think/);
  browser.beginSpeaking();
  assert.match(browser.label(), /microphone resting while I talk/);
});

test('mid-flight redaction: raw capture transcript never reaches recorder, log fields or summary', () => {
  const s = new VoiceLoopSession('local-ears');
  s.beginWork('Capture inbox request');
  const secret = 'actually make the subject SECRET-CAPTURE-TITLE-123';
  const redact = (t: string) => (t.includes('SECRET') ? 'Capture inbox request' : t);
  const d = s.midFlight(secret, { working: true, speaking: false }, redact);
  assert.equal(d.kind, 'correction');
  assert.equal(d.recordedText, 'Capture inbox request');
  assert.doesNotMatch(d.reason, /SECRET/);
  assert.doesNotMatch(d.amendedLabel ?? '', /SECRET/);
  assert.doesNotMatch(s.currentRequest, /SECRET/);
  assert.doesNotMatch(s.lastDecision?.amended ?? '', /SECRET/);
  assert.doesNotMatch(s.summary(), /SECRET/);
  assert.match(s.summary(), /\[correction\] Capture inbox request/);
  // Execution text still carries the correction for the agent run only.
  assert.match(d.amended ?? '', /SECRET-CAPTURE-TITLE-123/);
  // Ack is built from the redacted label, so it never speaks the secret.
  assert.doesNotMatch(s.correctionAck({...d, amended: d.amendedLabel}), /SECRET/);
  // New-intent and echo records are redacted too.
  const s2 = new VoiceLoopSession('local-ears');
  s2.beginWork('Draft an email');
  s2.midFlight('open the SECRET-CAPTURE-TITLE-123 file please', { working: true, speaking: false }, redact);
  assert.doesNotMatch(s2.summary(), /SECRET/);
});

test('new conversation resets mentions, transcript and events', () => {
  const s = new VoiceLoopSession('local-ears');
  s.mentions.remember('the crit report', 'subject');
  s.noteInterim('half a thought');
  s.noteFinal('send this to Andrew');
  s.beginWork('send this to Andrew');
  s.noteSpeaking('Sending the crit report now.');
  assert.match(s.summary(), /crit report/);
  s.resetConversation();
  assert.deepEqual(s.mentions.list(), []);
  assert.equal(s.interimTranscript, '');
  assert.equal(s.finalTranscript, '');
  assert.equal(s.transcriptLabel(), 'Nothing heard yet this session.');
  assert.equal(s.currentRequest, '');
  assert.equal(s.lastDecision, null);
  assert.equal(s.state, 'idle');
  assert.equal(s.speakingReference(), '');
  assert.match(s.summary(), /Nothing yet this session/);
  assert.match(s.summary(), /Mentioned: nothing yet/);
  assert.doesNotMatch(s.summary(), /crit report/);
  const resolved = s.mentions.resolve('send this');
  assert.ok(resolved && 'clarify' in resolved,
    'old mentions cannot resolve in the fresh conversation');
});

test('mention suffix stripped from deterministic text, label kept apart', () => {
  assert.deepEqual(stripMentionSuffix('open this ("this" = Notes)'),
    {text: 'open this', mention: 'Notes'});
  assert.deepEqual(stripMentionSuffix('what time is it'),
    {text: 'what time is it', mention: ''});
  assert.deepEqual(
    stripMentionSuffix('send this to Andrew ("this" = the crit (final) report)'),
    {text: 'send this to Andrew', mention: 'the crit (final) report'});
  // Desk + agent wiring: New conversation resets the loop; dispatch
  // strips the suffix and only the AI query carries the label.
  const desk = readFileSync(new URL(
    '../src/workspace/jarvis/jarvis-command-desk.ts', import.meta.url), 'utf8');
  assert.match(desk, /voiceLoop\.resetConversation\(\);/);
  assert.match(desk, /clarifyGate\.cancel\(\);/);
  const agent = readFileSync(new URL(
    '../src/workspace/jarvis/voice/jarvis-voice-agent.ts', import.meta.url), 'utf8');
  assert.match(agent, /stripMentionSuffix\(spokenText\)/);
  assert.match(agent, /const aiQuery = mention \?/);
  assert.doesNotMatch(agent, /askAI\(text,/);
});
