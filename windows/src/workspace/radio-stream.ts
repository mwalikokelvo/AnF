/**
 * Live internet radio playback in the desktop app, streamed chunk by chunk
 * instead of downloaded first. The webview CSP (`media-src`) names only a
 * few hosts and a scheme-wide `https:` allowance is forbidden by the repo's
 * own CSP test, so a station on an arbitrary host cannot be handed to the
 * `<audio>` element directly — and Rust `safe_fetch_audio` downloads the
 * whole body before returning, which a live infinite stream never finishes.
 * So Rust `radio_stream` validates the station URL the same way as
 * `safe_fetch` (https only, public hosts only, audio content type required)
 * and sends the audio over a Tauri Channel as it arrives; this module feeds
 * those chunks into a Media Source Extensions SourceBuffer, which is what
 * lets the element play a stream that never ends. Outside the desktop app
 * nothing here runs: `startRadioStream` throws and the caller falls back.
 */
import { safeHttpsUrl } from './online-lookups';

export type RadioStreamMessage =
  | { type: 'data'; bytes: number[] }
  | { type: 'end' }
  | { type: 'error'; message: string };

export interface RadioStreamInfo {
  id: number;
  contentType: string;
  finalUrl: string;
}

export interface RadioStreamHandle {
  id: number;
  /** The MediaSource object URL assigned to the audio element. */
  objectUrl: string;
  /** Stop the Rust stream, detach the element and free the object URL. Safe to call twice. */
  stop(): Promise<void>;
}

/** The one Tauri Channel the Rust command streams chunks through. */
export interface RadioChannel {
  onmessage: ((message: RadioStreamMessage) => void) | null;
}

export interface RadioStreamDeps {
  invoke?: (cmd: string, args: Record<string, unknown>) => Promise<unknown>;
  createChannel?: (onMessage: (message: RadioStreamMessage) => void) => RadioChannel | Promise<RadioChannel>;
  mediaSourceCtor?: (new () => MediaSource) | undefined;
  isTypeSupported?: (mime: string) => boolean;
  createObjectURL?: (source: MediaSource) => string;
  revokeObjectURL?: (url: string) => void;
  /** Called with the Rust-side reason when the stream stops on its own (station died, stalled). */
  onError?: (message: string) => void;
}

function message(err: unknown): string {
  if (typeof err === 'string' && err) return err;
  if (err instanceof Error && err.message) return err.message;
  return 'Could not load that address.';
}

const MIME_BY_CONTENT_TYPE: [RegExp, string][] = [
  [/audio\/mpeg|audio\/mp3/i, 'audio/mpeg'],
  [/audio\/aac/i, 'audio/aac'],
  [/audio\/mp4/i, 'audio/mp4; codecs="mp4a.40.2"'],
  [/audio\/ogg/i, 'audio/ogg; codecs="vorbis"'],
  [/audio\/opus/i, 'audio/ogg; codecs="opus"'],
  [/audio\/x-ms-wma/i, 'audio/x-ms-wma'],
];

/** MSE mime candidates for a station, content type first, then the formats live stations usually send. */
export function radioMimeCandidates(contentType?: string): string[] {
  const out: string[] = [];
  const essence = (contentType || '').split(';')[0].trim().toLowerCase();
  for (const [re, mime] of MIME_BY_CONTENT_TYPE) {
    if (essence && re.test(essence) && !out.includes(mime)) out.push(mime);
  }
  for (const mime of ['audio/mpeg', 'audio/aac', 'audio/mp4; codecs="mp4a.40.2"', 'audio/ogg; codecs="vorbis"', 'audio/ogg; codecs="opus"']) {
    if (!out.includes(mime)) out.push(mime);
  }
  return out;
}

/** The append surface a SourceBuffer presents to the chunk queue. */
export interface AppendTarget {
  readonly updating: boolean;
  appendBuffer(data: Uint8Array): void;
  remove(start: number, end: number): void;
  /** [start, end] of buffered audio in seconds, or undefined when nothing is buffered. */
  bufferedRange(): [number, number] | undefined;
}

/**
 * Feeds stream chunks into a SourceBuffer in order, one append at a time.
 * Chunks that arrive while an append is in flight wait their turn, and
 * played audio older than ~30 s is evicted once more than ~120 s is
 * buffered, so an infinite live stream does not grow memory without bound.
 */
export class RadioChunkQueue {
  private pending: Uint8Array[] = [];
  private ended = false;
  /** Called once the queue is drained after `end()` — the owner ends the MediaSource there. */
  onDrained: (() => void) | null = null;

  constructor(
    private target: AppendTarget,
    private now: () => number,
  ) {}

  get pendingCount(): number {
    return this.pending.length;
  }

  push(chunk: Uint8Array): void {
    this.pending.push(chunk);
    this.drain();
  }

  onUpdateEnd(): void {
    this.drain();
  }

  end(): void {
    this.ended = true;
    this.drain();
  }

  private drain(): void {
    if (this.target.updating) return;
    this.evict();
    const next = this.pending.shift();
    if (next) {
      this.target.appendBuffer(next);
      return;
    }
    if (this.ended) this.onDrained?.();
  }

  private evict(): void {
    const range = this.target.bufferedRange();
    const t = this.now();
    if (!range) return;
    if (range[1] - range[0] > 120 && t - range[0] > 60) {
      this.target.remove(range[0], Math.max(range[0], t - 30));
    }
  }
}

