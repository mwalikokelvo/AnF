import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { describeSetupStep } from '../src/workspace/first-run-setup.js';
import { OFFICIAL_PROFILES, type DownloadEvent, type ModelStatus } from '../src/workspace/local-ai-manager.js';

const profile = OFFICIAL_PROFILES[0];
const status = (over: Partial<ModelStatus> = {}): ModelStatus => ({
  id: 'deepseek-v4-pro-qwen3.5-9b', file: 'DeepSeek-V4-Pro-Qwen3.5-9B-UNCENSORED-heretic.Q4_K_M.gguf', size: 5_780_092_768, sha256: 'b4363b5710a29a03cab49bc10df92ca688f891eba1a63cae912e4d96f3fd7a65', slot: 'default' as any, state: 'absent', partial_bytes: 0, downloading: false, ...over,
});
const live = (over: Partial<DownloadEvent> = {}): DownloadEvent => ({ id: profile.id, phase: 'downloading', done: 0, total: 5_780_092_768, ...over });

describe('first-run setup card', () => {
  it('hides itself once the model is installed', () => {
    assert.equal(describeSetupStep(profile, status({ state: 'installed' }), undefined, false).visible, false);
    assert.equal(describeSetupStep(profile, status({ state: 'installed' }), live({ phase: 'ready', done: 5_780_092_768 }), false).visible, false);
  });

  it('offers the one-time download while the model is absent', () => {
    const step = describeSetupStep(profile, status(), undefined, false);
    assert.equal(step.visible, true);
    assert.equal(step.heading, 'Set up offline AI');
    assert.equal(step.buttonLabel, 'Download the model (5.78 GB)');
    assert.equal(step.buttonDisabled, false);
    assert.equal(step.showCancel, false);
    assert.match(step.note, /one-time 5\.78 GB model download from huggingface\.co/);
    assert.match(step.note, /pinned SHA-256/);
    assert.doesNotMatch(step.note, /runtime/);
  });

  it('names the missing runtime instead of pretending the model alone fixes it', () => {
    const step = describeSetupStep(profile, status(), undefined, true);
    assert.match(step.note, /offline runtime is missing too/);
    assert.match(step.note, /Settings → Check installation/);
    assert.equal(step.buttonLabel, 'Download the model (5.78 GB)', 'the model is still needed either way');
  });

  it('a partial download resumes, a failed one retries, a cancelled one resumes', () => {
    assert.equal(describeSetupStep(profile, status({ state: 'partial', partial_bytes: 1e8 }), undefined, false).buttonLabel, 'Resume download');
    assert.equal(describeSetupStep(profile, status(), live({ phase: 'failed', error: 'Checksum mismatch' }), false).buttonLabel, 'Try again');
    assert.equal(describeSetupStep(profile, status(), live({ phase: 'cancelled' }), false).buttonLabel, 'Resume download');
  });

  it('disables the button and shows Cancel only while a download is in flight', () => {
    for (const phase of ['downloading', 'verifying'] as const) {
      const step = describeSetupStep(profile, status(), live({ phase, done: 1e9 }), false);
      assert.equal(step.buttonLabel, 'Downloading…');
      assert.equal(step.buttonDisabled, true);
      assert.equal(step.showCancel, true);
    }
    const fromStatus = describeSetupStep(profile, status({ downloading: true }), undefined, false);
    assert.equal(fromStatus.buttonDisabled, true);
    assert.equal(fromStatus.showCancel, true);
    const failed = describeSetupStep(profile, status(), live({ phase: 'failed', error: 'x' }), false);
    assert.equal(failed.buttonDisabled, false);
    assert.equal(failed.showCancel, false);
  });
});
