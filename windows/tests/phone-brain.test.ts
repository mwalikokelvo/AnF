import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { SentenceStream, readyBrainModel, brainAskModel, brainCanUsePcFallback, BrainStoppedError, brainStatus, benchmarkLine, type BrainStatus } from '../../android/web/phone-brain.ts';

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
  assert.equal(readyBrainModel(unverifiedOnly), null);
  assert.equal(brainAskModel(unverifiedOnly)?.id, 'gemma3-4b-q4km');
  assert.equal(brainCanUsePcFallback(unverifiedOnly), false);
  assert.equal(brainCanUsePcFallback({...both,available:false}), false);
  assert.equal(brainCanUsePcFallback(null), false);
  assert.equal(brainAskModel({...both,totalMemMb:2000}),null);
  assert.equal(brainCanUsePcFallback({...both,totalMemMb:2000}),false);
  assert.equal(brainCanUsePcFallback(status([{...model('gemma3-4b-q4km',false,false),damaged:true}])),false);
  assert.equal(brainCanUsePcFallback(status([{...model('gemma3-4b-q4km',false,false),partialBytes:10}])),false);
  assert.equal(brainCanUsePcFallback(status([model('gemma3-4b-q4km',false,false)])),true);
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
    const seen:string[]=[];
    const ask = brainAsk('synthetic question', { speakSentences: true,onToken:(_text,soFar)=>seen.push(soFar) });
    const rejected=assert.rejects(ask,BrainStoppedError);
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
    await rejected;
    assert.deepEqual(seen,['First private sentence. ']);
  } finally { env.restore(); }
});

test('actual Android run enables only its phone Stop exception while answering', async () => {
  const source=readFileSync(new URL('../../android/web/main.ts',import.meta.url),'utf8');
  const code=source.split('const run=')[1].split('\n')[0];
  const control=(keep=false,disabled=false)=>({dataset:keep?{keepEnabled:'1'}:{},disabled});
  const stop=control(true), other=control(), initiallyDisabled=control(false,true), existingException=control(true);
  const root={querySelectorAll:()=>[stop,other,initiallyDisabled,existingException],setAttribute:()=>{}};
  const editor={setReadOnly:()=>{}};
  const run=new Function('root','editor','brainStopBtn','notify',
    'let busy=false;const run='+stripTypeScriptTypes(code)+'return run;')(root,editor,stop,(error:string)=>{throw Error(error);});
  await run(async()=>{assert.equal(stop.disabled,false);assert.equal(other.disabled,true);assert.equal(initiallyDisabled.disabled,true);assert.equal(existingException.disabled,false);},true);
  await run(async()=>{assert.equal(stop.disabled,true);assert.equal(other.disabled,true);});
  assert.equal(stop.disabled,false);assert.equal(other.disabled,false);assert.equal(initiallyDisabled.disabled,true);
});

test('actual Desk voice route verifies local first and never falls back from invalid state', async () => {
  const source=readFileSync(new URL('../../android/web/main.ts',import.meta.url),'utf8');
  const code=source.slice(source.indexOf('function routeVoiceQuestion('),source.indexOf('const startHereBtn='));
  const calls:string[]=[];
  let raw:unknown=null;
  const env=fakeSpeechEnv({});
  const native=(globalThis as unknown as {window:{AnFAndroid:{brainStatus:()=>string}}}).window.AnFAndroid;
  native.brainStatus=()=>JSON.stringify(raw);
  const route=new Function('brainStatus','brainAskModel','brainCanUsePcFallback','deskCompanion','notify','brainAsk','boundedBrainHistory','deskReplyState','refreshBrainPanel','BrainStoppedError','prompt','show','autosave','pairing','linkCall','speakSentence',
    stripTypeScriptTypes(code)+'return routeVoiceQuestion;')(
    brainStatus,brainAskModel,brainCanUsePcFallback,{setState:()=>{}},()=>{},
    async(_query:string,options:{modelId:string})=>{calls.push('local:'+options.modelId);return {text:'ok'};},()=>[],()=>{},()=>{},BrainStoppedError,{value:''},()=>{},()=>{},{value:'paired'},
    async()=>{calls.push('pc');return {text:'ok'};},()=>({spoken:false,refused:false}));
  const run=async(s:unknown)=>{calls.length=0;raw=s;route('synthetic question');await Promise.resolve();await Promise.resolve();return [...calls];};
  try {
  assert.deepEqual(await run(status([model('gemma3-4b-q4km',true,false)])),['local:gemma3-4b-q4km']);
  assert.deepEqual(await run({...status([model('gemma3-4b-q4km',true,true),model('gemma3-1b-q4km',true,false)]),totalMemMb:3000}),['local:gemma3-1b-q4km']);
  assert.deepEqual(await run(null),[]);
  assert.deepEqual(await run({...status([model('gemma3-4b-q4km',false,false)]),available:false}),[]);
  assert.deepEqual(await run({...status([model('gemma3-4b-q4km',false,false)]),totalMemMb:2000}),[]);
  assert.deepEqual(await run(status([{...model('gemma3-4b-q4km',true,false),damaged:true}])),[]);
  const empty=status([model('gemma3-4b-q4km',false,false)]);
  for(const totalMemMb of ['malformed',null,-1,{},true]){
    assert.deepEqual(await run({...empty,totalMemMb}),[]);
    assert.equal(brainStatus(),null);
  }
  for(const state of ['invalid',null,undefined]){
    assert.deepEqual(await run({...empty,state}),[]);
    assert.equal(brainStatus(),null);
  }
  for(const state of ['download','generate','delete']){
    assert.deepEqual(await run({...empty,state}),[]);
    assert.equal(brainStatus()?.state,state);
  }
  assert.deepEqual(await run({...empty,totalMemMb:0}),['pc']);
  assert.deepEqual(await run(empty),['pc']);
  } finally { env.restore(); }
});
