import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LOCAL_API, PHONE_TIERS, PROOF_RECEIPT, defaultThreads, escalationAdvice,
  formatReceipt, localApiAuthorized, localApiBlockers, tierForRam, verdictFor, voiceAllocation,
} from '../../shared/domain/phone-brain.js';
import { renderPhoneBrainPanel } from '../src/workspace/phone-brain-panel.js';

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
