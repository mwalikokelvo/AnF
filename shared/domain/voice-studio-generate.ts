/**
 * Voice Studio generate lane — type -> voice picker -> generate ->
 * waveform -> download, extending shared/domain/voice-studio.ts.
 *
 * Routes, honestly labelled:
 *  - local device/Piper voices: speak on-device (existing panel), no file.
 *  - voice pack: PREVIEW ONLY. The 18 pack samples stay byte-identical,
 *    ears verdict FAILED, never substituted, a clone is never labelled
 *    pack, Burt is the standard. This module never renders pack audio.
 *  - BYOK OpenRouter speech: the user's own key, memory-only through
 *    Key Shield (shared/domain/secret-broker.ts), exact host
 *    openrouter.ai, sent only on an explicit Generate tap after the
 *    cost is shown. Text leaves the device on that route — disclosed.
 *  - DEMO: synthetic tone WAV generated locally, labelled DEMO, not
 *    speech, so waveform/play/download can be proven with no key/spend.
 *
 * Catalogue prices checked Dec 28, 2026 (see docs/voice-studio.md);
 * stale-flagged after 45 days. No trackers, no account, no deploy.
 */

export const CATALOGUE_CHECKED = '2026-12-28';
export const CATALOGUE_STALE_DAYS = 45;
/** OpenRouter credit purchases carry a 5.5% fee (checked Dec 28, 2026). */
export const OPENROUTER_CREDIT_FEE = 0.055;
export const OPENROUTER_SPEECH_URL = 'https://openrouter.ai/api/v1/audio/speech';
export const OPENROUTER_HOST = 'openrouter.ai';

export type BillingUnit = 'utf8-bytes' | 'characters' | 'billable-characters';

export interface SpeechModel {
  id: string;
  label: string;
  /** OpenRouter model slug, or null when not verified on OpenRouter. */
  openRouterId: string | null;
  pricePerMillion: number;
  unit: BillingUnit;
  voices: string[];
  truth: string;
  free?: boolean;
}

export const SPEECH_CATALOGUE: SpeechModel[] = [
  {
    id: 'fish-s3-pro', label: 'Fish Audio S3 Pro', openRouterId: null,
    pricePerMillion: 15, unit: 'utf8-bytes', voices: [],
    truth: '$15 per million UTF-8 bytes (accented/CJK text costs more per character). OpenRouter slug UNVERIFIED Dec 28, 2026 — paste the exact model id from your OpenRouter catalogue before generating; nothing is guessed.',
  },
  {
    id: 'fish-s3-pro-free', label: 'Fish Audio s3-pro-free (testing)', openRouterId: null,
    pricePerMillion: 0, unit: 'utf8-bytes', voices: [], free: true,
    truth: 'Free for fair-use testing/development only — still needs a Fish/OpenRouter account and your own key (not no-account, not unlimited). Free output is non-commercial per Fish terms. OpenRouter slug UNVERIFIED — paste the exact id from your catalogue.',
  },
  {
    id: 'stepaudio-3-tts', label: 'StepFun StepAudio 3 TTS', openRouterId: 'stepfun/stepaudio-3-tts',
    pricePerMillion: 14, unit: 'billable-characters', voices: [],
    truth: '$14 per million billable characters on OpenRouter (checked Dec 28, 2026). Billable counting weights some scripts (e.g. Chinese counts 3) — the calculator shows plain characters, so CJK cost can be higher. Seven preset voices; voice ids UNVERIFIED here, use the id from your catalogue.',
  },
  {
    id: 'eleven-v4', label: 'ElevenLabs Eleven v4 (via OpenRouter)', openRouterId: 'elevenlabs/eleven-v4',
    pricePerMillion: 80, unit: 'characters',
    voices: ['george', 'sarah', 'adam', 'alice', 'bella', 'bill', 'brian', 'callum', 'charlie', 'chris', 'daniel', 'eric', 'harry', 'jessica', 'laura', 'liam', 'lily', 'matilda', 'river', 'roger', 'will'],
    truth: '$80 per million characters via OpenRouter (checked Dec 28, 2026), 10,000 characters per request. Synthetic stock voices — never the voice pack.',
  },
];

