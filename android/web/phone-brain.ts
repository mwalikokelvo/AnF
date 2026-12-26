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
  models: BrainModelStatus[];
  benchmark: BrainBenchmark | null;
  unavailableReason?: string;
}

export interface BrainReply {
  text: string;
  modelId: string;
  benchmark: BrainBenchmark;
}

interface BrainBridge {
  brainStatus?(): string;
  brainDownload?(id: string, modelId: string): void;
  brainAsk?(id: string, prompt: string): void;
  brainCancel?(): void;
  brainDelete?(id: string, modelId: string): void;
  speakQueued?(text: string): void;
  stopSpeaking?(): void;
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
    return JSON.parse(native.brainStatus()) as BrainStatus;
  } catch {
    return null;
  }
}

/** The downloaded model that would answer, preferring the 4B catalogue order. */
export function readyBrainModel(status: BrainStatus | null): BrainModelStatus | null {
  if (!status?.available) return null;
  return status.models.find((model) => model.downloaded) ?? null;
}

interface Pending {
  resolve: (json: string) => void;
  reject: (error: Error) => void;
  onToken?: (text: string) => void;
  onProgress?: (percent: number, doneBytes: number, totalBytes: number) => void;
  timer: ReturnType<typeof setTimeout>;
}

let sequence = 0;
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
      const progress = JSON.parse(json) as { percent: number; doneBytes: number; totalBytes: number };
      entry.onProgress(progress.percent, progress.doneBytes, progress.totalBytes);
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
): Promise<string> {
  installCallbacks();
  return new Promise<string>((resolve, reject) => {
    const id = String(++sequence);
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error('The phone brain did not answer in time. It may still be working — check its status in Chat.'));
    }, timeoutMs);
    pending.set(id, { resolve, reject, timer, ...handlers });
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
  onProgress?: (percent: number, doneBytes: number, totalBytes: number) => void,
): Promise<BrainStatus> {
  const native = bridge();
  if (!native?.brainDownload) throw new Error('Model downloads need the updated Android app.');
  // A 2.49 GB model on a slow connection can take a long while; the
  // download itself is resumable, so this only bounds one attempt.
  const json = await call((id) => native.brainDownload!(id, modelId), 6 * 60 * 60 * 1000, { onProgress });
  return JSON.parse(json) as BrainStatus;
}

export async function brainDelete(modelId: string): Promise<BrainStatus> {
  const native = bridge();
  if (!native?.brainDelete) throw new Error('Model deletion needs the updated Android app.');
  const json = await call((id) => native.brainDelete!(id, modelId), 120_000);
  return JSON.parse(json) as BrainStatus;
}

export function brainCancel(): void {
  bridge()?.brainCancel?.();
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
      if (i + 1 >= this.buffer.length) break;
      const next = this.buffer[i + 1];
      if (c === '.' && next === '.') continue;
      if (c === '.' && i > 0 && /\d/.test(this.buffer[i - 1]) && /\d/.test(next)) continue;
      if (c !== '\n' && next !== ' ' && next !== '\n' && next !== '"' && next !== "'") continue;
      const sentence = this.buffer.slice(start, i + 1).trim();
      if (sentence) sentences.push(sentence);
      start = i + 1;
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

/** Queue one finished sentence for Android read-aloud without cutting off the last. */
export function speakSentence(text: string): void {
  const native = bridge();
  if (native?.speakQueued) native.speakQueued(text);
  else if ('speechSynthesis' in window) window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
}

export async function brainAsk(
  prompt: string,
  options?: {
    onToken?: (text: string, soFar: string) => void;
    /** Speak each sentence as it completes (Desk voice replies). */
    speakSentences?: boolean;
  },
): Promise<BrainReply> {
  const native = bridge();
  if (!native?.brainAsk) throw new Error('The phone brain needs the updated Android app.');
  const splitter = new SentenceStream();
  let soFar = '';
  const json = await call((id) => native.brainAsk!(id, prompt), 15 * 60 * 1000, {
    onToken: (text) => {
      soFar += text;
      options?.onToken?.(text, soFar);
      if (options?.speakSentences) {
        for (const sentence of splitter.feed(text)) speakSentence(sentence);
      }
    },
  });
  if (options?.speakSentences) {
    const rest = splitter.flush();
    if (rest) speakSentence(rest);
  }
  return JSON.parse(json) as BrainReply;
}

export function benchmarkLine(benchmark: BrainBenchmark | null | undefined): string {
  if (!benchmark) return 'No benchmark yet — it is recorded from the first real answer on this phone.';
  const load = benchmark.loadMs >= 0 ? `load ${(benchmark.loadMs / 1000).toFixed(1)}s · ` : '';
  return `Last answer on this phone: ${load}first token ${benchmark.ttftMs} ms · `
    + `${benchmark.tokensPerSecond} tok/s · ${benchmark.tokens} tokens · `
    + `ctx ${benchmark.contextTokens} · ${benchmark.threads} threads.`;
}
