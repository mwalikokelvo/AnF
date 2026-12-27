import test from 'node:test';
import assert from 'node:assert/strict';
import { SentenceStream, readyBrainModel, benchmarkLine, lowRamPreselect, lowRamAdvice, type BrainStatus } from '../../android/web/phone-brain.ts';

// Pure phone-brain client rules: sentence streaming for speech, which
// downloaded model answers, and the benchmark receipt wording. The
// native mirror of the splitter is checked by PhoneBrainCheck (Java).

test('sentence stream splits on finished sentences only', () => {
  const stream = new SentenceStream();
  assert.deepEqual(stream.feed('Hello'), []);
  assert.deepEqual(stream.feed(' world. How are'), ['Hello world.']);
  assert.deepEqual(stream.feed(' you? Pi is 3.14 roughly! Wait...'),
    ['How are you?', 'Pi is 3.14 roughly!']);
  assert.equal(stream.flush(), 'Wait...');
  assert.equal(stream.flush(), '');
});

test('sentence stream keeps titles, initials and closing quotes together', () => {
  const stream = new SentenceStream();
  assert.deepEqual(
    stream.feed('Dr. Smith said "go now." Then J. R. left. Done'),
    ['Dr. Smith said "go now."', 'Then J. R. left.'],
  );
  const lines = new SentenceStream();
  assert.deepEqual(lines.feed('First line\nSecond'), ['First line']);
});

function status(models: BrainStatus['models']): BrainStatus {
  return {
    available: true, state: 'none', loadedModel: null, readyModel: null,
    contextTokens: 2048, threads: 4, models, benchmark: null,
  };
}
const model = (id: string, downloaded: boolean, verified: boolean) => ({
  id, label: id, fileName: id + '.gguf', sizeBytes: 1, sizeLabel: '1 MB',
  sha256: 'x'.repeat(64), downloaded, damaged: false, verified, partialBytes: 0,
});

test('ready model prefers verified over merely downloaded', () => {
  // A size-complete but unverified 4B must not shadow a verified 1B.
  const both = status([model('gemma3-4b-q4km', true, false), model('gemma3-1b-q4km', true, true)]);
  assert.equal(readyBrainModel(both)?.id, 'gemma3-1b-q4km');
  const unverifiedOnly = status([model('gemma3-4b-q4km', true, false)]);
  assert.equal(readyBrainModel(unverifiedOnly)?.id, 'gemma3-4b-q4km');
  assert.equal(readyBrainModel(status([model('gemma3-4b-q4km', false, false)])), null);
  // Catalogue order: Gemma 4B default wins when both verified; Qwen
  // answers when it is the downloaded one.
  const bothVerified = status([
    model('gemma3-4b-q4km', true, true), model('qwen3-1.7b-q4km', true, true),
    model('gemma3-1b-q4km', true, true)]);
  assert.equal(readyBrainModel(bothVerified)?.id, 'gemma3-4b-q4km');
  const qwenOnly = status([
    model('gemma3-4b-q4km', false, false), model('qwen3-1.7b-q4km', true, true),
    model('gemma3-1b-q4km', false, false)]);
  assert.equal(readyBrainModel(qwenOnly)?.id, 'qwen3-1.7b-q4km');
  assert.equal(readyBrainModel(null), null);
  assert.equal(readyBrainModel({ ...both, available: false }), null);
});

test('benchmark line is honest before and after a real answer', () => {
  assert.ok(benchmarkLine(null).includes('No benchmark yet'));
  const line = benchmarkLine({
    modelId: 'gemma3-4b-q4km', loadMs: -1, ttftMs: 1351, tokens: 100,
    elapsedMs: 16000, tokensPerSecond: 6.26, contextTokens: 2048, threads: 4, at: 0,
  });
  // Already-resident model: no load time is claimed for this answer.
  assert.equal(line.includes('load '), false);
  assert.ok(line.includes('first token 1351 ms'));
  assert.ok(line.includes('6.26 tok/s'));
  assert.ok(line.includes('(Gemma 3 4B)'));
  const qwen = benchmarkLine({
    modelId: 'qwen3-1.7b-q4km', loadMs: 900, ttftMs: 400, tokens: 50,
    elapsedMs: 5000, tokensPerSecond: 10, contextTokens: 2048, threads: 4, at: 0,
  });
  assert.ok(qwen.includes('(Qwen3 1.7B)'));
  assert.ok(qwen.includes('load 0.9s'));
});

