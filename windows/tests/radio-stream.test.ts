import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  radioMimeCandidates,
  RadioChunkQueue,
  startRadioStream,
  type AppendTarget,
  type RadioChannel,
} from '../src/workspace/radio-stream.js';

test('radioMimeCandidates puts the station content type first, then the usual live formats', () => {
  assert.deepEqual(radioMimeCandidates('audio/mpeg'), [
    'audio/mpeg',
    'audio/aac',
    'audio/mp4; codecs="mp4a.40.2"',
    'audio/ogg; codecs="vorbis"',
    'audio/ogg; codecs="opus"',
  ]);
  assert.equal(radioMimeCandidates('audio/aac; charset=binary')[0], 'audio/aac');
  assert.equal(radioMimeCandidates('audio/ogg')[0], 'audio/ogg; codecs="vorbis"');
  assert.equal(radioMimeCandidates('application/octet-stream')[0], 'audio/mpeg');
  assert.equal(radioMimeCandidates('')[0], 'audio/mpeg');
  assert.equal(radioMimeCandidates(undefined)[0], 'audio/mpeg');
});

class FakeTarget implements AppendTarget {
  appended: Uint8Array[] = [];
  removed: [number, number][] = [];
  updating = false;
  range: [number, number] | undefined;
  listeners: Record<string, (() => void)[]> = {};
  bufferedRange(): [number, number] | undefined {
    return this.range;
  }
  appendBuffer(data: Uint8Array): void {
    this.appended.push(data);
    this.updating = true;
    this.updating = false;
    for (const fn of this.listeners['updateend'] ?? []) fn();
  }
  remove(start: number, end: number): void {
    this.removed.push([start, end]);
  }
}

test('RadioChunkQueue appends chunks in order, one at a time', () => {
  const target = new FakeTarget();
  const queue = new RadioChunkQueue(target, () => 0);
  queue.push(new Uint8Array([1]));
  queue.push(new Uint8Array([2, 3]));
  assert.equal(target.appended.length, 2);
  assert.deepEqual([...target.appended[0]], [1]);
  assert.deepEqual([...target.appended[1]], [2, 3]);
  assert.equal(queue.pendingCount, 0);
});

test('RadioChunkQueue waits while an append is in flight, then drains', () => {
  const target = new FakeTarget();
  target.updating = true;
  const queue = new RadioChunkQueue(target, () => 0);
  // Mirror the real wiring: the SourceBuffer's updateend drives the queue.
  target.listeners['updateend'] = [() => queue.onUpdateEnd()];
  queue.push(new Uint8Array([1]));
  queue.push(new Uint8Array([2]));
  assert.equal(target.appended.length, 0);
  assert.equal(queue.pendingCount, 2);
  target.updating = false;
  queue.onUpdateEnd();
  assert.equal(target.appended.length, 2);
  assert.equal(queue.pendingCount, 0);
});

test('RadioChunkQueue evicts played audio once the buffer grows past two minutes', () => {
  const target = new FakeTarget();
  target.range = [0, 200];
  const queue = new RadioChunkQueue(target, () => 150);
  queue.push(new Uint8Array([1]));
  assert.deepEqual(target.removed, [[0, 120]]);
});

test('RadioChunkQueue does not evict a short buffer', () => {
  const target = new FakeTarget();
  target.range = [0, 30];
  const queue = new RadioChunkQueue(target, () => 25);
  queue.push(new Uint8Array([1]));
  assert.deepEqual(target.removed, []);
});

test('RadioChunkQueue calls onDrained once the ended queue is empty', () => {
  const target = new FakeTarget();
  const queue = new RadioChunkQueue(target, () => 0);
  let drained = 0;
  queue.onDrained = () => {
    drained++;
  };
  queue.push(new Uint8Array([1]));
  queue.end();
  assert.equal(drained, 1);
});

class FakeSourceBuffer {
  updating = false;
  appended: Uint8Array[] = [];
  removed: [number, number][] = [];
  buffered = { length: 0, start: (_i: number) => 0, end: (_i: number) => 0 };
  listeners: Record<string, (() => void)[]> = {};
  addEventListener(type: string, fn: () => void): void {
    (this.listeners[type] ??= []).push(fn);
  }
  appendBuffer(data: Uint8Array): void {
    this.appended.push(data);
    this.updating = true;
    this.updating = false;
    for (const fn of this.listeners['updateend'] ?? []) fn();
  }
  remove(start: number, end: number): void {
    this.removed.push([start, end]);
  }
}

