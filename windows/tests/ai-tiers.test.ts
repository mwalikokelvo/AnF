import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_TIER_CONFIG, eligibleProviders, endpointAllowed, redactSecrets, routeTier,
  type TierConfig,
} from '../../shared/domain/ai-tiers.js';

const local = async () => 'local answer';
const cfg = (over: Partial<TierConfig> = {}): TierConfig => ({
  ...DEFAULT_TIER_CONFIG, cloudEnabled: true,
  providers: ['groq', 'cerebras', 'gemini'],
  acknowledged: { A: true, B: true }, ...over,
});
const deps = (cloud: (a: any) => Promise<string>) => ({
  local, cloud, getKey: async () => 'test-key-123',
});

test('local default: no cloud preference, no network', async () => {
  let called = false;
  const r = await routeTier({ prompt: 'hi', sensitivity: 'private' }, cfg(),
    deps(async () => { called = true; return 'cloud'; }));
  assert.equal(r.servedBy, 'local'); assert.equal(called, false);
});

test('private: Tier A only, failover A->A never A->B', async () => {
  const seen: string[] = [];
  const r = await routeTier({ prompt: 'secret', sensitivity: 'private', preferCloud: true }, cfg(),
    deps(async ({ provider }) => { seen.push(provider); throw new Error('down'); }));
  assert.deepEqual(seen, ['groq', 'cerebras']);
  assert.equal(r.servedBy, 'local');
  assert.deepEqual(eligibleProviders(cfg(), 'private').map((p) => p.id), ['groq', 'cerebras']);
});

test('public: Tier B eligible after A', async () => {
  const r = await routeTier({ prompt: 'news', sensitivity: 'public', preferCloud: true }, cfg(),
    deps(async ({ provider }) => { if (provider !== 'gemini') throw new Error('down'); return 'cloud answer'; }));
  assert.equal(r.servedBy, 'gemini'); assert.equal(r.tier, 'B');
});

test('privacy ack gate: unacknowledged tier excluded', async () => {
  const c = cfg({ acknowledged: { A: false, B: true } });
  assert.deepEqual(eligibleProviders(c, 'private'), []);
  const r = await routeTier({ prompt: 'x', sensitivity: 'private', preferCloud: true }, c,
    deps(async () => 'cloud'));
  assert.equal(r.servedBy, 'local'); assert.match(r.note!, /not acknowledged/);
});

test('offline / disabled / no key: local answers', async () => {
  for (const c of [cfg({ cloudEnabled: false }), cfg({ endpoint: 'https://evil.example' })]) {
    const r = await routeTier({ prompt: 'x', sensitivity: 'public', preferCloud: true }, c,
      deps(async () => 'cloud'));
    assert.equal(r.servedBy, 'local');
  }
  const r = await routeTier({ prompt: 'x', sensitivity: 'public', preferCloud: true }, cfg(),
    { local, cloud: async () => 'cloud', getKey: async () => null });
  assert.equal(r.servedBy, 'local'); assert.match(r.note!, /No cloud key/);
});

test('endpoint rules + key redaction in errors', async () => {
  assert.equal(endpointAllowed('http://127.0.0.1:3001'), true);
  assert.equal(endpointAllowed('https://example.com'), false);
  assert.equal(endpointAllowed('http://[::1]:3001'), true);
  assert.equal(endpointAllowed('http://user:pass@127.0.0.1:3001'), false);
  assert.equal(endpointAllowed('http://example.com'), false);
  assert.equal(redactSecrets('bad test-key-123 here', ['test-key-123']), 'bad [redacted] here');
  const r = await routeTier({ prompt: 'x', sensitivity: 'private', preferCloud: true },
    cfg({ providers: ['groq'] }),
    deps(async () => { throw new Error('auth test-key-123 rejected'); }));
  assert.ok(!r.note!.includes('test-key-123'));
});

test('getKey throw and empty cloud text fall back local', async () => {
  const r1 = await routeTier({ prompt: 'x', sensitivity: 'public', preferCloud: true }, cfg(),
    { local, cloud: async () => 'cloud', getKey: async () => { throw new Error('keyring'); } });
  assert.equal(r1.servedBy, 'local');
  const r2 = await routeTier({ prompt: 'x', sensitivity: 'private', preferCloud: true },
    cfg({ providers: ['groq'] }), deps(async () => '  '));
  assert.equal(r2.servedBy, 'local');
});