test('low-RAM preselect aligns with the native Qwen floor (3400 MB)', () => {
  const ids = ['gemma3-4b-q4km', 'qwen3-1.7b-q4km', 'gemma3-1b-q4km'];
  assert.equal(lowRamPreselect(3700, ids), 'qwen3-1.7b-q4km'); // marketed 4 GB class
  assert.equal(lowRamPreselect(3400, ids), 'qwen3-1.7b-q4km');
  assert.equal(lowRamPreselect(3399, ids), 'gemma3-1b-q4km');
  assert.equal(lowRamPreselect(undefined, ids), 'gemma3-1b-q4km');
  assert.equal(lowRamPreselect(3700, ['gemma3-4b-q4km']), null);
  assert.equal(lowRamPreselect(2500, ids), 'gemma3-1b-q4km');
  assert.equal(lowRamPreselect(2499, ids), null); // native refuses even the 1B
  assert.equal(lowRamPreselect(1900, ids), null);
});

test('low-RAM advice never names a model native would refuse', () => {
  assert.ok(lowRamAdvice(3700).includes('Qwen3 1.7B or Gemma 1B'));
  assert.ok(lowRamAdvice(3400).includes('Qwen3 1.7B or Gemma 1B'));
  const mid = lowRamAdvice(3000);
  assert.ok(mid.includes('Gemma 1B model is the safer choice'));
  assert.equal(mid.includes('Qwen3 1.7B or'), false);
  assert.ok(lowRamAdvice(2500).includes('Gemma 1B'));
  assert.ok(lowRamAdvice(2499).includes('below every catalogue'));
  assert.ok(lowRamAdvice(1900).includes('below every catalogue'));
  assert.equal(lowRamAdvice(12000), '');
  assert.equal(lowRamAdvice(undefined), '');
});

// Private generated text must never reach a network or default voice:
// only a verified local voice may speak it, otherwise text-only.
import { pickLocalWebVoice, speakSentence, brainAsk, brainCancel } from '../../android/web/phone-brain.ts';

const localVoice = { name: 'Local EN', voiceURI: 'local-en', lang: 'en-US', localService: true };
const remoteVoice = { name: 'Cloud EN', voiceURI: 'cloud-en', lang: 'en-US', localService: false };
const unknownVoice = { name: 'Mystery EN', voiceURI: 'mystery-en', lang: 'en-US' };

test('web voice pick requires a verified local service', () => {
  assert.equal(pickLocalWebVoice([remoteVoice, localVoice], '', 'en-US'), localVoice);
  assert.equal(pickLocalWebVoice([remoteVoice], '', 'en-US'), null);
  assert.equal(pickLocalWebVoice([unknownVoice], '', 'en-US'), null);
  assert.equal(pickLocalWebVoice([], '', 'en-US'), null);
  assert.equal(pickLocalWebVoice(undefined, '', 'en-US'), null);
  // A chosen remote/unknown voice is refused, never replaced by default.
  assert.equal(pickLocalWebVoice([remoteVoice, localVoice], 'cloud-en', 'en-US'), null);
  assert.equal(pickLocalWebVoice([unknownVoice, localVoice], 'mystery-en', 'en-US'), null);
  assert.equal(pickLocalWebVoice([remoteVoice, localVoice], 'local-en', 'en-US'), localVoice);
  // No local voice for the language: text-only, not a wrong-language voice.
  assert.equal(pickLocalWebVoice([{ ...localVoice, lang: 'es-ES' }], '', 'en-US'), null);
});

