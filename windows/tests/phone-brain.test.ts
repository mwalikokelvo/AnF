import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LOCAL_API, PHONE_TIERS, PROOF_RECEIPT, defaultThreads, escalationAdvice,
  formatReceipt, localApiAuthorized, localApiBlockers, tierForRam, verdictFor, voiceAllocation,
} from '../../shared/domain/phone-brain.js';
import { renderPhoneBrainPanel } from '../src/workspace/phone-brain-panel.js';
import { SentenceStream, readyBrainModel, benchmarkLine, type BrainStatus } from '../../android/web/phone-brain.ts';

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

test('10.1 GB proof phone lands on the 4B Q4 ctx2048 tier', () => {
  const tier = tierForRam(10.1);
  assert.equal(tier.id, 'phone-10gb');
  assert.equal(tier.paramsB, 4);
  assert.match(tier.quant, /^Q4/);
  assert.equal(tier.contextTokens, 2048);
  assert.equal(tier.whisper, 'small');
  assert.equal(tier.tts, 'kokoro');
});

test('tier table is ascending and covers small phones', () => {
  for (let i = 1; i < PHONE_TIERS.length; i++)
    assert.ok(PHONE_TIERS[i].minRamGb > PHONE_TIERS[i - 1].minRamGb);
  assert.equal(tierForRam(3).paramsB, 1);
  assert.equal(tierForRam(16).paramsB, 8);
});

test('threads default to performance cores, capped by tier', () => {
  const tier = tierForRam(10.1);
  assert.equal(defaultThreads(tier), 4);
  assert.equal(defaultThreads(tier, 4), 4); // SM8350: 1 prime + 3 gold
  assert.equal(defaultThreads(tier, 8), 4); // never spill onto efficiency cores
  assert.equal(defaultThreads(tier, 2), 2);
});

test('proof receipt verdict is usable and formats with device + metrics', () => {
  assert.equal(verdictFor(PROOF_RECEIPT).verdict, 'usable');
  const text = formatReceipt(PROOF_RECEIPT);
  assert.match(text, /SM-G998U1/);
  assert.match(text, /TG 6\.26 tok\/s/);
  assert.match(text, /TTFT 1351 ms/);
  assert.match(text, /Verdict: usable/);
});

test('slow and too-slow receipts escalate down automatically, never up', () => {
  const tier = tierForRam(10.1);
  const slow = { ...PROOF_RECEIPT, tgTokS: 3.5, ttftMs: 3000 };
  assert.equal(verdictFor(slow).verdict, 'slow');
  assert.equal(escalationAdvice(slow, tier).action, 'step-down');
  const dead = { ...PROOF_RECEIPT, tgTokS: 1.2, ttftMs: 9000 };
  assert.equal(verdictFor(dead).verdict, 'too-slow');
  assert.equal(escalationAdvice(dead, tier).automatic, true);
  assert.equal(escalationAdvice(PROOF_RECEIPT, tier).action, 'keep');
  const fast = { ...PROOF_RECEIPT, tgTokS: 9.5 };
  const offer = escalationAdvice(fast, tier);
  assert.equal(offer.action, 'offer-step-up');
  assert.equal(offer.automatic, false);
  assert.match(offer.detail, /ctx 4096 trial on the same model/);
  const topTier = tierForRam(16);
  assert.equal(escalationAdvice({ ...fast, device: { ...fast.device, ramGb: 24 } }, topTier).action, 'keep');
});

test('voice allocation fits the 10 GB budget with sequential peaks', () => {
  const voice = voiceAllocation(tierForRam(10.1));
  assert.equal(voice.whisper, 'small');
  assert.equal(voice.tts, 'kokoro');
  assert.ok(voice.totalResidentMb < 4500, `resident ${voice.totalResidentMb} MB leaves OS headroom`);
  assert.match(voice.residency, /sequential/);
});

test('local API is off by default and gated on loopback + token', () => {
  assert.equal(DEFAULT_LOCAL_API.enabled, false);
  assert.deepEqual(localApiBlockers(DEFAULT_LOCAL_API), ['disabled by default']);
  const token = 'x'.repeat(40);
  assert.deepEqual(localApiBlockers({ enabled: true, bind: '127.0.0.1', port: 11435, token }), []);
  assert.ok(localApiBlockers({ enabled: true, bind: '0.0.0.0', port: 11435, token }).length > 0);
  assert.ok(localApiBlockers({ enabled: true, bind: '127.0.0.1', port: 11435 }).length > 0);
  assert.ok(localApiBlockers({ enabled: true, bind: '127.0.0.1', port: 80, token }).length > 0);
});

test('bearer authorization is exact and fails closed', () => {
  const token = 'y'.repeat(40);
  const cfg = { enabled: true, bind: '127.0.0.1', port: 11435, token };
  assert.equal(localApiAuthorized(`Bearer ${token}`, cfg), true);
  assert.equal(localApiAuthorized(`Bearer ${'z'.repeat(40)}`, cfg), false);
  assert.equal(localApiAuthorized(undefined, cfg), false);
  assert.equal(localApiAuthorized(`Bearer ${token}`, DEFAULT_LOCAL_API), false);
});

test('panel renders receipt, active tier, voice and API gate; escapes input', () => {
  const html = renderPhoneBrainPanel(PROOF_RECEIPT, DEFAULT_LOCAL_API);
  assert.match(html, /SM-G998U1/);
  assert.match(html, /TG 6\.26 tok\/s/);
  assert.match(html, /pb-active/);
  assert.match(html, /Whisper small/);
  assert.match(html, /Local API: off/);
  const evil = { ...PROOF_RECEIPT, device: { ...PROOF_RECEIPT.device, model: '<script>x</script>' } };
  assert.doesNotMatch(renderPhoneBrainPanel(evil, DEFAULT_LOCAL_API), /<script>/i);
});
