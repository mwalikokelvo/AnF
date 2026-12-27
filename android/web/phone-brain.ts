// Phone brain client: talks to the native PhoneBrain through the
// AnFAndroid bridge. The model runs fully offline on this phone; when no
// verified model is downloaded, callers get an honest NO_MODEL error and
// must say so — never a simulated reply.

export interface BrainModelStatus {
  id: string;
  label: string;
  fileName: string;
  sizeBytes: number;
  sizeLabel: string;
  sha256: string;
  licence?: string;
  downloaded: boolean;
  damaged: boolean;
  verified: boolean;
  partialBytes: number;
}

export interface BrainBenchmark {
  modelId: string;
  loadMs: number;
  ttftMs: number;
  tokens: number;
  elapsedMs: number;
  tokensPerSecond: number;
  contextTokens: number;
  threads: number;
  at: number;
}

export interface BrainStatus {
  available: boolean;
  state: string;
  loadedModel: string | null;
  readyModel: string | null;
  contextTokens: number;
  threads: number;
  totalMemMb?: number;
  models: BrainModelStatus[];
  benchmark: BrainBenchmark | null;
  unavailableReason?: string;
}

export interface BrainReply {
  text: string;
  modelId: string;
  benchmark: BrainBenchmark;
  /** Sentence speech actually queued on a verified local voice. */
  spoken?: boolean;
  /** Speech was asked for but refused: no verified local voice, so the
   *  reply stayed text-only instead of using a network/default voice. */
  speechRefused?: boolean;
}

interface BrainBridge {
  brainStatus?(): string;
  brainDownload?(id: string, modelId: string, token: string): void;
  brainAsk?(id: string, modelId: string, prompt: string, historyJson: string, token: string): void;
  brainCancel?(token: string): void;
  brainCancelKind?(token: string, kind: string): void;
  brainDelete?(id: string, modelId: string, token: string): void;
  speakQueued?(text: string, token: string, rate: number, voiceName: string, pitch: number): boolean;
  setVoice?(name: string, pitch: number): void;
  stopSpeaking?(): void;
}

export interface BrainHistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

/**
 * Per-activity token the native side delivers only to the local main
 * frame. The JS bridge also exists in allowed subframes (YouTube embed),
 * which cannot read this value, so they cannot download/delete/ask.
 */
function brainToken(): string {
  const token = (window as unknown as { __anfBrainToken?: unknown }).__anfBrainToken;
  if (typeof token !== 'string' || !token) {
    throw new Error('Phone brain is still starting. Try again in a moment.');
  }
  return token;
}

const bridge = (): BrainBridge | undefined =>
  (window as unknown as { AnFAndroid?: BrainBridge }).AnFAndroid;

export function brainAvailable(): boolean {
  return typeof bridge()?.brainStatus === 'function';
}

export function brainStatus(): BrainStatus | null {
  const native = bridge();
  if (!native?.brainStatus) return null;
  try {
    const status = JSON.parse(native.brainStatus()) as BrainStatus;
    if (typeof status?.available !== 'boolean' || !['none','download','generate','delete'].includes(status.state)
      || (status.totalMemMb !== undefined && (typeof status.totalMemMb !== 'number' || !Number.isFinite(status.totalMemMb) || status.totalMemMb < 0))
      || !Array.isArray(status.models)
      || status.models.some(m => !m || typeof m.id !== 'string' || typeof m.label !== 'string'
        || typeof m.downloaded !== 'boolean' || typeof m.verified !== 'boolean'
        || typeof m.damaged !== 'boolean' || !Number.isFinite(m.partialBytes) || m.partialBytes < 0
        || (m.verified && (!m.downloaded || m.damaged)))) return null;
    return status;
  } catch {
    return null;
  }
}

// Match the native RAM floors. Unknown RAM is still checked by native
// at first use; don't claim a benchmark or a loaded model from metadata.
export function modelFitsPhone(status: BrainStatus, model: BrainModelStatus): boolean {
  const floor = model.id === 'gemma3-4b-q4km' ? 5000
    : model.id === 'qwen3-1.7b-q4km' ? 3400
    : model.id === 'gemma3-1b-q4km' ? 2500 : 0;
  const ram = status.totalMemMb;
  return floor > 0 && (ram === undefined || ram === 0 || (Number.isFinite(ram) && ram >= floor));
}

