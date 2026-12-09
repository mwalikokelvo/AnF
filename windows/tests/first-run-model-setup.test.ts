import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MODEL_SETUP_DISMISSED_KEY,
  dismissModelSetup,
  setupPrimaryLabel,
  shouldOfferModelSetup,
} from '../src/workspace/first-run-model-setup.js';
import type { DownloadEvent, ModelStatus } from '../src/workspace/local-ai-manager.js';

const status = (over: Partial<ModelStatus> = {}): ModelStatus => ({
  id: 'deepseek-v4-pro-qwen3.5-9b', file: 'DeepSeek-V4-Pro-Qwen3.5-9B-UNCENSORED-heretic.Q4_K_M.gguf', size: 5_780_092_768, sha256: 'b4363b5710a29a03cab49bc10df92ca688f891eba1a63cae912e4d96f3fd7a65', slot: 'default' as any, state: 'absent', partial_bytes: 0, downloading: false, ...over,
});
const ev = (over: Partial<DownloadEvent> = {}): DownloadEvent => ({
  id: 'deepseek-v4-pro-qwen3.5-9b', phase: 'downloading', done: 0, total: 1000, ...over,
});

/** Stand-in for the browser's localStorage; the module must survive its absence too. */
function stubStorage(impl?: Partial<Storage>) {
  const store = new Map<string, string>();
  const storage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
    ...impl,
  };
  const prev = (globalThis as unknown as { localStorage?: unknown }).localStorage;
  (globalThis as unknown as { localStorage: unknown }).localStorage = storage;
  return {
    store,
    restore: () => {
      if (prev === undefined) delete (globalThis as unknown as { localStorage?: unknown }).localStorage;
      else (globalThis as unknown as { localStorage: unknown }).localStorage = prev;
    },
  };
}

describe('first-run model setup: offered once, never while installed', () => {
  it('is never offered when the model is already there', () => {
    assert.equal(shouldOfferModelSetup(false), false);
  });

  it('is offered while missing, and never again after "Not now"', () => {
    const s = stubStorage();
    try {
      assert.equal(shouldOfferModelSetup(true), true);
      dismissModelSetup();
      assert.equal(s.store.get(MODEL_SETUP_DISMISSED_KEY), '1');
      assert.equal(shouldOfferModelSetup(true), false);
    } finally {
      s.restore();
    }
  });

  it('still offers the step when storage is unavailable instead of crashing', () => {
    const s = stubStorage({
      getItem: () => { throw new Error('denied'); },
      setItem: () => { throw new Error('denied'); },
    });
    try {
      assert.equal(shouldOfferModelSetup(true), true);
      assert.doesNotThrow(() => dismissModelSetup());
    } finally {
      s.restore();
    }
  });
});

describe('first-run model setup: primary button says what will happen', () => {
  it('download, resume, verify, retry and busy labels', () => {
    assert.equal(setupPrimaryLabel(status(), undefined), 'Download model');
    assert.equal(setupPrimaryLabel(status({ state: 'partial', partial_bytes: 1e8 }), undefined), 'Resume download');
    assert.equal(setupPrimaryLabel(status({ state: 'unverified' }), undefined), 'Verify and install');
    assert.equal(setupPrimaryLabel(status({ downloading: true }), undefined), 'Downloading…');
    assert.equal(setupPrimaryLabel(status(), ev({ phase: 'downloading' })), 'Downloading…');
    assert.equal(setupPrimaryLabel(status(), ev({ phase: 'verifying' })), 'Downloading…');
    assert.equal(setupPrimaryLabel(status(), ev({ phase: 'retrying' })), 'Downloading…');
    assert.equal(setupPrimaryLabel(status(), ev({ phase: 'failed', error: 'x' })), 'Retry download');
    assert.equal(setupPrimaryLabel(status(), ev({ phase: 'cancelled' })), 'Resume download');
    assert.equal(setupPrimaryLabel(status({ state: 'installed' }), ev({ phase: 'ready' })), 'Downloaded');
  });
});