/** ElevenLabs Creator subscription, for break-even comparison only. */
export const CREATOR_PLAN = {monthlyUsd: 22, creditsPerMonth: 121_000, charsPerCredit: 1};

export function catalogueStale(now: Date = new Date()): boolean {
  const checked = Date.parse(`${CATALOGUE_CHECKED}T00:00:00Z`);
  return now.getTime() - checked > CATALOGUE_STALE_DAYS * 86_400_000;
}

export function utf8Bytes(text: string): number {
  return new TextEncoder().encode(String(text ?? '')).length;
}

/** Characters as a person counts them (code points, so emoji = 1). */
export function charCount(text: string): number {
  return [...String(text ?? '')].length;
}

export interface CostLine {
  modelId: string; label: string; units: number; unit: BillingUnit;
  costUsd: number; costWithCreditFeeUsd: number; truth: string;
}
export interface CostReport {
  characters: number; bytes: number; words: number;
  estMinutes: number; estHours: number;
  lines: CostLine[];
  creator: {monthlyUsd: number; creditsNeeded: number; monthsOfAllowance: number;
    breakEvenCharsPerMonth: Record<string, number>; note: string};
  feeNote: string;
}

/** ~1,000 characters ≈ 1 minute of speech (ElevenLabs' own ratio). */
export function estimateCosts(text: string): CostReport {
  const clean = String(text ?? '');
  const characters = charCount(clean);
  const bytes = utf8Bytes(clean);
  const words = clean.trim() ? clean.trim().split(/\s+/).length : 0;
  const estMinutes = characters / 1000;
  const lines = SPEECH_CATALOGUE.map((m) => {
    const units = m.unit === 'utf8-bytes' ? bytes : characters;
    const costUsd = (units / 1_000_000) * m.pricePerMillion;
    return {modelId: m.id, label: m.label, units, unit: m.unit, costUsd,
      costWithCreditFeeUsd: costUsd * (1 + OPENROUTER_CREDIT_FEE), truth: m.truth};
  });
  const breakEvenCharsPerMonth: Record<string, number> = {};
  for (const m of SPEECH_CATALOGUE) {
    // Characters/month where pay-per-use (incl. credit fee) = Creator $22.
    // Byte-billed models assume 1 byte/char (English); labelled in note.
    breakEvenCharsPerMonth[m.id] = m.pricePerMillion === 0 ? Infinity
      : Math.round((CREATOR_PLAN.monthlyUsd / (1 + OPENROUTER_CREDIT_FEE)) /
          (m.pricePerMillion / 1_000_000));
  }
  return {
    characters, bytes, words, estMinutes, estHours: estMinutes / 60, lines,
    creator: {
      monthlyUsd: CREATOR_PLAN.monthlyUsd,
      creditsNeeded: characters * CREATOR_PLAN.charsPerCredit,
      monthsOfAllowance: characters / CREATOR_PLAN.creditsPerMonth,
      breakEvenCharsPerMonth,
      note: `ElevenLabs Creator is $${CREATOR_PLAN.monthlyUsd}/month for ${CREATOR_PLAN.creditsPerMonth.toLocaleString('en-US')} credits (~121 min; 1 credit = 1 character in the app). Break-even = characters/month where pay-per-use through OpenRouter (incl. the 5.5% credit-buy fee) reaches $22; byte-billed break-even assumes English 1 byte/character. Subscription also buys cloning slots/commercial terms — price is not the whole comparison.`,
    },
    feeNote: 'OpenRouter adds a 5.5% fee when you buy credits, so real pay-per-use cost is the list cost × 1.055 (shown per line). Prices checked Dec 28, 2026; re-check before spending — catalogue is stale-flagged after 45 days.',
  };
}

export function formatUsd(n: number): string {
  if (!Number.isFinite(n)) return '—';
  if (n === 0) return '$0.00';
  if (n < 0.01) return `$${n.toFixed(4)}`;
  return `$${n.toFixed(2)}`;
}