class FakeMediaSource {
  static supported = new Set<string>();
  static isTypeSupported(mime: string): boolean {
    return FakeMediaSource.supported.has(mime);
  }
  readyState = 'open';
  sourceBuffers: FakeSourceBuffer[] = [];
  endOfStreamCalled = false;
  listeners: Record<string, (() => void)[]> = {};
  constructor() {
    queueMicrotask(() => {
      for (const fn of this.listeners['sourceopen'] ?? []) fn();
    });
  }
  addEventListener(type: string, fn: () => void): void {
    (this.listeners[type] ??= []).push(fn);
  }
  addSourceBuffer(_mime: string): FakeSourceBuffer {
    const sb = new FakeSourceBuffer();
    this.sourceBuffers.push(sb);
    return sb;
  }
  endOfStream(): void {
    this.endOfStreamCalled = true;
  }
}

function fakeAudio() {
  return {
    src: '',
    currentTime: 0,
    srcRemoved: false,
    loadCalled: 0,
    removeAttribute(name: string) {
      if (name === 'src') this.srcRemoved = true;
    },
    load() {
      this.loadCalled++;
    },
  };
}

test('startRadioStream attaches the station, feeds chunks, ends on stream end, and stops cleanly', async () => {
  FakeMediaSource.supported = new Set(['audio/mpeg']);
  const calls: [string, Record<string, unknown>][] = [];
  let channel: RadioChannel | undefined;
  let mediaSource: FakeMediaSource | undefined;
  const audio = fakeAudio();
  const revoked: string[] = [];
  const errors: string[] = [];
  const invoke = async (cmd: string, args: Record<string, unknown>): Promise<unknown> => {
    calls.push([cmd, args]);
    if (cmd === 'radio_stream') {
      channel = args['channel'] as RadioChannel;
      return { id: 7, contentType: 'audio/mpeg', finalUrl: 'https://ice1.somafm.com/groovesalad-128-mp3' };
    }
    return true;
  };
  const handle = await startRadioStream('https://ice1.somafm.com/groovesalad-128-mp3', audio as unknown as HTMLAudioElement, {
    invoke,
    createChannel: (onMessage) => {
      const c: RadioChannel = { onmessage: onMessage };
      return c;
    },
    mediaSourceCtor: function (this: unknown) {
      mediaSource = new FakeMediaSource();
      return mediaSource as unknown as MediaSource;
    } as unknown as new () => MediaSource,
    isTypeSupported: (mime: string) => FakeMediaSource.isTypeSupported(mime),
    createObjectURL: () => 'blob:fake-radio',
    revokeObjectURL: (u: string) => {
      revoked.push(u);
    },
    onError: (m: string) => {
      errors.push(m);
    },
  });
  assert.equal(handle.id, 7);
  assert.equal(handle.objectUrl, 'blob:fake-radio');
  assert.equal(audio.src, 'blob:fake-radio');
  assert.equal(calls[0][0], 'radio_stream');
  assert.ok(mediaSource);
  assert.equal(mediaSource!.sourceBuffers.length, 1);

  channel!.onmessage!({ type: 'data', bytes: [1, 2] });
  channel!.onmessage!({ type: 'data', bytes: [3] });
  assert.equal(mediaSource!.sourceBuffers[0].appended.length, 2);
  assert.deepEqual([...mediaSource!.sourceBuffers[0].appended[0]], [1, 2]);

  channel!.onmessage!({ type: 'end' });
  assert.equal(mediaSource!.endOfStreamCalled, true);

  channel!.onmessage!({ type: 'error', message: 'station died' });
  assert.deepEqual(errors, ['station died']);

  await handle.stop();
  assert.equal(audio.srcRemoved, true);
  assert.ok(audio.loadCalled >= 1);
  assert.deepEqual(revoked, ['blob:fake-radio']);
  assert.deepEqual(calls.filter((c) => c[0] === 'radio_stream_stop'), [['radio_stream_stop', { id: 7 }]]);
  await handle.stop();
  assert.equal(calls.filter((c) => c[0] === 'radio_stream_stop').length, 1);
});

