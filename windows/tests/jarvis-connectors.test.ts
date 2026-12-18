import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fetchSystemTelemetry, setAudioEngineStatus, startTelemetryPolling } from '../src/workspace/jarvis/connectors/system-connector';
import { RevenueConnector, formatUsdCents } from '../src/workspace/jarvis/connectors/revenue-connector';
import { AdsConnector, formatAdSpend } from '../src/workspace/jarvis/connectors/ads-connector';

describe('SystemTelemetry Connector', () => {
  it('in Node there is no native measurement, so nothing is invented', async () => {
    // This test used to assert ranges, which the random network, spin-loop
    // processor and heap-as-memory all passed. Real readings are covered in
    // kevo-truth-status.test.ts with an injected native source.
    const t = await fetchSystemTelemetry();
    assert.equal(t.cpuLoadPct, undefined);
    assert.equal(t.memoryUsedMb, undefined);
    assert.equal(t.memoryTotalMb, undefined);
    assert.equal(t.activeProcesses, undefined);
    assert.deepEqual(t.disks, []);
    assert.equal(t.audioEngineStatus, undefined, 'no player reported audio, so no idle is invented');
    assert.ok(t.timestamp > 0, 'timestamp > 0');
  });

  it('setAudioEngineStatus changes detected status', async () => {
    setAudioEngineStatus('playing');
    const t = await fetchSystemTelemetry();
    assert.strictEqual(t.audioEngineStatus, 'playing');
    setAudioEngineStatus('idle');
  });

  it('startTelemetryPolling calls back and can be stopped', async () => {
    const calls: number[] = [];
    const stop = startTelemetryPolling(t => calls.push(t.timestamp), 50);
    await new Promise(r => setTimeout(r, 180));
    stop();
    assert.ok(calls.length >= 2, `expected >=2 polls, got ${calls.length}`);
  });
});

describe('RevenueConnector', () => {
  it('demo mode returns expected MRR', async () => {
    const c = new RevenueConnector();
    const s = await c.getStats();
    assert.ok(s.isDemo, 'isDemo=true');
    assert.strictEqual(s.mrr, 3_000_000, 'MRR = $30,000');
    assert.strictEqual(s.newCustomers7d, 2_459, 'new customers matches video');
  });

  it('setDemoMode toggle works', async () => {
    const c = new RevenueConnector('fake-key-1234567890');
    c.setDemoMode(true);
    const s = await c.getStats();
    assert.ok(s.isDemo, 'still demo after toggle');
  });

  it('formatUsdCents formats correctly', () => {
    assert.ok(formatUsdCents(3_000_000).includes('30,000'), 'formats $30,000');
    assert.ok(formatUsdCents(47_500).includes('475'), 'formats $475');
  });
});

describe('AdsConnector', () => {
  it('demo mode returns video values', async () => {
    const c = new AdsConnector();
    const s = await c.getStats();
    assert.ok(s.isDemo, 'isDemo=true');
    assert.strictEqual(s.totalSpend, 47_500, '$475 spend');
    assert.strictEqual(s.roas, 1.5, '1.5x ROAS');
  });

  it('period param changes returned period', async () => {
    const c = new AdsConnector();
    const s = await c.getStats('30d');
    assert.strictEqual(s.period, '30d');
  });

  it('formatAdSpend works', () => {
    assert.ok(formatAdSpend(47_500).includes('475'), 'formats spend');
  });
});