/** Voice picker groups. Pack is preview-only; Piper/device speak locally. */
export interface PickerVoice {id: string; label: string; group: string; note: string; canGenerateFile: boolean}
export function pickerVoices(deviceVoices: {name: string; lang: string; localService?: boolean}[]): PickerVoice[] {
  const local = deviceVoices.filter((v) => v.localService).map((v) => ({
    id: `device:${v.name}`, label: `${v.name} · ${v.lang}`, group: 'Local Piper / device voices',
    note: 'On-device stock voice (Piper where installed, else device voice). Speaks here; no audio file is produced by this route.',
    canGenerateFile: false,
  }));
  const pack: PickerVoice[] = [{
    id: 'pack:preview', label: 'Voice pack — PREVIEW ONLY (ears FAILED)', group: 'Voice pack',
    note: '18 samples stay byte-identical; preview-only until the ears verdict passes (Burt is the standard). Never substituted, and a clone is never labelled pack. Generate is disabled for the pack.',
    canGenerateFile: false,
  }];
  const byok = SPEECH_CATALOGUE.flatMap((m) => (m.voices.length ? m.voices : ['(voice id from your catalogue)'])
    .map((v) => ({
      id: `byok:${m.id}:${v}`, label: `${m.label} — ${v}`, group: 'BYOK OpenRouter catalogue',
      note: m.truth, canGenerateFile: true,
    })));
  const demo: PickerVoice[] = [{
    id: 'demo:tone', label: 'DEMO tone (synthetic, not speech)', group: 'Demo',
    note: 'Local synthetic tone WAV so waveform/play/download can be proven with no key and no spend. It is not speech and never labelled a voice.',
    canGenerateFile: true,
  }];
  return [...local, ...pack, ...byok, ...demo];
}

/** Build the OpenRouter speech request body. Throws on anything unsafe:
 *  no model id, empty/oversized text. (Key-in-body refusal is the
 *  broker's job in sendBytes.) */
export function speechRequestBody(opts: {modelId: string; voice: string; text: string}): string {
  const modelId = opts.modelId.trim();
  if (!/^[a-z0-9][a-z0-9._/-]*$/i.test(modelId)) throw new Error('Enter the exact OpenRouter model id from your catalogue first — it is not guessed here.');
  const text = String(opts.text ?? '').trim();
  if (!text) throw new Error('Write the text first.');
  if (text.length > 10_000) throw new Error('Over 10,000 characters — split the script; per-request caps apply.');
  const body: Record<string, string> = {model: modelId, input: text, response_format: 'mp3'};
  const voice = opts.voice.trim();
  if (voice && !voice.startsWith('(')) body.voice = voice;
  return JSON.stringify(body);
}

/** Waveform peaks from decoded channel data (real audio, not decoration). */
export function waveformPeaks(channel: ArrayLike<number>, buckets = 96): number[] {
  const n = Math.max(8, Math.min(512, Math.floor(buckets) || 96));
  if (!channel.length) return Array(n).fill(0);
  const peaks: number[] = [];
  const per = channel.length / n;
  for (let i = 0; i < n; i++) {
    let peak = 0;
    const start = Math.floor(i * per);
    const end = Math.min(channel.length, Math.max(start + 1, Math.floor((i + 1) * per)));
    for (let j = start; j < end; j++) peak = Math.max(peak, Math.abs(channel[j]));
    peaks.push(Math.min(1, peak));
  }
  return peaks;
}

/** DEMO audio: a short synthetic tone sequence as a real WAV file.
 *  Labelled DEMO everywhere it surfaces; it is not speech. */
export function demoToneWav(seconds = 2, sampleRate = 22050): Uint8Array<ArrayBuffer> {
  const total = Math.max(1, Math.floor(seconds * sampleRate));
  const data = new DataView(new ArrayBuffer(44 + total * 2));
  const writeStr = (off: number, s: string) => { for (let i = 0; i < s.length; i++) data.setUint8(off + i, s.charCodeAt(i)); };
  writeStr(0, 'RIFF'); data.setUint32(4, 36 + total * 2, true); writeStr(8, 'WAVEfmt ');
  data.setUint32(16, 16, true); data.setUint16(20, 1, true); data.setUint16(22, 1, true);
  data.setUint32(24, sampleRate, true); data.setUint32(28, sampleRate * 2, true);
  data.setUint16(32, 2, true); data.setUint16(34, 16, true);
  writeStr(36, 'data'); data.setUint32(40, total * 2, true);
  const notes = [392, 494, 587, 784];
  for (let i = 0; i < total; i++) {
    const t = i / sampleRate;
    const freq = notes[Math.min(notes.length - 1, Math.floor(t / (seconds / notes.length)))];
    const env = Math.min(1, (total - i) / (sampleRate * 0.15), i / (sampleRate * 0.02) + 0.01);
    data.setInt16(44 + i * 2, Math.round(Math.sin(2 * Math.PI * freq * t) * 0.35 * env * 32767), true);
  }
  return new Uint8Array(data.buffer);
}

