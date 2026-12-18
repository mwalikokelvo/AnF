import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  fetchSystemTelemetry, mainDisk, systemPressureVerdict, type NativeSystemStats,
} from '../src/workspace/jarvis/connectors/system-connector';
import { getSystemStatus } from '../src/workspace/jarvis/voice/kevo-battery';
import { JarvisExecutive } from '../src/workspace/jarvis/jarvis-executive';
import { guardKevoActionCall, isLoopDataTool } from '../src/workspace/jarvis/voice/kevo-action-guard';
import { getCryptoPrice } from '../src/workspace/jarvis/voice/kevo-crypto';
import { getStockQuote } from '../src/workspace/jarvis/voice/kevo-stocks';
import { FINANCIAL_PRICE_BOUNDARY, priceTimeLine } from '../src/workspace/jarvis/voice/kevo-online';
import { KEVO_ACTIONS } from '../src/workspace/jarvis/voice/kevo-actions';

const MiB = 1_048_576;
const GiB = 1024 ** 3;

/** A real-shaped native reading: a small laptop with 2 GiB free. */
function stats(over: Partial<NativeSystemStats> = {}): NativeSystemStats {
  return {
    hostName: 'laptop', os: 'Windows', osVersion: 'Windows 11', arch: 'x86_64',
    cpuCores: 8, cpuUsagePercent: 63,
    memoryTotalBytes: 8192 * MiB, memoryAvailableBytes: 2048 * MiB,
    memoryUsedBytes: 6144 * MiB, memoryUsagePercent: 75,
    processCount: 212,
    disks: [
      { name: 'Data', fileSystem: 'NTFS', mountPoint: 'D:\\', totalBytes: 500_000_000_000, availableBytes: 300_000_000_000, usagePercent: 40 },
      { name: 'Windows', fileSystem: 'NTFS', mountPoint: 'C:\\', totalBytes: 256_000_000_000, availableBytes: 41_000_000_000, usagePercent: 84 },
    ],
    ...over,
  };
}

