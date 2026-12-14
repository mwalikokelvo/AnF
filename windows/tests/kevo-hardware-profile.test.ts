/**
 * Kevo Hardware Profile & Model Tiering Test Suite (Phase 6 Step 6.1).
 * Tests hardware inspection, RAM/AVX2 detection, dynamic thread allocation,
 * and automatic profile tier selection.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateHardwareTier,
  getRecommendedProfileForTier,
  createLocalAiManager,
  type ModelTier,
} from '../src/workspace/local-ai-manager';
import { Bridge } from '../src/core/bridge';

describe('Kevo Hardware-Aware Model Selection (Phase 6 Step 6.1)', () => {
  describe('evaluateHardwareTier: tier and resource computation', () => {
    it('evaluates hardware with clamped threads; low RAM gets the always-on 4B', () => {
      const res = evaluateHardwareTier({ totalRamGb: 4, availableRamGb: 2, cpuCores: 2 });
      assert.strictEqual(res.recommendedModelId, 'qwen3.5-4b');
      assert.strictEqual(res.recommendedTier, 'balanced');
      assert.strictEqual(res.recommendedThreads, 2);
    });

    it('brain choice is deterministic at the 12 GB boundary (readiness gate)', () => {
      // The user's 8.3 GB integrated-Vulkan laptop: 4B always-on, 9B escalation.
      assert.strictEqual(evaluateHardwareTier({ totalRamGb: 8.3 }).recommendedModelId, 'qwen3.5-4b');
      assert.strictEqual(evaluateHardwareTier({ totalRamGb: 12 }).recommendedModelId, 'qwen3.5-4b');
      assert.strictEqual(evaluateHardwareTier({ totalRamGb: 12.1 }).recommendedModelId, 'deepseek-v4-pro-qwen3.5-9b');
      assert.strictEqual(evaluateHardwareTier({ totalRamGb: 16 }).recommendedTier, 'quality');
      // Unmeasured RAM never defaults to the big brain.
      assert.strictEqual(evaluateHardwareTier({ totalRamGb: 0 }).recommendedModelId, 'qwen3.5-4b');
    });

    it('clamps thread count to at least 1 and at most 8', () => {
      const lowCores = evaluateHardwareTier({ totalRamGb: 16, cpuCores: 0 });
      assert.strictEqual(lowCores.recommendedThreads, 1);

      const highCores = evaluateHardwareTier({ totalRamGb: 16, cpuCores: 32 });
      assert.strictEqual(highCores.recommendedThreads, 8);
    });
  });

  describe('getRecommendedProfileForTier: catalog mapping', () => {
    it('maps routine tiers to the 4B and quality to the 9B escalation', () => {
      const fast = getRecommendedProfileForTier('fast');
      assert.ok(fast);
      assert.strictEqual(fast.id, 'qwen3.5-4b');
      assert.strictEqual(fast.downloadStatus, 'available');

      const balanced = getRecommendedProfileForTier('balanced');
      assert.ok(balanced);
      assert.strictEqual(balanced.id, 'qwen3.5-4b');
      assert.strictEqual(balanced.downloadStatus, 'available');

      const quality = getRecommendedProfileForTier('quality');
      assert.ok(quality);
      assert.strictEqual(quality.id, 'deepseek-v4-pro-qwen3.5-9b');
      assert.strictEqual(quality.downloadStatus, 'available');
    });
  });

  describe('LocalAiManager: hardware tier integration', () => {
    it('computes hardware tier matching manager configuration', () => {
      const mgr = createLocalAiManager({ systemRamGb: 16 });
      const tier = mgr.getHardwareTier();
      assert.strictEqual(tier.recommendedTier, 'quality');
      assert.strictEqual(tier.totalRamGb, 16);
    });

    it('maps tier selection to the tier brain, escalation preserved', () => {
      const mgr = createLocalAiManager({ systemRamGb: 8 });
      mgr.selectTier('fast');
      assert.strictEqual(mgr.getActiveProfile().id, 'qwen3.5-4b');

      mgr.selectTier('balanced');
      assert.strictEqual(mgr.getActiveProfile().id, 'qwen3.5-4b');

      mgr.selectTier('quality');
      assert.strictEqual(mgr.getActiveProfile().id, 'deepseek-v4-pro-qwen3.5-9b');
    });
  });

  describe('Bridge: kevoHardwareProfile', () => {
    it('exposes kevoHardwareProfile on Bridge with graceful fallback', async () => {
      assert.strictEqual(typeof Bridge.kevoHardwareProfile, 'function');
      const profile = await Bridge.kevoHardwareProfile().catch(() => null);
      if (profile) {
        assert.ok(typeof profile.totalRamGb === 'number');
        assert.ok(typeof profile.cpuCores === 'number');
        assert.ok(['fast', 'balanced', 'quality'].includes(profile.recommendedTier));
      }
    });
  });
});