/** Cloudflare Pages PWA pack: exportable static files. No deploy, no
 *  account, no trackers. The page inside does the same honest routes
 *  (demo + BYOK with memory-only key) standalone. */
export function pwaPackFiles(): Record<string, string> {
  const manifest = JSON.stringify({
    name: 'Voice Studio (Always&Forever)', short_name: 'Voice Studio',
    start_url: '.', display: 'standalone', background_color: '#0b241a', theme_color: '#0b241a',
    icons: [{src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any'}],
  }, null, 2);
  const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="20" fill="#0b241a"/><path d="M20 50h8l6-18 8 36 8-28 6 10h24" stroke="#d4af37" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const sw = `const C='voice-studio-v1';const F=['.','index.html','manifest.webmanifest','icon.svg'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x))))));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);
if(u.origin!==location.origin)return; // BYOK calls go straight to openrouter.ai, never cached
e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));});`;
  const readme = [
    '# Voice Studio — Cloudflare Pages PWA pack (export only)',
    '',
    'Static pack exported from AnF Voice Studio. Nothing was deployed and',
    'no account was created by the export. To host it yourself:',
    '',
    '1. Unzip this pack.',
    '2. Cloudflare dashboard -> Workers & Pages -> Create -> Pages ->',
    '   Upload assets, and drop the unzipped folder in (or use',
    '   `npx wrangler pages deploy .` from inside the folder).',
    '3. Open the pages.dev address it gives you; install as a PWA if wanted.',
    '',
    'Truth labels travel with the pack: DEMO tone is synthetic, not speech;',
    'BYOK text leaves the device to openrouter.ai only when you tap',
    'Generate; your key is memory-only in the page (never stored, logged,',
    'or cached by the service worker); free models still need an account',
    'and key, and free Fish output is non-commercial per Fish terms.',
    'Prices checked Dec 28, 2026 — re-check before spending.',
    'No trackers, no analytics, no ads.',
  ].join('\n');
  return {'index.html': pwaIndexHtml(), 'manifest.webmanifest': manifest,
    'service-worker.js': sw, 'icon.svg': icon, 'README-DEPLOY.md': readme};
}

function pwaIndexHtml(): string {
  // Self-contained page: same cost math + demo + BYOK route, no external
  // requests except the explicit Generate tap to openrouter.ai.
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Voice Studio — Always&amp;Forever</title>
<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon.svg">
<style>body{margin:0;font-family:system-ui,sans-serif;background:#0b241a;color:#f3ecd8}
main{max-width:760px;margin:0 auto;padding:20px}section{background:rgba(255,255,255,.06);
border:1px solid rgba(212,175,55,.35);border-radius:16px;padding:16px;margin:14px 0;backdrop-filter:blur(8px)}
textarea,input,select{width:100%;box-sizing:border-box;margin:6px 0;padding:10px;border-radius:10px;
border:1px solid rgba(212,175,55,.4);background:rgba(0,0,0,.25);color:inherit}
button{min-height:48px;padding:10px 18px;border-radius:12px;border:1px solid #d4af37;
background:#123527;color:#f3ecd8;cursor:pointer}.hint{opacity:.85;font-size:.92em}
canvas{width:100%;height:90px;background:rgba(0,0,0,.25);border-radius:10px}</style></head>
<body><main><h1>Voice Studio</h1>
<p class="hint">Type &rarr; pick a voice &rarr; generate &rarr; waveform &rarr; download in-app.
No trackers. Prices checked Dec 28, 2026 — re-check before spending.</p>
<section><h2>1 · Text</h2><textarea id="text" rows="6" aria-label="Text to speak"
placeholder="Write or paste the script…">Hello. This is the voice studio demo.</textarea>
<p id="cost" class="hint" role="status"></p></section>
<section><h2>2 · Voice</h2><select id="voice" aria-label="Voice">
<option value="demo">DEMO tone (synthetic, not speech)</option>
<option value="elevenlabs/eleven-v4|george">Eleven v4 via OpenRouter — george ($80/M chars)</option>
<option value="stepfun/stepaudio-3-tts|">StepAudio 3 TTS via OpenRouter ($14/M billable chars)</option>
<option value="fish|">Fish S3 Pro ($15/M UTF-8 bytes; model id UNVERIFIED — enter yours below)</option>
</select>
<input id="model" aria-label="OpenRouter model id override" placeholder="Exact OpenRouter model id (only if the picker one is wrong/unverified)">
<input id="vname" aria-label="Voice id override" placeholder="Voice id (if your catalogue names one)">
<p class="hint">Voice pack is preview-only in AnF (ears FAILED, samples byte-identical, never substituted) — it is not rendered here. Free Fish s3-pro-free still needs an account + key, fair-use testing only, free output non-commercial per Fish terms.</p></section>
<section><h2>3 · Generate</h2>
<input id="key" type="password" autocomplete="off" aria-label="Your OpenRouter key (memory only)"
placeholder="Your OpenRouter key — memory only, never stored or logged">
<p class="hint">BYOK: tapping Generate sends your text to openrouter.ai with your key and spends your credits. Cost is shown above before you tap. DEMO sends nothing.</p>
<button id="go" type="button">Generate</button> <span id="status" role="status"></span></section>
<section><h2>4 · Waveform, play, download</h2><canvas id="wave" width="720" height="90"></canvas>
<p><button id="play" type="button">Play / pause</button>
<input id="seek" type="range" min="0" max="1000" value="0" aria-label="Seek" style="width:40%">
<button id="dl" type="button">Download audio</button></p>
<audio id="audio" preload="metadata"></audio></section>
<script>
const $=id=>document.getElementById(id);let blob=null,ext='wav';
function cost(){const t=$('text').value,chars=[...t].length,bytes=new TextEncoder().encode(t).length;
$('cost').textContent=chars+' characters · '+bytes+' UTF-8 bytes · about '+(chars/1000).toFixed(2)+
' min · Fish $'+(bytes/1e6*15).toFixed(4)+' · StepAudio $'+(chars/1e6*14).toFixed(4)+
' · Eleven v4 $'+(chars/1e6*80).toFixed(4)+' (×1.055 with OpenRouter 5.5% credit-buy fee; Creator $22/mo = 121k credits for comparison)';}
$('text').addEventListener('input',cost);cost();
function peaks(buf){const ch=buf.getChannelData(0),n=96,out=[];for(let i=0;i<n;i++){let p=0;
const s=Math.floor(i*ch.length/n),e=Math.max(s+1,Math.floor((i+1)*ch.length/n));
for(let j=s;j<e;j++)p=Math.max(p,Math.abs(ch[j]));out.push(p);}return out;}
async function show(b,label){blob=b;const url=URL.createObjectURL(b);$('audio').src=url;
try{const ctx=new OfflineAudioContext(1,1,44100);
const buf=await ctx.decodeAudioData(await b.arrayBuffer());const pk=peaks(buf);
const c=$('wave'),g=c.getContext('2d');g.clearRect(0,0,c.width,c.height);g.fillStyle='#d4af37';
pk.forEach((p,i)=>{const h=Math.max(2,p*c.height);g.fillRect(i*c.width/96,(c.height-h)/2,c.width/96-1,h);});
$('status').textContent=label+' ready — '+buf.duration.toFixed(1)+'s. Download starts in-app.';}
catch(e){$('status').textContent=label+' ready (waveform decode failed here; play/download still work).';}}
function demoWav(){const sr=22050,sec=2,total=sr*sec,buf=new ArrayBuffer(44+total*2),d=new DataView(buf);
const ws=(o,s)=>{for(let i=0;i<s.length;i++)d.setUint8(o+i,s.charCodeAt(i));};
ws(0,'RIFF');d.setUint32(4,36+total*2,true);ws(8,'WAVEfmt ');d.setUint32(16,16,true);
d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,sr,true);d.setUint32(28,sr*2,true);
d.setUint16(32,2,true);d.setUint16(34,16,true);ws(36,'data');d.setUint32(40,total*2,true);
const notes=[392,494,587,784];for(let i=0;i<total;i++){const t=i/sr;
const f=notes[Math.min(3,Math.floor(t/(sec/4)))];
d.setInt16(44+i*2,Math.round(Math.sin(2*Math.PI*f*t)*0.35*32767),true);}
return new Blob([buf],{type:'audio/wav'});}
$('go').addEventListener('click',async()=>{const v=$('voice').value;
if(v==='demo'){ext='wav';await show(demoWav(),'DEMO tone (synthetic, not speech)');return;}
const key=$('key').value.trim();if(!key){$('status').textContent='Paste your OpenRouter key first (memory only), or use DEMO.';return;}
let[model,voice]=v.split('|');model=$('model').value.trim()||model;voice=$('vname').value.trim()||voice;
if(!model||model==='fish'){$('status').textContent='Enter the exact OpenRouter model id from your catalogue — it is not guessed here.';return;}
$('status').textContent='Generating via openrouter.ai — text leaves this device…';
try{const body={model,input:$('text').value,response_format:'mp3'};if(voice)body.voice=voice;
const r=await fetch('https://openrouter.ai/api/v1/audio/speech',{method:'POST',
headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify(body)});
if(!r.ok)throw new Error('HTTP '+r.status+' '+(await r.text()).slice(0,200).split(key).join('[redacted]'));
ext='mp3';await show(await r.blob(),'Generated audio');}
catch(e){$('status').textContent='Failed: '+String(e).split(key).join('[redacted]');}});
$('play').addEventListener('click',()=>{const a=$('audio');if(a.paused)a.play();else a.pause();});
$('seek').addEventListener('input',()=>{const a=$('audio');
if(a.duration)a.currentTime=a.duration*$('seek').value/1000;});
$('audio').addEventListener('timeupdate',()=>{const a=$('audio');
if(a.duration)$('seek').value=String(Math.round(a.currentTime/a.duration*1000));});
$('dl').addEventListener('click',()=>{if(!blob){$('status').textContent='Generate first.';return;}
const a=document.createElement('a');a.href=URL.createObjectURL(blob);
a.download='voice-studio.'+ext;document.body.append(a);a.click();a.remove();});
if('serviceWorker' in navigator)navigator.serviceWorker.register('service-worker.js');
</script></main></body></html>`;
}

/** Minimal store-only ZIP (no compression) so the PWA pack downloads as
 *  one file in one click, in-app. Deterministic date for reproducibility. */
export function zipStore(files: Record<string, string>): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder();
  const crcTable = Array.from({length: 256}, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc32 = (data: Uint8Array) => {
    let c = 0xffffffff;
    for (const b of data) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const nameBytes = enc.encode(name);
    const data = enc.encode(text);
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true); local.setUint32(22, data.length, true);
    local.setUint16(26, nameBytes.length, true);
    chunks.push(new Uint8Array(local.buffer), nameBytes, data);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true);
    cen.setUint32(16, crc, true);
    cen.setUint32(20, data.length, true); cen.setUint32(24, data.length, true);
    cen.setUint16(28, nameBytes.length, true); cen.setUint32(42, offset, true);
    central.push(new Uint8Array(cen.buffer), nameBytes);
    offset += 30 + nameBytes.length + data.length;
  }
  const centralSize = central.reduce((a, c) => a + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  const count = Object.keys(files).length;
  end.setUint16(8, count, true); end.setUint16(10, count, true);
  end.setUint32(12, centralSize, true); end.setUint32(16, offset, true);
  const all = [...chunks, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((a, c) => a + c.length, 0));
  let at = 0;
  for (const c of all) { out.set(c, at); at += c.length; }
  return out;
}
