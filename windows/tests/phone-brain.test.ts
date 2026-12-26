import test from 'node:test';
import assert from 'node:assert/strict';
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
  noNative?: boolean;
  deferNative?: boolean;
  throwNative?: boolean;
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
    AnFAndroid: options.noNative ? undefined : {
      speakQueued: (...args: unknown[]) => {
        nativeCalls.push(args);
        if (options.throwNative) throw Error('synthetic bridge fault');
        if (!options.deferNative) {
          const callback = (g.window as Record<string, (id: string, accepted: boolean) => void>).anfSpeechResult;
          if (callback) callback(String(args[0]), options.nativeQueued === true);
        }
        return options.nativeQueued === true;
      },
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

test('speakSentence stays text-only when native refuses and only remote web voices exist', async () => {
  const env = fakeSpeechEnv({ nativeQueued: false, webVoices: [remoteVoice, unknownVoice] });
  try {
    const outcome = await speakSentence('Private synthetic sentence.');
    assert.deepEqual(outcome, { spoken: false, refused: true });
    assert.equal(env.utterances.length, 0, 'no default/remote utterance');
  } finally { env.restore(); }
});

test('speakSentence uses a verified local web voice only without a native bridge', async () => {
  const env = fakeSpeechEnv({ noNative: true, webVoices: [remoteVoice, localVoice] });
  try {
    const outcome = await speakSentence('Private synthetic sentence.');
    assert.deepEqual(outcome, { spoken: true, refused: false });
    assert.equal(env.utterances.length, 1);
    assert.equal(env.utterances[0].voice, localVoice);
    assert.equal(env.utterances[0].lang, 'en-US');
  } finally { env.restore(); }
});

test('speakSentence passes the chosen voice to native and never falls back past a refusal of it', async () => {
  const env = fakeSpeechEnv({ nativeQueued: false, webVoices: [localVoice], storedVoice: 'cloud-en' });
  try {
    const outcome = await speakSentence('Private synthetic sentence.');
    assert.deepEqual(outcome, { spoken: false, refused: true });
    assert.equal(env.nativeCalls[0][4], 'cloud-en', 'chosen voice checked natively');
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
    assert.equal(reply.spoken, false, 'stopped speech is no longer claimed queued');
    assert.equal(reply.speechRefused, false);
  } finally { env.restore(); }
});

test('native refusal and thrown receipt do not replay into web speech even with an installed local web voice', async () => {
  for (const throwNative of [false, true]) {
    const env = fakeSpeechEnv({ nativeQueued: false, webVoices: [localVoice], throwNative });
    try {
      assert.deepEqual(await speakSentence('Synthetic only.'), { spoken: false, refused: true });
      assert.equal(env.utterances.length, 0);
    } finally { env.restore(); }
  }
});

test('UI waits for receipt, accepts only explicit true, ignores unknown id and stops late chunks', async () => {
  const env = fakeSpeechEnv({ deferNative: true, webVoices: [localVoice] });
  try {
    const pending = speakSentence('Synthetic word '.repeat(200));
    const w = (globalThis as Record<string, unknown>).window as Record<string, (...args: string[]) => void>;
    let done = false;
    void Promise.resolve(pending).then(() => { done = true; });
    await Promise.resolve();
    assert.equal(done, false);
    assert.equal(env.nativeCalls.length, 1);
    const id = String(env.nativeCalls[0][0]);
    w.anfSpeechResult('wrong', true as unknown as string);
    await Promise.resolve();
    assert.equal(done, false);
    brainCancel('generate');
    assert.deepEqual(await pending, { spoken: false, refused: false });
    w.anfSpeechResult(id, true as unknown as string); // late receipt does not resurrect or replay
    assert.equal(env.nativeCalls.length, 1);
    assert.equal(env.utterances.length, 0);
  } finally { env.restore(); }
});

test('explicit native acceptance queues speech; any other callback payload is refusal without web replay', async () => {
  for (const payload of [true, false, 'true', 1]) {
    const env = fakeSpeechEnv({ deferNative: true, webVoices: [localVoice] });
    try {
      const pending = speakSentence('Synthetic only.');
      const w = (globalThis as Record<string, unknown>).window as Record<string, (...args: string[]) => void>;
      w.anfSpeechResult(String(env.nativeCalls[0][0]), payload as unknown as string);
      assert.deepEqual(await pending, { spoken: payload === true, refused: payload !== true });
      assert.equal(env.utterances.length, 0);
    } finally { env.restore(); }
  }
});

test('missing native receipt times out without replay; late success stays ignored', async (t) => {
  const env = fakeSpeechEnv({ deferNative: true, webVoices: [localVoice] });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const pending = speakSentence('Synthetic only.');
    const w = (globalThis as Record<string, unknown>).window as Record<string, (...args: string[]) => void>;
    const id = String(env.nativeCalls[0][0]);
    t.mock.timers.tick(10_000);
    assert.deepEqual(await pending, { spoken: false, refused: true });
    w.anfSpeechResult(id, true as unknown as string);
    assert.equal(env.utterances.length, 0);
    assert.equal(env.nativeCalls.length, 1);
  } finally { env.restore(); t.mock.timers.reset(); }
});