function fakeSpeechEnv(options: {
  nativeQueued?: boolean;
  webVoices?: unknown[];
  storedVoice?: string;
}) {
  const g = globalThis as Record<string, unknown>;
  const saved = { window: g.window, localStorage: g.localStorage, SpeechSynthesisUtterance: g.SpeechSynthesisUtterance };
  const utterances: { text: string; voice?: unknown; lang?: string }[] = [];
  const nativeCalls: unknown[][] = [];
  let webCancels = 0;
  let nativeStops = 0;
  g.SpeechSynthesisUtterance = class {
    voice: unknown; lang = ''; rate = 1; pitch = 1; text: string;
    constructor(text: string) { this.text = text; }
  };
  g.localStorage = {
    getItem: (key: string) => key === 'anf-reader-voice' ? (options.storedVoice ?? '') : '',
  };
  g.window = {
    __anfBrainToken: 'test-token',
    navigator: { language: 'en-US' },
    AnFAndroid: {
      speakQueued: (...args: unknown[]) => { nativeCalls.push(args); return options.nativeQueued === true; },
      stopSpeaking: () => { nativeStops++; },
      brainCancelKind: () => {},
      brainAsk: (id: string) => { (g.window as Record<string, unknown>).__askId = id; },
    },
    speechSynthesis: {
      getVoices: () => options.webVoices ?? [],
      speak: (u: { text: string; voice?: unknown; lang?: string }) => { utterances.push(u); },
      cancel: () => { webCancels++; },
    },
  };
  return {
    utterances, nativeCalls,
    get webCancels() { return webCancels; },
    get nativeStops() { return nativeStops; },
    restore() { Object.assign(g, saved); },
  };
}

test('speakSentence stays text-only when native refuses and only remote web voices exist', () => {
  const env = fakeSpeechEnv({ nativeQueued: false, webVoices: [remoteVoice, unknownVoice] });
  try {
    const outcome = speakSentence('Private synthetic sentence.');
    assert.deepEqual(outcome, { spoken: false, refused: true });
    assert.equal(env.utterances.length, 0, 'no default/remote utterance');
  } finally { env.restore(); }
});

test('speakSentence uses a verified local web voice with the voice set explicitly', () => {
  const env = fakeSpeechEnv({ nativeQueued: false, webVoices: [remoteVoice, localVoice] });
  try {
    const outcome = speakSentence('Private synthetic sentence.');
    assert.deepEqual(outcome, { spoken: true, refused: false });
    assert.equal(env.utterances.length, 1);
    assert.equal(env.utterances[0].voice, localVoice);
    assert.equal(env.utterances[0].lang, 'en-US');
  } finally { env.restore(); }
});

test('speakSentence passes the chosen voice to native and never falls back past a refusal of it', () => {
  const env = fakeSpeechEnv({ nativeQueued: false, webVoices: [localVoice], storedVoice: 'cloud-en' });
  try {
    const outcome = speakSentence('Private synthetic sentence.');
    assert.deepEqual(outcome, { spoken: false, refused: true });
    assert.equal(env.nativeCalls[0][3], 'cloud-en', 'chosen voice checked natively');
    assert.equal(env.utterances.length, 0);
  } finally { env.restore(); }
});

test('late stop cancels queued speech and late tokens stay silent', async () => {
  const env = fakeSpeechEnv({ nativeQueued: true });
  try {
    const ask = brainAsk('synthetic question', { speakSentences: true });
    const w = (globalThis as Record<string, unknown>).window as Record<string, (...args: string[]) => void>;
    const id = String((w as unknown as Record<string, unknown>).__askId);
    w.anfBrainToken(id, 'First private sentence. ');
    assert.equal(env.nativeCalls.length, 1);
    brainCancel('generate');
    assert.equal(env.nativeStops, 1, 'native queue stopped');
    assert.equal(env.webCancels, 1, 'web speech cancelled too');
    w.anfBrainToken(id, 'Late private sentence. ');
    assert.equal(env.nativeCalls.length, 1, 'late token after stop is not spoken');
    w.anfBrainResult(id, JSON.stringify({
      text: 'First private sentence. Late private sentence.', modelId: 'gemma3-1b-q4km',
      benchmark: { modelId: 'gemma3-1b-q4km', loadMs: -1, ttftMs: 1, tokens: 2, elapsedMs: 10, tokensPerSecond: 1, contextTokens: 2048, threads: 4, at: 0 },
    }), '');
    const reply = await ask;
    assert.equal(reply.spoken, true);
    assert.equal(reply.speechRefused, false);
  } finally { env.restore(); }
});