test('startRadioStream keeps chunks that arrive before the MediaSource is ready', async () => {
  FakeMediaSource.supported = new Set(['audio/mpeg']);
  let channel: RadioChannel | undefined;
  let mediaSource: FakeMediaSource | undefined;
  const audio = fakeAudio();
  const invoke = async (cmd: string, args: Record<string, unknown>): Promise<unknown> => {
    if (cmd === 'radio_stream') {
      channel = args['channel'] as RadioChannel;
      // The pump starts the moment the station answers, before the invoke reply lands.
      channel.onmessage!({ type: 'data', bytes: [9, 9] });
      return { id: 11, contentType: 'audio/mpeg', finalUrl: 'https://ice1.somafm.com/x' };
    }
    return true;
  };
  const handle = await startRadioStream('https://ice1.somafm.com/x', audio as unknown as HTMLAudioElement, {
    invoke,
    createChannel: (onMessage) => ({ onmessage: onMessage }),
    mediaSourceCtor: function (this: unknown) {
      mediaSource = new FakeMediaSource();
      return mediaSource as unknown as MediaSource;
    } as unknown as new () => MediaSource,
    isTypeSupported: (mime: string) => FakeMediaSource.isTypeSupported(mime),
    createObjectURL: () => 'blob:fake-radio',
    revokeObjectURL: () => {},
  });
  assert.equal(mediaSource!.sourceBuffers[0].appended.length, 1);
  assert.deepEqual([...mediaSource!.sourceBuffers[0].appended[0]], [9, 9]);
  await handle.stop();
});

test('startRadioStream refuses a non-https station URL', async () => {
  const audio = fakeAudio();
  await assert.rejects(
    startRadioStream('http://ice1.somafm.com/groovesalad-128-mp3', audio as unknown as HTMLAudioElement, {
      invoke: async () => {
        throw new Error('must not be called');
      },
    }),
    /Only secure \(https\)/,
  );
});

test('startRadioStream refuses when there is no Media Source Extensions', async () => {
  const audio = fakeAudio();
  await assert.rejects(
    startRadioStream('https://ice1.somafm.com/x', audio as unknown as HTMLAudioElement, {
      invoke: async () => {
        throw new Error('must not be called');
      },
      mediaSourceCtor: undefined,
    }),
    /Media Source Extensions/,
  );
});

test('startRadioStream passes the Rust refusal through', async () => {
  const audio = fakeAudio();
  await assert.rejects(
    startRadioStream('https://ice1.somafm.com/x', audio as unknown as HTMLAudioElement, {
      invoke: async () => {
        throw 'That address did not return audio.';
      },
      createChannel: (onMessage) => ({ onmessage: onMessage }),
      mediaSourceCtor: FakeMediaSource as unknown as new () => MediaSource,
    }),
    /did not return audio/,
  );
});

test('startRadioStream stops the Rust stream when no format can be played', async () => {
  FakeMediaSource.supported = new Set<string>();
  const calls: [string, Record<string, unknown>][] = [];
  const audio = fakeAudio();
  await assert.rejects(
    startRadioStream('https://ice1.somafm.com/x', audio as unknown as HTMLAudioElement, {
      invoke: async (cmd: string, args: Record<string, unknown>) => {
        calls.push([cmd, args]);
        if (cmd === 'radio_stream') return { id: 9, contentType: 'audio/mpeg', finalUrl: 'https://ice1.somafm.com/x' };
        return true;
      },
      createChannel: (onMessage) => ({ onmessage: onMessage }),
      mediaSourceCtor: FakeMediaSource as unknown as new () => MediaSource,
      isTypeSupported: () => false,
      createObjectURL: () => 'blob:fake-radio',
      revokeObjectURL: () => {},
    }),
    /cannot play live/,
  );
  assert.deepEqual(calls.filter((c) => c[0] === 'radio_stream_stop'), [['radio_stream_stop', { id: 9 }]]);
});