export function readyBrainModel(status: BrainStatus | null): BrainModelStatus | null {
  if (!status?.available) return null;
  return status.models.find(m => m.downloaded && !m.damaged && m.verified && modelFitsPhone(status, m)) ?? null;
}

// A complete unverified file can be asked locally; native verifies its
// SHA before loading it. It is not a ready model until that succeeds.
export function brainAskModel(status: BrainStatus | null): BrainModelStatus | null {
  if (!status?.available) return null;
  return readyBrainModel(status) ?? status.models.find(m => m.downloaded && !m.damaged && modelFitsPhone(status, m)) ?? null;
}

export function brainCanUsePcFallback(status: BrainStatus | null): boolean {
  return !!status?.available && status.models.some(m => modelFitsPhone(status, m)) && status.state === 'none'
    && status.models.every(m => !m.downloaded && !m.damaged && !m.verified && m.partialBytes === 0);
}

export class BrainStoppedError extends Error {
  constructor() { super('Stopped the local answer. No reply was saved.'); this.name = 'BrainStoppedError'; }
}

/** Low-RAM preselect, aligned with the native RAM floors: Qwen3 from
 *  3400 MB reported (marketed 4 GB class), else the 1B fallback. */
export function lowRamPreselect(totalMemMb: number | undefined, modelIds: readonly string[]): string | null {
  if (totalMemMb !== undefined && (!Number.isFinite(totalMemMb) || totalMemMb < 0)) return null;
  if (totalMemMb !== undefined && totalMemMb >= 3400 && modelIds.includes('qwen3-1.7b-q4km')) {
    return 'qwen3-1.7b-q4km';
  }
  if (totalMemMb !== undefined && totalMemMb > 0 && totalMemMb < 2500) return null;
  return modelIds.includes('gemma3-1b-q4km') ? 'gemma3-1b-q4km' : null;
}

/** Low-RAM panel advice mirroring the native floors: never call a
 *  model the native side would refuse the safer choice. */
export function lowRamAdvice(totalMemMb: number | undefined): string {
  if (totalMemMb === undefined || !Number.isFinite(totalMemMb) || totalMemMb <= 0 || totalMemMb >= 7000) return '';
  const gb = Math.round(totalMemMb / 1024);
  if (totalMemMb >= 3400) {
    return ` This phone has about ${gb} GB of RAM, so a smaller model (Qwen3 1.7B or Gemma 1B) is the safer choice; the 4B model may run out of memory.`;
  }
  if (totalMemMb >= 2500) {
    return ` This phone has about ${gb} GB of RAM, so the smaller Gemma 1B model is the safer choice; the 4B and Qwen3 models need more RAM than this phone has.`;
  }
  return ` This phone has about ${gb} GB of RAM, which is below every catalogue model's floor, so the phone brain cannot load a model here; the paired PC or a browser AI can still answer.`;
}

interface Pending {
  resolve: (json: string) => void;
  reject: (error: Error) => void;
  onToken?: (text: string) => void;
  onProgress?: (percent: number, doneBytes: number, totalBytes: number, phase: string) => void;
  timer: ReturnType<typeof setTimeout>;
  cancelKind: 'generate' | 'download' | null;
}

// Random start: after a page reload the pending map is empty while a
// native operation may still be running, and its result must not land
// on a new call that reused the same small id.
let sequence = 100_000_000 + Math.floor(Math.random() * 800_000_000);
const pending = new Map<string, Pending>();