describe('system status tells the truth', () => {
  it('the connector contains no invented measurement at all', () => {
    const src = readFileSync(new URL('../src/workspace/jarvis/connectors/system-connector.ts', import.meta.url), 'utf8');
    // The old fake, by name: random network, spin-loop processor, heap as
    // memory, core count as processes.
    assert.doesNotMatch(src, /Math\.random|usedJSHeapSize|jsHeapSizeLimit|hardwareConcurrency|performance\.now|heapUsed/);
    const rust = readFileSync(new URL('../src-tauri/src/kevo_system.rs', import.meta.url), 'utf8');
    assert.doesNotMatch(rust, /refresh_all\(\)/);
    assert.match(rust, /CPU_SAMPLE_INTERVAL/);
  });

  it('no native source means unavailable fields, not a filled-in shape', async () => {
    for (const provider of [async () => null, async () => { throw new Error('no bridge'); }]) {
      const t = await fetchSystemTelemetry(provider as any);
      assert.equal(t.cpuLoadPct, undefined);
      assert.equal(t.memoryUsedMb, undefined);
      assert.equal(t.memoryTotalMb, undefined);
      assert.equal(t.memoryAvailableMb, undefined);
      assert.equal(t.memoryUsedPct, undefined);
      assert.equal(t.activeProcesses, undefined);
      assert.equal(t.pressure, undefined);
      assert.deepEqual(t.disks, []);
      assert.equal('networkRxKbps' in t, false, 'unmeasured network throughput is gone, not zero');
      assert.equal('networkTxKbps' in t, false);
    }
    // Outside the desktop app the default provider measures nothing.
    assert.equal((await fetchSystemTelemetry()).cpuLoadPct, undefined);
  });

  it('a real reading passes through unchanged, system volume first', async () => {
    const t = await fetchSystemTelemetry(async () => stats());
    assert.equal(t.cpuLoadPct, 63);
    assert.equal(t.memoryUsedMb, 6144);
    assert.equal(t.memoryTotalMb, 8192);
    assert.equal(t.memoryAvailableMb, 2048);
    assert.equal(t.memoryUsedPct, 75);
    assert.equal(t.activeProcesses, 212);
    assert.equal(t.disks.length, 2);
    assert.equal(mainDisk(stats())?.mountPoint, 'C:\\');
    assert.equal(mainDisk(stats({ disks: stats().disks.slice(0, 1) }))?.mountPoint, 'D:\\');
    assert.equal(t.pressure, undefined, '2 GiB free and a 63% processor is not a warning');
  });

  it('impossible readings are unavailable, never clamped into plausibility', async () => {
    const t = await fetchSystemTelemetry(async () => stats({
      cpuUsagePercent: 140, memoryUsagePercent: Number.NaN,
      memoryAvailableBytes: 99 * GiB, processCount: 0,
      disks: [
        { name: '', fileSystem: '', mountPoint: 'C:\\', totalBytes: 0, availableBytes: 0, usagePercent: null },
        { name: '', fileSystem: '', mountPoint: 'E:\\', totalBytes: 100, availableBytes: 200, usagePercent: null },
      ],
    }));
    assert.equal(t.cpuLoadPct, undefined);
    assert.equal(t.memoryUsedPct, undefined);
    assert.equal(t.memoryAvailableMb, undefined, 'more free than exists is not a reading');
    assert.equal(t.activeProcesses, undefined);
    assert.deepEqual(t.disks, []);
    const none = await fetchSystemTelemetry(async () => stats({ memoryTotalBytes: 0, cpuUsagePercent: null }));
    assert.equal(none.memoryTotalMb, undefined);
    assert.equal(none.memoryUsedMb, undefined);
    assert.equal(none.cpuLoadPct, undefined);
  });

  it('zero free memory is the loudest reading, not a missing one', async () => {
    const t = await fetchSystemTelemetry(async () => stats({ memoryAvailableBytes: 0 }));
    assert.equal(t.memoryAvailableMb, 0);
    assert.match(t.pressure ?? '', /very tight/);
  });

  it('pressure proposes and never acts', () => {
    assert.match(systemPressureVerdict(stats({ memoryAvailableBytes: 0.5 * GiB })) ?? '', /very tight.*may page/);
    assert.match(systemPressureVerdict(stats({ memoryAvailableBytes: 1.5 * GiB })) ?? '', /Memory is tight/);
    assert.match(systemPressureVerdict(stats({ cpuUsagePercent: 95 })) ?? '', /nearly fully busy/);
    assert.equal(systemPressureVerdict(stats()), undefined);
    assert.equal(systemPressureVerdict(null), undefined);
    for (const s of [stats({ memoryAvailableBytes: 0.5 * GiB }), stats({ cpuUsagePercent: 100 })]) {
      const verdict = systemPressureVerdict(s) ?? '';
      assert.match(verdict, /I will not close anything myself/);
      assert.doesNotMatch(verdict, /I (?:closed|killed|stopped|freed)/);
    }
  });

  it('spoken status: measured memory, processor and disk, no temperature', async () => {
    const spoken = await getSystemStatus({
      getBattery: async () => ({ level: 0.8, charging: true }),
      systemStats: async () => stats({
        memoryTotalBytes: 8_000_000_000, memoryAvailableBytes: 1_200_000_000,
        memoryUsedBytes: 6_800_000_000,
      }),
      storageEstimate: async () => ({ quota: 10_000_000_000, usage: 1_000_000_000 }),
      deviceMemory: 8,
      sessionStartedAtMs: 0, nowMs: () => 60_000,
    });
    assert.match(spoken, /1\.2 gigabytes of memory free, out of 8\.0 gigabytes\./);
    assert.match(spoken, /Processor 63 percent busy\./);
    assert.match(spoken, /41\.0 gigabytes free on C:\./);
    assert.match(spoken, /Memory is tight/);
    assert.doesNotMatch(spoken, /storage free for AnF|About 8 gigabytes/, 'approximations never sit beside measurements');
    assert.doesNotMatch(spoken, /°|degrees|temperature|heat/i);
  });

  it('spoken status: a partial reading names what is missing', async () => {
    const spoken = await getSystemStatus({
      systemStats: async () => stats({ cpuUsagePercent: null, disks: [] }),
    });
    assert.match(spoken, /gigabytes of memory free/);
    assert.match(spoken, /Processor use is not available\./);
    assert.match(spoken, /Disk space is not available\./);
    const noMemory = await getSystemStatus({
      systemStats: async () => stats({ memoryTotalBytes: 0, memoryAvailableBytes: 0 }),
    });
    assert.match(noMemory, /Memory use is not available\./);
  });

  it('spoken status: no measurement says so before any approximation', async () => {
    const spoken = await getSystemStatus({
      systemStats: async () => null,
      storageEstimate: async () => ({ quota: 10_000_000_000, usage: 5_800_000_000 }),
      deviceMemory: 8,
    });
    assert.match(spoken, /Real memory, processor and disk use are not available here\./);
    assert.ok(spoken.indexOf('not available here') < spoken.indexOf('About 4.2 gigabytes'));
    const threw = await getSystemStatus({ systemStats: async () => { throw new Error('bridge down'); } });
    assert.match(threw, /not available here/);
    assert.doesNotMatch(threw, /\d+ percent busy|gigabytes/);
  });

  it('the real-data-only briefing says unavailable instead of operational', async () => {
    const exec = new JarvisExecutive();
    const only = { realDataOnly: true, includeVault: false, includeReading: false, includeSchedule: false };
    const missing = await exec.generateBriefing(only, { system: { audioEngineStatus: 'idle' } });
    assert.match(missing.fullText, /System memory: not available\./);
    assert.doesNotMatch(missing.fullText, /operational|MB|nominal/);
    const real = await exec.generateBriefing(only, { system: { audioEngineStatus: 'idle', memoryUsedMb: 6144 } });
    assert.match(real.fullText, /System memory used: 6144 MB\./);
    const empty = await exec.generateBriefing({ ...only, includeSystem: false }, {});
    assert.match(empty.fullText, /Nothing was measured for this briefing\./);
  });
});