test('one unconfirmed receipt stops later sentence attempts and returns the complete text', async (t) => {
  const env = fakeSpeechEnv({ deferNative: true, webVoices: [localVoice] });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const ask = brainAsk('synthetic question', { speakSentences: true });
    const w = (globalThis as Record<string, unknown>).window as Record<string, (...args: string[]) => void>;
    const id = String((w as unknown as Record<string, unknown>).__askId);
    w.anfBrainToken(id, 'One synthetic sentence. Two synthetic sentences. ');
    w.anfBrainResult(id, JSON.stringify({ text: 'One synthetic sentence. Two synthetic sentences.' }), '');
    assert.equal(env.nativeCalls.length, 1);
    t.mock.timers.tick(10_000);
    const reply = await ask;
    assert.equal(reply.text, 'One synthetic sentence. Two synthetic sentences.');
    assert.equal(reply.spoken, false);
    assert.equal(reply.speechRefused, true);
    assert.equal(env.nativeCalls.length, 1);
    assert.equal(env.utterances.length, 0);
  } finally { env.restore(); t.mock.timers.reset(); }
});

test('typed speech receipt cannot resolve a model ask, nor model result resolve speech', async () => {
  const env = fakeSpeechEnv({ deferNative: true });
  try {
    const ask = brainAsk('synthetic question');
    const speech = speakSentence('Synthetic line.');
    const w = (globalThis as Record<string, unknown>).window as Record<string, (...args: string[]) => void>;
    const askId = String((w as unknown as Record<string, unknown>).__askId);
    const speechId = String(env.nativeCalls[0][0]);
    let modelDone = false, speechDone = false;
    void ask.then(() => { modelDone = true; });
    void speech.then(() => { speechDone = true; });
    w.anfSpeechResult(askId, true as unknown as string);
    w.anfBrainResult(speechId, 'true', '');
    await Promise.resolve();
    assert.equal(modelDone, false);
    assert.equal(speechDone, false);
    w.anfSpeechResult(speechId, true as unknown as string);
    w.anfBrainResult(askId, JSON.stringify({text:'Synthetic answer'}), '');
    assert.deepEqual(await speech, { spoken: true, refused: false });
    assert.equal((await ask).text, 'Synthetic answer');
  } finally { env.restore(); }
});

test('actual PC voice branch does not display a receipt after view/operation/pairing changed during its await', async () => {
  const { readFileSync } = await import('node:fs');
  const main = readFileSync(new URL('../../android/web/main.ts', import.meta.url), 'utf8');
  const route = main.slice(main.indexOf('function routeVoiceQuestion('), main.indexOf('const startHereBtn=')).
    replace('query:string','query').replace('linkCall<{text:string;notice:string}>','linkCall');
  const invalidate = main.match(/^function invalidatePcSpeech\(\).*$/m)?.[0];
  assert.ok(invalidate);
  const setup = new Function(`
    let deskVoiceGeneration=0,pcSpeechPending=false,active='companion',project={},pairing={value:'synthetic'};
    const receipts=[],notices=[],requests=[],speech=[];let stops=0;
    const brainStatus=()=>null,readyBrainModel=()=>null;
    const deskCompanion={setState(){}},notify=(s)=>notices.push(s);
    const deskReplyState=(...a)=>receipts.push(a),stopSpeechReceipt=()=>{stops++};
    const linkCall=()=>new Promise(resolve=>requests.push(resolve));
    const speakSentence=()=>new Promise(resolve=>speech.push(resolve));
    ${invalidate}
    ${route}
    return {start:routeVoiceQuestion,receipts,requests,speech,
      changeView(){invalidatePcSpeech();active='home';},
      changePair(){invalidatePcSpeech();pairing.value='other';},
      get stops(){return stops;}};
  `);
  for (const mode of ['view','pair','new request','current']) {
    const h = setup();
    h.start('Synthetic question');
    h.requests[0]({text:'Synthetic answer'});
    await Promise.resolve();
    assert.equal(h.speech.length,1);
    if(mode==='view')h.changeView();
    else if(mode==='pair')h.changePair();
    else if(mode==='new request')h.start('New synthetic question');
    h.speech[0]({spoken:true,refused:false});
    await Promise.resolve(); await Promise.resolve();
    assert.equal(h.receipts.length,mode==='current'?1:0);
    assert.equal(h.stops,mode==='current'?0:1);
  }
});