function installCallbacks(): void {
  const target = window as unknown as Record<string, unknown>;
  if (target.anfBrainResult) return;
  target.anfBrainResult = (id: string, json: string, error: string) => {
    const entry = pending.get(id);
    if (!entry) return;
    pending.delete(id);
    clearTimeout(entry.timer);
    if (error) entry.reject(new Error(error));
    else entry.resolve(json);
  };
  target.anfBrainProgress = (id: string, json: string) => {
    const entry = pending.get(id);
    if (!entry?.onProgress) return;
    try {
      const progress = JSON.parse(json) as { percent: number; doneBytes: number; totalBytes: number; phase?: string };
      entry.onProgress(progress.percent, progress.doneBytes, progress.totalBytes, progress.phase ?? 'downloading');
    } catch { /* a malformed progress note must not kill the download */ }
  };
  target.anfBrainToken = (id: string, text: string) => {
    pending.get(id)?.onToken?.(text);
  };
}

function call(
  start: (id: string) => void,
  timeoutMs: number,
  handlers?: Pick<Pending, 'onToken' | 'onProgress'>,
  // Which native work a timeout may stop. Kind-scoped so an ask timeout
  // can never kill a download and vice versa; null stops nothing (a
  // delete cannot be cancelled, so its timeout must not claim it was).
  cancelKind: 'generate' | 'download' | null = null,
): Promise<string> {
  installCallbacks();
  return new Promise<string>((resolve, reject) => {
    const id = String(++sequence);
    const timer = setTimeout(() => {
      pending.delete(id);
      // Never leave a native generation/download running orphaned behind
      // a timed-out caller; a partial download is kept for resume.
      if (cancelKind) brainCancel(cancelKind);
      reject(new Error(cancelKind
        ? 'The phone brain did not answer in time and was stopped. Check its status in Chat and try again.'
        : 'The phone brain is taking longer than expected and is still working. Check its status in Chat before trying again.'));
    }, timeoutMs);
    pending.set(id, { resolve, reject, timer, cancelKind, ...handlers });
    try {
      start(id);
    } catch (error) {
      pending.delete(id);
      clearTimeout(timer);
      reject(error instanceof Error ? error : new Error(String(error)));
    }
  });
}

export async function brainDownload(
  modelId: string,
  onProgress?: (percent: number, doneBytes: number, totalBytes: number, phase: string) => void,
): Promise<BrainStatus> {
  const native = bridge();
  if (!native?.brainDownload) throw new Error('Model downloads need the updated Android app.');
  const token = brainToken();
  // A 2.49 GB model on a slow connection can take a long while; the
  // download itself is resumable, so this only bounds one attempt.
  const json = await call((id) => native.brainDownload!(id, modelId, token), 6 * 60 * 60 * 1000, { onProgress }, 'download');
  return JSON.parse(json) as BrainStatus;
}

export async function brainDelete(modelId: string): Promise<BrainStatus> {
  const native = bridge();
  if (!native?.brainDelete) throw new Error('Model deletion needs the updated Android app.');
  const token = brainToken();
  const json = await call((id) => native.brainDelete!(id, modelId, token), 120_000);
  return JSON.parse(json) as BrainStatus;
}

/**
 * Stop phone-brain work. With a kind, only that work stops: a Desk stop
 * ('generate') must never kill a background model download, and a
 * download timeout must never kill an answer or its speech. No kind is
 * the Chat Stop button: whatever is running, plus queued speech.
 */
// Bumped on every generation stop so tokens that arrive late (after
// Stop) can never queue speech for a cancelled answer.
let speechEpoch = 0;

export function brainCancel(kind?: 'generate' | 'download'): void {
  try {
    const native = bridge();
    if (kind && native?.brainCancelKind) native.brainCancelKind(brainToken(), kind);
    else if (!kind) native?.brainCancel?.(brainToken());
  } catch { /* not started yet: nothing to cancel */ }
  // Queued sentence speech stops with generation, not with a download.
  // Both the native queue and any Web Speech utterance are cancelled.
  if (kind !== 'download') {
    speechEpoch++;
    for (const [id, entry] of pending) {
      if (entry.cancelKind !== 'generate') continue;
      pending.delete(id);
      clearTimeout(entry.timer);
      entry.reject(new BrainStoppedError());
    }
    try { bridge()?.stopSpeaking?.(); } catch { /* native speech unavailable */ }
    try { window.speechSynthesis?.cancel(); } catch { /* no web speech */ }
  }
}