describe('prices are read-only and never reach the model', () => {
  const now = Date.parse('2026-12-17T20:00:00Z');
  const asOf = Date.parse('2026-12-17T19:14:00Z') / 1000;

  it('crypto and stock are out of the tool loop; notes still loop', () => {
    assert.equal(isLoopDataTool('crypto_price'), false);
    assert.equal(isLoopDataTool('stock_quote'), false);
    assert.equal(isLoopDataTool('search_notes'), true);
    assert.equal(isLoopDataTool('system_status'), true);
  });

  it('no trading tool exists, and trading names are refused outright', () => {
    for (const action of KEVO_ACTIONS) {
      assert.doesNotMatch(action.name, /(?:^|_)(?:buy|sell|trade|place_order|execute_order)(?:_|$)/, action.name);
    }
    for (const name of ['sell_bitcoin', 'buy_stock', 'trade_crypto', 'place_order', 'execute_order_now', 'crypto_sell']) {
      const verdict = guardKevoActionCall(name, {});
      assert.equal(verdict.ok, false, name);
      assert.equal((verdict as any).reason, 'FINANCIAL_TRADE_REFUSED', name);
      assert.match((verdict as any).speechReply, /do not buy, sell or trade/);
    }
    // The read-only lookups themselves still run.
    assert.equal(guardKevoActionCall('crypto_price', { coin: 'bitcoin' }).ok, true);
    assert.equal(guardKevoActionCall('stock_quote', { symbol: 'AAPL' }).ok, true);
    assert.equal(guardKevoActionCall('add_to_shopping_list', { item: 'milk' }).ok, true);
  });

  it('a crypto price carries its source, its time and the boundary', async () => {
    const fetchFn = async () => ({
      ok: true, status: 200,
      json: async () => ({ bitcoin: { usd: 47424, usd_24h_change: 1.5, last_updated_at: asOf } }),
    });
    const r = await getCryptoPrice('bitcoin', fetchFn as any, 8000, now);
    assert.equal(r.ok, true);
    assert.match(r.speech, /Bitcoin is currently \$47,424/);
    assert.match(r.speech, /Source: CoinGecko, as of 2026-12-17 19:14 UTC\./);
    assert.ok(r.speech.endsWith(FINANCIAL_PRICE_BOUNDARY));
    assert.doesNotMatch(r.speech, /you should|I recommend|good time/i);
  });

  it('a stock quote carries its source, its time and the boundary', async () => {
    const fetchFn = async () => ({
      ok: true, status: 200,
      json: async () => ({ chart: { result: [{ meta: { symbol: 'AAPL', regularMarketPrice: 349.46, regularMarketTime: asOf, currency: 'USD' } }], error: null } }),
    });
    const r = await getStockQuote('AAPL', fetchFn as any, 8000, now);
    assert.equal(r.ok, true);
    assert.match(r.speech, /Source: Yahoo Finance, as of 2026-12-17 19:14 UTC\./);
    assert.ok(r.speech.endsWith(FINANCIAL_PRICE_BOUNDARY));
  });

  it('a missing or impossible source time becomes an honest checked time', () => {
    assert.equal(priceTimeLine('CoinGecko', undefined, now), 'Source: CoinGecko, checked 2026-12-17 20:00 UTC.');
    assert.equal(priceTimeLine('CoinGecko', asOf + 86_400, now), 'Source: CoinGecko, checked 2026-12-17 20:00 UTC.');
    assert.equal(priceTimeLine('CoinGecko', 0, now), 'Source: CoinGecko, checked 2026-12-17 20:00 UTC.');
    assert.match(FINANCIAL_PRICE_BOUNDARY, /do not buy, sell or trade.*do not recommend buying or selling/);
  });
});
