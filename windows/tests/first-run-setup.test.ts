import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { brainChoiceNote, describeReadiness, describeSetupStep, engineResidencyNote, type SelfTestCheck } from '../src/workspace/first-run-setup.js';
import { chooseBrainProfileId } from '../src/workspace/local-ai-manager.js';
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
    assert.match(step.note, /one-time 5\.78 GB download of DeepSeek V4 Pro \(Qwen3\.5 9B Uncensored\) from huggingface\.co/);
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

describe('first-run readiness gate: fresh profile to Ready', () => {
  const check = (over: Partial<SelfTestCheck> = {}): SelfTestCheck => ({
    id: 'reply', label: 'Model starts and answers', required: true, pass: true, detail: 'ok', ...over,
  });

  it('chooses the 4B on an 8.3 GB machine and the 9B above 12 GB, and says why', () => {
    assert.equal(chooseBrainProfileId(8.3), 'qwen3.5-4b');
    assert.equal(chooseBrainProfileId(16), 'deepseek-v4-pro-qwen3.5-9b');
    assert.match(brainChoiceNote(8_325_648_384, 'qwen3.5-4b'), /7\.8 GB RAM/);
    assert.match(brainChoiceNote(8_325_648_384, 'qwen3.5-4b'), /escalate to the 9B/);
    assert.match(brainChoiceNote(8_325_648_384, 'qwen3.5-4b'), /under 16 GB/);
    assert.match(brainChoiceNote(8_325_648_384, 'qwen3.5-4b'), /cost no tokens, but they use this machine's RAM, battery and heat/);
  });

  it('clean profile walks setup -> partial -> installed, never Ready early', () => {
    const fourB = OFFICIAL_PROFILES.find(p => p.id === 'qwen3.5-4b')!;
    const st = (state: ModelStatus['state']) => status({ id: fourB.id, file: 'Qwen3.5-4B-UD-Q4_K_XL.gguf', size: fourB.sizeBytes, state });
    const hw = { totalRam: 8_325_648_384, diskFree: 160e9, vulkan: true, ocr: true };
    const absent = describeSetupStep(fourB, st('absent'), undefined, false, hw);
    assert.equal(absent.visible, true);
    assert.equal(absent.buttonLabel, 'Download the model (2.91 GB)');
    assert.match(absent.note, /always-on 4B brain/);
    assert.match(absent.note, /falls back to CPU/);
    assert.equal(describeSetupStep(fourB, st('partial'), undefined, false, hw).buttonLabel, 'Resume download');
    assert.equal(describeSetupStep(fourB, st('unverified'), undefined, false, hw).buttonLabel, 'Verify / repair model');
    assert.equal(describeSetupStep(fourB, st('installed'), undefined, false, hw).visible, false, 'card hands over to the self-test');
  });

  it('blocks the download honestly when the disk cannot hold the model', () => {
    const fourB = OFFICIAL_PROFILES.find(p => p.id === 'qwen3.5-4b')!;
    const step = describeSetupStep(fourB, status({ id: fourB.id }), undefined, false, { totalRam: 8e9, diskFree: 1e9 });
    assert.equal(step.buttonDisabled, true);
    assert.equal(step.buttonLabel, 'Not enough disk space');
    assert.match(step.note, /free some space/);
  });

  it('Ready only when every required self-test check passes; voice is honest, not required', () => {
    const voice = check({ id: 'voice', label: 'Offline neural voice (Piper/Kokoro)', required: false, pass: false, detail: 'Not bundled yet' });
    assert.equal(describeReadiness([check(), voice]).ready, true);
    const failed = describeReadiness([check({ pass: false, detail: 'Vulkan out of memory' }), voice]);
    assert.equal(failed.ready, false);
    assert.match(failed.lines[0], /^✗ Model starts and answers — Vulkan/);
    assert.match(failed.lines[1], /not required/);
    assert.equal(describeReadiness([]).ready, false, 'no checks is never Ready');
  });
  it('engine residency note is plain about CPU, tier, resident RAM and low memory', () => {
    const note = engineResidencyNote(
      { running: true, device: 'CPU', tier: '4B routine', context: 4096, loadMode: 'mmap+mlock', residentBytes: 2.9 * 1073741824 },
      0.3 * 1073741824,
    );
    assert.match(note, /Engine CPU · 4B routine · resident 2\.9 GB · ctx 4096 · load mmap\+mlock/);
    assert.match(note, /Low free RAM/);
    assert.equal(engineResidencyNote({ running: false, device: 'GPU (Vulkan)' }, 4 * 1073741824), 'Engine not running yet');
    assert.match(engineResidencyNote({ running: true, device: 'CPU', tier: '9B escalation' }, 4 * 1073741824), /resident not measured/);
    assert.doesNotMatch(engineResidencyNote({ running: true, device: 'CPU' }, 0), /Low free RAM/, 'unmeasured free RAM is not a warning');
  });
});