/**
 * Splits a token stream into complete sentences, mirroring the native
 * splitter, so each finished sentence can be spoken while the next is
 * still generating.
 */
export class SentenceStream {
  private buffer = '';

  feed(chunk: string): string[] {
    const sentences: string[] = [];
    if (!chunk) return sentences;
    this.buffer += chunk;
    let start = 0;
    for (let i = 0; i < this.buffer.length; i++) {
      const c = this.buffer[i];
      if (c !== '.' && c !== '!' && c !== '?' && c !== '\n') continue;
      let end = i + 1;
      if (c !== '\n') {
        while (end < this.buffer.length && '\"\')\u201d\u2019'.includes(this.buffer[end])) end++;
      }
      if (end >= this.buffer.length) break;
      const next = this.buffer[end];
      if (c === '.' && next === '.') continue;
      if (c === '.' && i > 0 && /\d/.test(this.buffer[i - 1]) && /\d/.test(next)) continue;
      if (c === '.' && isAbbreviation(this.buffer, start, i)) continue;
      if (c !== '\n' && !/\s/.test(next)) continue;
      const sentence = this.buffer.slice(start, end).trim();
      if (sentence) sentences.push(sentence);
      start = end;
      i = end - 1;
    }
    if (start > 0) this.buffer = this.buffer.slice(start);
    return sentences;
  }

  flush(): string {
    const rest = this.buffer.trim();
    this.buffer = '';
    return rest;
  }
}

/** Titles and initials ("Dr. Smith", "J. R. Tolkien") are not full stops. */
function isAbbreviation(text: string, start: number, dot: number): boolean {
  let begin = dot;
  while (begin > start && /[A-Za-z]/.test(text[begin - 1])) begin--;
  const word = text.slice(begin, dot).toLowerCase();
  if (word.length === 1) return true;
  return ['dr', 'mr', 'mrs', 'ms', 'prof', 'sr', 'jr', 'st', 'mt', 'rev', 'hon',
    'gen', 'sen', 'rep', 'gov', 'sgt', 'capt', 'lt', 'col'].includes(word);
}

export interface LocalWebVoice {
  name: string;
  voiceURI?: string;
  lang: string;
  localService?: boolean;
  default?: boolean;
}

/**
 * The only Web Speech voice allowed to speak private generated text: one
 * the browser reports as a local service. A chosen voice that is remote
 * (or unknown) is refused, never replaced by the default voice; with no
 * chosen voice, a local voice for the page language is required.
 */
export function pickLocalWebVoice(
  voices: readonly LocalWebVoice[] | null | undefined,
  chosenName: string,
  language: string,
): LocalWebVoice | null {
  if (!voices?.length) return null;
  if (chosenName) {
    const chosen = voices.find((v) => v.voiceURI === chosenName || v.name === chosenName);
    return chosen?.localService === true ? chosen : null;
  }
  const lang = (language || '').toLowerCase().split('-')[0];
  return voices.find((v) => v.localService === true && v.lang.toLowerCase().split('-')[0] === lang)
    ?? null;
}

export interface SpeakOutcome {
  /** At least one chunk was queued on a verified local voice. */
  spoken: boolean;
  /** At least one chunk was refused (no verified local voice). */
  refused: boolean;
}

/**
 * Queue one finished sentence for read-aloud without cutting off the
 * last. Private generated text is spoken only by a verified installed
 * non-network Android voice, or a Web Speech voice reported as a local
 * service; otherwise it stays text-only — no default voice, no network
 * voice, no automatic voice-data download.
 */