async function defaultInvoke(cmd: string, args: Record<string, unknown>): Promise<unknown> {
  const core = await import('@tauri-apps/api/core');
  return core.invoke(cmd, args);
}

async function defaultChannel(onMessage: (message: RadioStreamMessage) => void): Promise<RadioChannel> {
  const core = await import('@tauri-apps/api/core');
  return new core.Channel<RadioStreamMessage>(onMessage);
}

/**
 * Start playing a live radio station URL through a MediaSource fed by the
 * Rust `radio_stream` command. Returns the handle (with the object URL
 * already assigned to `audio`) once the station has answered and the first
 * SourceBuffer is attached; chunks keep arriving after that. Throws when
 * the URL is not a secure stream, the browser has no Media Source
 * Extensions, the station refuses the connection, or no offered audio
 * format can be played.
 */
export async function startRadioStream(
  url: string,
  audio: HTMLAudioElement,
  deps: RadioStreamDeps = {},
): Promise<RadioStreamHandle> {
  const safe = safeHttpsUrl(url);
  if (!safe) throw new Error('Only secure (https) radio streams can play in the desktop app.');
  const MS = deps.mediaSourceCtor ?? (globalThis as unknown as { MediaSource?: new () => MediaSource }).MediaSource;
  if (!MS) throw new Error('Live radio needs Media Source Extensions, which this browser does not provide.');
  const invokeFn = deps.invoke ?? defaultInvoke;
  const isTypeSupported =
    deps.isTypeSupported ?? ((mime: string) => (globalThis as unknown as { MediaSource?: typeof MediaSource }).MediaSource?.isTypeSupported(mime) ?? false);

  // The handler must be attached before the channel goes to Rust: the pump
  // task starts sending the moment the station answers, which can be before
  // the invoke reply arrives. Early messages wait in `early` until the
  // MediaSource is ready, then drain into the queue in order.
  const early: RadioStreamMessage[] = [];
  const channel = await (deps.createChannel?.((msg) => {
    early.push(msg);
  }) ?? defaultChannel((msg) => {
    early.push(msg);
  }));
  let info: RadioStreamInfo;
  try {
    info = (await invokeFn('radio_stream', { url: safe, channel })) as RadioStreamInfo;
  } catch (err) {
    throw new Error(message(err));
  }
  const id = info.id;
  let stopped = false;
  const stopRust = async (): Promise<void> => {
    try {
      await invokeFn('radio_stream_stop', { id });
    } catch {
      // The stream is already gone; stopping is best-effort.
    }
  };

  const mediaSource = new MS();
  const createObjectURL = deps.createObjectURL ?? ((s: MediaSource) => URL.createObjectURL(s));
  const revokeObjectURL = deps.revokeObjectURL ?? ((u: string) => URL.revokeObjectURL(u));
  const objectUrl = createObjectURL(mediaSource);
  audio.src = objectUrl;

  const sourceOpen = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('The live radio player did not start in time.')), 10000);
    mediaSource.addEventListener('sourceopen', () => {
      clearTimeout(timer);
      resolve();
    });
    mediaSource.addEventListener('error', () => {
      clearTimeout(timer);
      reject(new Error('The live radio player failed to start.'));
    });
  });
  try {
    await sourceOpen;
  } catch (err) {
    await stopRust();
    revokeObjectURL(objectUrl);
    throw err;
  }

  let sourceBuffer: SourceBuffer | undefined;
  for (const mime of radioMimeCandidates(info.contentType)) {
    if (!isTypeSupported(mime)) continue;
    try {
      sourceBuffer = mediaSource.addSourceBuffer(mime);
      break;
    } catch {
      // This format cannot be attached; try the next candidate.
    }
  }
  if (!sourceBuffer) {
    await stopRust();
    revokeObjectURL(objectUrl);
    throw new Error(`This station streams ${info.contentType || 'audio'} in a format this browser cannot play live.`);
  }

  const queue = new RadioChunkQueue(
    {
      get updating() {
        return sourceBuffer!.updating;
      },
      appendBuffer: (data) => sourceBuffer!.appendBuffer(data as unknown as BufferSource),
      remove: (start, end) => sourceBuffer!.remove(start, end),
      bufferedRange: () => {
        const b = sourceBuffer!.buffered;
        return b.length ? [b.start(0), b.end(b.length - 1)] : undefined;
      },
    },
    () => audio.currentTime,
  );
  sourceBuffer.addEventListener('updateend', () => queue.onUpdateEnd());
  let streamEnded = false;
  queue.onDrained = () => {
    if (streamEnded && mediaSource.readyState === 'open') {
      try {
        mediaSource.endOfStream();
      } catch {
        // Already ended or detached; nothing to do.
      }
    }
  };
  channel.onmessage = (msg) => {
    if (stopped) return;
    if (msg.type === 'data') {
      queue.push(new Uint8Array(msg.bytes));
    } else if (msg.type === 'end') {
      streamEnded = true;
      queue.end();
    } else if (msg.type === 'error') {
      deps.onError?.(msg.message);
    }
  };
  // Drain anything that arrived while the MediaSource was being attached, in order.
  for (const msg of early.splice(0)) channel.onmessage(msg);

  const stop = async (): Promise<void> => {
    if (stopped) return;
    stopped = true;
    channel.onmessage = () => {};
    await stopRust();
    audio.removeAttribute('src');
    audio.load();
    revokeObjectURL(objectUrl);
  };
  return { id, objectUrl, stop };
}
