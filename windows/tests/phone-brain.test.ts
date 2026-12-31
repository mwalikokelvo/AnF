import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LOCAL_API, PHONE_TIERS, PROOF_RECEIPT, defaultThreads, escalationAdvice,
  formatReceipt, localApiAuthorized, localApiBlockers, tierForRam, verdictFor, voiceAllocation,
} from '../../shared/domain/phone-brain.js';
import { renderPhoneBrainPanel } from '../src/workspace/phone-brain-panel.js';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { SentenceStream, readyBrainModel, brainAskModel, brainCanUsePcFallback, BrainStoppedError, brainStatus, modelFitsPhone, benchmarkLine, lowRamPreselect, lowRamAdvice, type BrainStatus } from '../../android/web/phone-brain.ts';
import { studyCommand, loadSprint, saveSprint, emptySprint, completeDayWithProof, currentDay, todayLine } from '../../shared/domain/study-sprint.js';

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
  for (const invalid of [NaN, Infinity, -Infinity, -1]) assert.equal(lowRamPreselect(invalid, ids), null);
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
  for (const invalid of [NaN, Infinity, -Infinity, -1]) assert.equal(lowRamAdvice(invalid), '');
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
  // routeVoiceQuestion first checks the real study-sprint commands;
  // give the eval slice the same imports main.ts has, plus inert
  // storage/capture seams the study branch would use.
  const route=new Function('brainStatus','brainAskModel','brainCanUsePcFallback','deskCompanion','notify','brainAsk','boundedBrainHistory','deskReplyState','refreshBrainPanel','BrainStoppedError','prompt','show','autosave','pairing','linkCall','speakSentence','studyCommand','loadSprint','saveSprint','emptySprint','completeDayWithProof','currentDay','todayLine','captureDaily','localStorage',
    'let voiceGeneration=0,pairingGeneration=0,viewGeneration=0,project={};class PairingChanged extends Error{};'+stripTypeScriptTypes(code)+'return routeVoiceQuestion;')(
    brainStatus,brainAskModel,brainCanUsePcFallback,{setState:()=>{}},()=>{},
    async(_query:string,options:{modelId:string})=>{calls.push('local:'+options.modelId);return {text:'ok'};},()=>[],()=>{},()=>{},BrainStoppedError,{value:''},()=>{},()=>{},{value:'paired'},
    async()=>{calls.push('pc');return {text:'ok'};},()=>({spoken:false,refused:false}),
    studyCommand,loadSprint,saveSprint,emptySprint,completeDayWithProof,currentDay,todayLine,
    async()=>{},(()=>{const m=new Map<string,string>();return {getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>{m.set(k,v);}};})());
  const run=async(s:unknown)=>{calls.length=0;raw=s;route('synthetic question');await Promise.resolve();await Promise.resolve();return [...calls];};
  try {
  assert.deepEqual(await run(status([model('gemma3-4b-q4km',true,false)])),['local:gemma3-4b-q4km']);
  assert.deepEqual(await run({...status([model('gemma3-4b-q4km',true,true),model('gemma3-1b-q4km',true,false)]),totalMemMb:3000}),['local:gemma3-1b-q4km']);
  assert.deepEqual(await run({...status([model('qwen3-1.7b-q4km',true,false)]),totalMemMb:3400}),['local:qwen3-1.7b-q4km']);
  assert.deepEqual(await run({...status([model('qwen3-1.7b-q4km',true,false)]),totalMemMb:3399}),[]);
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

test('native RAM floor and verification agree for all three model choices', () => {
  const models = [
    model('gemma3-4b-q4km', true, true),
    model('qwen3-1.7b-q4km', true, true),
    model('gemma3-1b-q4km', true, true)
  ];
  for (const [ram, expected] of [[2499, null], [2500, models[2].id], [3399, models[2].id],
    [3400, models[1].id], [4999, models[1].id], [5000, models[0].id]] as const) {
    const current = {...status(models),totalMemMb:ram};
    assert.equal(readyBrainModel(current)?.id ?? null, expected);
    assert.equal(brainAskModel(current)?.id ?? null, expected);
  }
  for (const invalid of [NaN, Infinity, -Infinity, -1]) {
    const current = {...status(models),totalMemMb:invalid};
    assert.ok(models.every(m => !modelFitsPhone(current,m)));
    assert.equal(readyBrainModel(current), null);
    assert.equal(brainAskModel(current), null);
  }
  const qwen = {...status([model(models[1].id,true,false)]),totalMemMb:3400};
  assert.equal(readyBrainModel(qwen),null);
  assert.equal(brainAskModel(qwen)?.id,models[1].id);
  assert.equal(brainCanUsePcFallback(qwen),false);
  assert.equal(brainAskModel({...qwen,totalMemMb:3399}),null);
});

test('actual phone panel does not present another model as the selected one', () => {
  const source=readFileSync(new URL('../../android/web/main.ts',import.meta.url),'utf8');
  const code=source.slice(source.indexOf('function refreshBrainPanel('),source.indexOf('const brainDownloadBtn='));
  const qwen=model('qwen3-1.7b-q4km',true,false), gemma=model('gemma3-1b-q4km',true,true);
  let current={...status([qwen,gemma]),totalMemMb:3400};
  const output={textContent:''}, download={disabled:false}, remove={disabled:false};
  const modelSelect={value:qwen.id,replaceChildren(...options:{value:string}[]){this.value=options[0]?.value??'';},set selectedIndex(n:number){if(n===-1)this.value='';}};
  const licence={textContent:''};
  const refresh=new Function('brainStatus','brainAskModel','modelFitsPhone','lowRamPreselect','lowRamAdvice','benchmarkLine',
    'brainModelSelect','brainStatusText','brainDownloadBtn','brainDeleteBtn','brainBenchmarkText','brainLicenceText','h',
    'let busy=false,brainBusy=false,brainModelChosen=true,brainPoll;'+stripTypeScriptTypes(code)+'return refreshBrainPanel;')(
    ()=>current,brainAskModel,modelFitsPhone,lowRamPreselect,lowRamAdvice,benchmarkLine,modelSelect,output,download,remove,{},licence,(_tag:string,attrs:unknown)=>attrs);
  refresh(); assert.match(output.textContent,/Awaiting verification: qwen3/); assert.equal(download.disabled,false);
  assert.match(licence.textContent,/Licence: see model terms\. One tap downloads inside AnF/);
  current={...current,totalMemMb:3399}; refresh(); assert.match(output.textContent,/Selected model is not usable/); assert.equal(download.disabled,true);
  current={...status([gemma]),totalMemMb:3399}; refresh(); assert.equal(modelSelect.value,''); assert.match(output.textContent,/Selected model is not usable/);
  modelSelect.value=gemma.id; refresh(); assert.match(output.textContent,/Ready offline: gemma3/);
});

test('actual download control only calls a fitting model and requires verified receipt for Ready', async () => {
  const source=readFileSync(new URL('../../android/web/main.ts',import.meta.url),'utf8');
  const code=source.slice(source.indexOf('const brainDownloadBtn='),source.indexOf('const brainStopBtn='));
  const qwen=model('qwen3-1.7b-q4km',false,false);
  let current={...status([qwen]),totalMemMb:3399}, receipt=current;
  let calls=0;
  const progress={textContent:''}, notices:string[]=[];
  const control=new Function('brainModelSelect','brainStatus','modelFitsPhone','refreshBrainPanel','brainProgressText','brainDownload','notify','button',
    'let brainBusy=false;'+stripTypeScriptTypes(code)+'return brainDownloadBtn;')(
    {value:qwen.id},()=>current,modelFitsPhone,()=>{},progress,async()=>{calls++;return receipt;},(s:string)=>notices.push(s),
    (_label:string,click:()=>void)=>({click,disabled:false}));
  const settle=()=>new Promise(resolve=>setImmediate(resolve));
  control.click();await settle();assert.equal(calls,0);
  current={...current,totalMemMb:3400};receipt={...current,models:[{...qwen,downloaded:true}]};
  control.click();await settle();assert.equal(calls,1);assert.match(progress.textContent,/not confirmed ready/);
  receipt={...current,models:[model('gemma3-1b-q4km',true,true)]};
  control.click();await settle();assert.equal(calls,2);assert.match(progress.textContent,/not confirmed ready/);
  receipt={...current,models:[{...qwen,downloaded:true,verified:true}]};
  control.click();await settle();assert.equal(calls,3);assert.match(progress.textContent,/SHA-256 verified/);
});