export function speakSentence(text: string): SpeakOutcome {
  const native = bridge();
  // The native queue drops utterances over 2000 chars; chunk long
  // sentences at word boundaries instead of losing them silently.
  const chunks: string[] = [];
  let rest = text.trim();
  while (rest.length > 1800) {
    let cut = rest.lastIndexOf(' ', 1800);
    if (cut < 900) cut = 1800;
    chunks.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) chunks.push(rest);
  // The reader's chosen voice/rate/pitch apply to brain speech too, but
  // only when that voice is verified local (checked natively / below).
  const stored = (key: string): string => {
    try { return localStorage.getItem(key) || ''; } catch { return ''; }
  };
  const rate = Number(stored('anf-reader-rate')) || 1;
  const pitch = Number(stored('anf-reader-pitch')) || 1;
  const chosenVoice = stored('anf-reader-voice');
  const outcome: SpeakOutcome = { spoken: false, refused: false };
  for (const chunk of chunks) {
    let queued = false;
    if (native?.speakQueued) {
      try { queued = native.speakQueued(chunk, brainToken(), rate, chosenVoice, pitch) === true; } catch { /* not started */ }
    }
    if (!queued && typeof window !== 'undefined' && window.speechSynthesis) {
      const voice = pickLocalWebVoice(
        window.speechSynthesis.getVoices?.(),
        chosenVoice,
        window.navigator?.language ?? '',
      );
      if (voice) {
        const utterance = new SpeechSynthesisUtterance(chunk);
        utterance.voice = voice as SpeechSynthesisVoice;
        utterance.lang = voice.lang;
        utterance.rate = rate;
        utterance.pitch = pitch;
        window.speechSynthesis.speak(utterance);
        queued = true;
      }
    }
    if (queued) outcome.spoken = true;
    else outcome.refused = true;
  }
  return outcome;
}

export async function brainAsk(
  prompt: string,
  options?: {
    onToken?: (text: string, soFar: string) => void;
    /** Speak each sentence as it completes (Desk voice replies). */
    speakSentences?: boolean;
    /** Named model must be downloaded; empty means the ready model. */
    modelId?: string;
    /** Bounded recent chat, oldest first. */
    history?: BrainHistoryTurn[];
  },
): Promise<BrainReply> {
  const native = bridge();
  if (!native?.brainAsk) throw new Error('The phone brain needs the updated Android app.');
  const token = brainToken();
  const historyJson = JSON.stringify((options?.history ?? []).slice(-6));
  const splitter = new SentenceStream();
  const epoch = speechEpoch;
  let spoken = false;
  let speechRefused = false;
  const speak = (sentence: string): void => {
    if (epoch !== speechEpoch) return; // stopped: late tokens stay silent
    const outcome = speakSentence(sentence);
    spoken = spoken || outcome.spoken;
    speechRefused = speechRefused || outcome.refused;
  };
  let soFar = '';
  const json = await call(
    (id) => native.brainAsk!(id, options?.modelId ?? '', prompt, historyJson, token),
    15 * 60 * 1000, {
    onToken: (text) => {
      if (epoch !== speechEpoch) return;
      soFar += text;
      options?.onToken?.(text, soFar);
      if (options?.speakSentences) {
        for (const sentence of splitter.feed(text)) speak(sentence);
      }
    },
  }, 'generate');
  if (epoch !== speechEpoch) throw new BrainStoppedError();
  if (options?.speakSentences) {
    const rest = splitter.flush();
    if (rest) speak(rest);
  }
  const reply = JSON.parse(json) as BrainReply;
  if (options?.speakSentences) {
    reply.spoken = spoken;
    reply.speechRefused = speechRefused;
  }
  return reply;
}

export function benchmarkLine(benchmark: BrainBenchmark | null | undefined): string {
  if (!benchmark) return 'No benchmark yet — it is recorded from the first real answer on this phone.';
  const load = benchmark.loadMs >= 0 ? `load ${(benchmark.loadMs / 1000).toFixed(1)}s · ` : '';
  const model = benchmark.modelId === 'gemma3-1b-q4km' ? 'Gemma 3 1B'
    : benchmark.modelId === 'gemma3-4b-q4km' ? 'Gemma 3 4B'
    : benchmark.modelId === 'qwen3-1.7b-q4km' ? 'Qwen3 1.7B' : benchmark.modelId;
  return `Last answer on this phone (${model}): ${load}first token ${benchmark.ttftMs} ms · `
    + `${benchmark.tokensPerSecond} tok/s · ${benchmark.tokens} tokens · `
    + `ctx ${benchmark.contextTokens} · ${benchmark.threads} threads.`;
}
