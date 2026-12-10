/**
 * Kevo's speech: an answer that arrives sentence by sentence is one stretch of speech, and can be stopped.
 */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisSpeaker } from '../src/workspace/jarvis/voice/jarvis-speaker';

const g = globalThis as any;
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('Kevo speech stream', () => {
  let spoken: string[];
  let finishCurrent: (() => void) | null;
  let saved: Record<string, unknown>;

  beforeEach(() => {
    spoken = [];
    finishCurrent = null;
    saved = { window: g.window, SpeechSynthesisUtterance: g.SpeechSynthesisUtterance };
    g.SpeechSynthesisUtterance = class { onstart: (() => void) | null = null; onend: (() => void) | null = null; onerror: (() => void) | null = null; constructor(public text: string) {} };
    g.window = {
      speechSynthesis: {
        getVoices: () => [{ name: 'Test', lang: 'en-US', localService: true }],
        cancel: () => { finishCurrent = null; },
        speak: (u: any) => { spoken.push(u.text); finishCurrent = () => u.onend?.(); },
        addEventListener() {}, removeEventListener() {},
      },
    };
  });
  afterEach(() => { g.window = saved.window; g.SpeechSynthesisUtterance = saved.SpeechSynthesisUtterance; });

  it('speaks sentences as they arrive, as one stretch of speech', async () => {
    const events: string[] = [];
    const speaker = new JarvisSpeaker({ onStart: () => events.push('start'), onEnd: () => events.push('end') });
    const stream = speaker.beginStream();
    stream.push('First sentence.');
    await tick();
    assert.deepEqual(spoken, ['First sentence.'], 'speech starts before the answer is complete');
    finishCurrent!();
    await tick();
    assert.deepEqual(events, ['start'], 'waiting for the next sentence is not the end of the reply');
    stream.push('Second sentence.');
    await tick();
    finishCurrent!();
    const done = stream.end();
    await done;
    assert.deepEqual(spoken, ['First sentence.', 'Second sentence.']);
    assert.deepEqual(events, ['start', 'end']);
  });

  it('stop ends a reply that is waiting for its next sentence', async () => {
    const events: string[] = [];
    const speaker = new JarvisSpeaker({ onStart: () => events.push('start'), onEnd: () => events.push('end') });
    const stream = speaker.beginStream();
    stream.push('Only sentence.');
    await tick();
    finishCurrent!();
    await tick();
    speaker.stop();
    stream.push('Too late.');
    await stream.end();
    assert.deepEqual(spoken, ['Only sentence.']);
    assert.deepEqual(events, ['start', 'end']);
    assert.equal(speaker.getIsSpeaking(), false);
  });

  it('a voice that never starts resolves promptly and reports the failure', async () => {
    const errors: string[] = [];
    const events: string[] = [];
    // The engine accepts the utterance but never fires onstart/onend/onerror: the old code waited forever.
    g.window.speechSynthesis.speak = (u: any) => { spoken.push(u.text); };
    const speaker = new JarvisSpeaker({
      onStart: () => events.push('start'),
      onEnd: () => events.push('end'),
      onError: (m) => errors.push(m),
      speakStartTimeoutMs: 30,
    });
    const stream = speaker.beginStream();
    stream.push('Hello there.');
    const started = Date.now();
    await stream.end();
    assert.ok(Date.now() - started < 2000, 'the wedged reply ends promptly instead of hanging');
    assert.equal(errors.length, 1, 'the failure is surfaced once');
    assert.match(errors[0], /couldn't speak/i);
    assert.deepEqual(events, ['start', 'end']);
    assert.equal(speaker.getIsSpeaking(), false);
  });

  it('a voice that always errors reports once instead of churning through every sentence', async () => {
    const errors: string[] = [];
    g.window.speechSynthesis.speak = (u: any) => { spoken.push(u.text); u.onerror?.(); };
    const speaker = new JarvisSpeaker({ onError: (m) => errors.push(m), speakStartTimeoutMs: 1000 });
    const stream = speaker.beginStream();
    stream.push('First sentence. Second sentence.');
    await stream.end();
    assert.equal(spoken.length, 1, 'the stream stops after the first failed sentence');
    assert.equal(errors.length, 1);
    assert.equal(speaker.getIsSpeaking(), false);
  });

  it('no speech engine ends the stream with an error instead of discarding the reply', async () => {
    const errors: string[] = [];
    const { speechSynthesis, ...windowWithoutSpeech } = g.window;
    void speechSynthesis;
    g.window = windowWithoutSpeech;
    const speaker = new JarvisSpeaker({ onError: (m) => errors.push(m) });
    const stream = speaker.beginStream();
    stream.push('Hello there.');
    await stream.end();
    assert.equal(errors.length, 1);
    assert.match(errors[0], /unavailable/i);
    assert.equal(speaker.getIsSpeaking(), false);
  });
});
