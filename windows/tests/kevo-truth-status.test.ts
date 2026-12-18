import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  fetchSystemTelemetry, mainDisk, setAudioEngineStatus, systemPressureVerdict, type NativeSystemStats,
} from '../src/workspace/jarvis/connectors/system-connector';
import { getSystemStatus } from '../src/workspace/jarvis/voice/kevo-battery';
import { JarvisExecutive, scheduleBriefingData } from '../src/workspace/jarvis/jarvis-executive';
import { workspaceTeamCards } from '../src/workspace/jarvis/jarvis-command-desk';
import { createKevoLog } from '../src/workspace/jarvis/kevo-log';
import {
  guardKevoActionCall, isKevoPriceAction, isLoopDataTool, kevoActionIncludesPrice,
  kevoTurnForHistory, KEVO_PRICE_HISTORY_ASSISTANT, KEVO_PRICE_HISTORY_USER,
} from '../src/workspace/jarvis/voice/kevo-action-guard';
import { clearJarvisHistory, getJarvisHistory, healHistory } from '../src/workspace/jarvis/voice/jarvis-memory';
import { formatRecap } from '../src/workspace/jarvis/voice/kevo-recap';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import { statusReply } from '../src/workspace/jarvis/voice/kevo-status';
import { getCryptoPrice } from '../src/workspace/jarvis/voice/kevo-crypto';
import { getStockQuote } from '../src/workspace/jarvis/voice/kevo-stocks';
import { FINANCIAL_PRICE_BOUNDARY, priceTimeLine } from '../src/workspace/jarvis/voice/kevo-online';
import { executeKevoAction, KEVO_ACTIONS } from '../src/workspace/jarvis/voice/kevo-actions';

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

describe('review blockers: history, nominal claims, impossible prices', () => {
  const priceSpeech = `Bitcoin is currently $47,424 (+1.5% in 24h), sir. Source: CoinGecko, as of 2026-12-17 19:14 UTC. ${FINANCIAL_PRICE_BOUNDARY}`;
  const agent = (extra: object = {}) => new JarvisVoiceAgent({
    switchView: () => {}, openApp: async (n: string) => n, openUrl: async () => {},
    searchMusic: async () => true, ...extra,
  } as any);

  it('a price turn is placeholders in history, the next prompt and the recap', async () => {
    clearJarvisHistory();
    const histories: string[] = [];
    let turn = 0;
    const a = agent({
      askAI: async (_q: string, o: any) => {
        histories.push(JSON.stringify(o.history));
        turn += 1;
        return turn === 1
          ? { text: priceSpeech, actionName: 'crypto_price+tell_time', status: 'success', verified: true }
          : 'Black holes are very dense.';
      },
    });
    const spoken = await a.processVoiceInput('Tell me about black holes.');
    assert.equal(spoken.speechReply, priceSpeech, 'the user still hears the price');
    assert.deepEqual(getJarvisHistory().map((t) => t.text), [KEVO_PRICE_HISTORY_USER, KEVO_PRICE_HISTORY_ASSISTANT]);
    await a.processVoiceInput('Tell me about black holes please.');
    assert.doesNotMatch(histories[1], /47,424|CoinGecko|\$/, 'next model prompt carries no price');
    assert.doesNotMatch(formatRecap(), /47,424|CoinGecko/, 'recap loop tool carries no price');
    clearJarvisHistory();
  });

  it('old stored price turns are redacted on heal and in a recap handed them directly', () => {
    const old = [
      { role: 'user' as const, text: 'bitcoin was $47,424, check it', at: 1 },
      { role: 'assistant' as const, text: 'Bitcoin is currently $47,424, sir.', at: 2 },
      { role: 'user' as const, text: 'and AAPL?', at: 3 },
      { role: 'assistant' as const, text: `AAPL is trading at $349.46, sir. ${FINANCIAL_PRICE_BOUNDARY}`, at: 4 },
      { role: 'user' as const, text: 'thanks, the note costs $5', at: 5 },
      { role: 'assistant' as const, text: 'Noted, sir.', at: 6 },
    ];
    const healed = healHistory(old);
    assert.deepEqual(healed.slice(0, 4).map((t) => t.text),
      [KEVO_PRICE_HISTORY_USER, KEVO_PRICE_HISTORY_ASSISTANT, KEVO_PRICE_HISTORY_USER, KEVO_PRICE_HISTORY_ASSISTANT]);
    assert.equal(healed[4].text, 'thanks, the note costs $5', 'ordinary money talk is not a lookup');
    assert.doesNotMatch(formatRecap(old), /47,424|349\.46/);
    assert.equal(kevoActionIncludesPrice('tell_time+stock_quote'), true);
    assert.equal(kevoActionIncludesPrice('crypto_news'), false);
    assert.equal(isKevoPriceAction('stock_quote'), true);
    assert.deepEqual(kevoTurnForHistory('tell_time', 'q', 'a'), { user: 'q', assistant: 'a' });
  });

  it('model words beside a price are held, then dropped, in main', () => {
    const main = readFileSync(new URL('../src/workspace/main.ts', import.meta.url), 'utf8');
    assert.match(main, /streaming=attempt===limits\.length-1&&!prompt\.tools\.some\(t=>isKevoPriceAction/,
      'no live streaming while a price lookup is on offer');
    assert.match(main, /res\.tool_calls=res\.tool_calls\.filter\(c=>!isKevoPriceAction\(c\.name\)\|\|accepted\.tools\.some/,
      'an unoffered price call never runs');
    assert.match(main, /if\(!priceCall\)for\(const part of parts\)send\(part\);/);
    assert.match(main, /const fullText = priceCall \? executed\.speechReply :/);
    assert.match(main, /text: priceCall \? executed\.speechReply :/);
  });

  it('no briefing source, or an empty one, is unavailable and unverified in both paths', async () => {
    for (const extra of [{}, { getBriefing: async () => '' }]) {
      const voice = await agent(extra).processVoiceInput('Give me the briefing');
      assert.match(voice.speechReply, /briefing is not available.*Nothing was measured/);
      assert.equal(voice.verified, false);
      assert.equal(voice.status, 'failure');
      const action = await executeKevoAction('briefing', {}, { switchView: () => {}, ...extra } as any);
      assert.match(action.speechReply, /briefing is not available.*Nothing was measured/);
      assert.equal(action.verified, false);
      assert.doesNotMatch(`${voice.speechReply} ${action.speechReply}`, /nominal|operating normally|all clear/i);
    }
    const real = await executeKevoAction('briefing', {}, { switchView: () => {}, getBriefing: async () => 'Vault: 3' } as any);
    assert.equal(real.speechReply, 'Vault: 3');
    assert.equal(real.verified, true);
  });

  it('empty and missing briefing data: summary matches full text, no invented zero', async () => {
    const exec = new JarvisExecutive();
    const empty = await exec.generateBriefing(
      { includeVault: false, includeReading: false, includeSchedule: false, includeSystem: false }, {});
    assert.equal(empty.summary, 'Nothing was measured for this briefing');
    assert.match(empty.fullText, /Nothing was measured for this briefing\./);
    const missing = await exec.generateBriefing({}, {});
    assert.match(missing.fullText, /Reading queue: not available\./);
    assert.match(missing.fullText, /Schedule: not available\./);
    assert.match(missing.summary, /Reading: not available/);
    assert.match(missing.summary, /Reminders: not available/);
    for (const b of [empty, missing]) {
      assert.doesNotMatch(`${b.fullText} ${b.summary}`,
        /nominal|all clear|operational|operating normally|standing by|synchronized|queues are clear|No reminders|No pending/i);
    }
    assert.ok(missing.chunks.every((c) => c.verified === false));
    const zero = await exec.generateBriefing({}, { reading: { pendingItems: 0 }, schedule: { remindersToday: 0 } });
    assert.match(zero.fullText, /No pending items/);
    assert.match(zero.summary, /Reading: 0/);
    assert.doesNotMatch(statusReply(), /running well|nominal|healthy/i);
  });

  it('impossible prices are no data; an impossible change is simply left out', async () => {
    for (const usd of [-5, 0, Number.NaN, Number.POSITIVE_INFINITY, '47424']) {
      const r = await getCryptoPrice('bitcoin', (async () => ({
        ok: true, status: 200, json: async () => ({ bitcoin: { usd } }),
      })) as any);
      assert.equal(r.ok, false, String(usd));
      assert.doesNotMatch(r.speech, /\$/);
    }
    for (const price of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      const r = await getStockQuote('AAPL', (async () => ({
        ok: true, status: 200,
        json: async () => ({ chart: { result: [{ meta: { regularMarketPrice: price } }], error: null } }),
      })) as any);
      assert.equal(r.ok, false, String(price));
      assert.equal(r.price, undefined);
    }
    const crypto = await getCryptoPrice('bitcoin', (async () => ({
      ok: true, status: 200, json: async () => ({ bitcoin: { usd: 47424, usd_24h_change: Number.NaN } }),
    })) as any);
    assert.equal(crypto.ok, true);
    assert.doesNotMatch(crypto.speech, /NaN|24h/);
    const stock = await getStockQuote('AAPL', (async () => ({
      ok: true, status: 200,
      json: async () => ({ chart: { result: [{ meta: { regularMarketPrice: 10, regularMarketChangePercent: Number.POSITIVE_INFINITY } }], error: null } }),
    })) as any);
    assert.equal(stock.ok, true);
    assert.doesNotMatch(stock.speech, /Infinity|today\)/);
  });

  it('the Rust stats test cannot pass on a machine it measured nothing on', () => {
    const rust = readFileSync(new URL('../src-tauri/src/kevo_system.rs', import.meta.url), 'utf8');
    assert.match(rust, /assert!\(stats\.cpu_cores > 0, "no processors measured"\);/);
    assert.match(rust, /assert!\(stats\.memory_total_bytes > 0, "no memory measured"\);/);
  });
});

describe('re-review: the log, failed reads, measured alarms, nominal summaries', () => {
  const price = `Bitcoin is currently $47,424 (+1.5% in 24h), sir. Source: CoinGecko, as of 2026-12-17 19:14 UTC. ${FINANCIAL_PRICE_BOUNDARY}`;

  it('a fetched price never reaches the on-disk log, whatever the action was called', () => {
    const lines: Record<string, unknown>[] = [];
    const log = createKevoLog(async (e) => { lines.push(e); });
    // Direct lookup, a routine wrapping one, and "say that again" repeating it.
    log('request', { text: 'bitcoin price', actionName: 'crypto_price', reply: price });
    log('request', { text: 'run my morning routine', actionName: 'run_routine', reply: `Morning routine: It is 7 AM. ${price}` });
    log('request', { text: 'say that again', actionName: 'repeat', reply: price });
    // The stock shape without the boundary line, and a nested field.
    log('request', { text: 'AAPL stock price', actionName: 'repeat', reply: 'AAPL is trading at $349.46, sir.' });
    log('run', { detail: { reply: price } });
    log('request', { text: 'what time is it', actionName: 'tell_time', reply: 'It is 7 PM, sir.' });
    const disk = JSON.stringify(lines);
    assert.doesNotMatch(disk, /47,424|349\.46|Bitcoin|AAPL|CoinGecko/);
    for (const line of lines.slice(0, 4)) {
      assert.equal(line.reply, KEVO_PRICE_HISTORY_ASSISTANT);
      assert.equal(line.text, KEVO_PRICE_HISTORY_USER);
    }
    assert.equal(lines[5].reply, 'It is 7 PM, sir.'); // an ordinary answer is logged as itself
    assert.equal(lines[5].text, 'what time is it');
    // History checks the words too, not only the action name.
    for (const name of ['run_routine', 'repeat']) {
      assert.deepEqual(kevoTurnForHistory(name, 'again', price),
        { user: KEVO_PRICE_HISTORY_USER, assistant: KEVO_PRICE_HISTORY_ASSISTANT });
    }
  });

  it('failed reads are not available and wear no Verified badge; measured zeros do', () => {
    const failed = workspaceTeamCards({
      vaultCount: null, pendingReading: null, remindersCount: null, audioEngineStatus: null,
    });
    assert.equal(failed.length, 4);
    for (const card of failed) {
      assert.equal(card.badge, undefined, card.title);
      assert.equal(card.metrics[0].value, 'not available', card.title);
    }
    const zero = workspaceTeamCards({
      vaultCount: 0, pendingReading: 0, remindersCount: 0, audioEngineStatus: 'idle',
    });
    for (const card of zero) assert.match(card.badge ?? '', /Verified/, card.title);
    assert.equal(zero[0].metrics[0].value, '0');
    // The wiring: a failed vault read is null in main, and the desk invents no status.
    const main = readFileSync(new URL('../src/workspace/main.ts', import.meta.url), 'utf8');
    assert.doesNotMatch(main, /workspace_list_projects[^\n]*catch\(\(\)=>\[\]\)/);
    const desk = readFileSync(new URL('../src/workspace/jarvis/jarvis-command-desk.ts', import.meta.url), 'utf8');
    assert.doesNotMatch(desk, /status: 'operational'|notes\?\.length \?\? 0/);
  });

  it('alarms are measured from the reminders read: today, tomorrow, none, failed', async () => {
    const now = new Date(2026, 11, 17, 9, 0).getTime();
    const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime();
    const today = scheduleBriefingData([
      { message: 'Alarm: Wake up', trigger_at: at(17, 22) },
      { message: 'Alarm: old', trigger_at: at(17, 7), fired: true },
      { message: 'Call the office', trigger_at: at(17, 14, 30) },
      { message: 'Daily briefing (8:00 AM)', trigger_at: at(18, 8), recurring: 'daily' },
    ], now)!;
    assert.equal(today.nextAlarmTime, '10:00 PM today');
    assert.equal(today.nextReminderTime, '2:30 PM today');
    assert.equal(today.dailyBriefingScheduled, true);
    assert.equal(today.dailyBriefingTime, '8:00 AM');
    const tomorrow = scheduleBriefingData([{ message: 'Alarm: Wake up', trigger_at: at(18, 7) }], now)!;
    assert.equal(tomorrow.nextAlarmTime, '7:00 AM tomorrow');
    assert.equal(tomorrow.dailyBriefingScheduled, false); // read, and there is none
    const none = scheduleBriefingData([], now)!;
    assert.deepEqual([none.remindersToday, none.nextAlarmTime, none.nextReminderTime], [0, null, null]);
    assert.equal(scheduleBriefingData(null, now), undefined); // a failed read is no schedule

    const exec = new JarvisExecutive();
    const only = { includeVault: false, includeReading: false, includeSystem: false };
    const measured = await exec.generateBriefing(only, { schedule: tomorrow });
    assert.match(measured.fullText, /Next alarm at 7:00 AM tomorrow\./);
    assert.equal(measured.chunks[0].verified, true);
    // Nobody checked: said so, unverified, never "no alarms" or "not scheduled".
    const unchecked = await exec.generateBriefing(only, { schedule: { remindersToday: 0 } });
    assert.match(unchecked.fullText, /Alarms: not checked\./);
    assert.match(unchecked.fullText, /Daily briefing schedule: not available\./);
    assert.doesNotMatch(unchecked.fullText, /No immediate alarms|No alarms pending|not scheduled/);
    assert.equal(unchecked.chunks[0].verified, false);
    // A failed daily-briefing read (null) is unavailable, not "not scheduled".
    const failed = await exec.generateBriefing(only,
      { schedule: { remindersToday: 1, nextReminderTime: null, nextAlarmTime: null, dailyBriefingScheduled: null } });
    assert.match(failed.fullText, /Daily briefing schedule: not available\./);
    assert.doesNotMatch(failed.fullText, /not scheduled/);
    assert.equal(failed.chunks[0].verified, false);
  });

  it('a count proves a count; a failing build and a playing track say so', async () => {
    const exec = new JarvisExecutive();
    const vault = await exec.generateBriefing(
      { includeReading: false, includeSchedule: false, includeSystem: false }, { vault: { totalNotes: 42 } });
    assert.match(vault.fullText, /Vault: 42 notes\./);
    assert.doesNotMatch(vault.fullText, /indexed|index is ready|base is current|operational|nominal/i);
    const dev = await exec.generateBriefing(
      { includeVault: false, includeReading: false, includeSchedule: false, includeSystem: false },
      { developer: { greeting: 'Tom', health: { buildStatus: 'failing', testsPassing: 3, testsTotal: 9 }, recommendation: 'Fix it', isDemo: false } });
    assert.match(dev.summary, /Build: failing/);
    assert.doesNotMatch(dev.summary, /✅/);
    const track = await exec.generateBriefing(
      { includeVault: false, includeReading: false, includeSchedule: false },
      { system: { activeTrack: 'Miles Davis - So What' } });
    assert.match(track.summary, /System: playing/);
    assert.doesNotMatch(`${track.summary} ${track.fullText}`, /System: OK|engine is idle/);
    const idle = await exec.generateBriefing(
      { includeVault: false, includeReading: false, includeSchedule: false },
      { system: { audioEngineStatus: 'idle' } });
    assert.match(idle.summary, /System: idle/);
  });

  it('a change below -100% is impossible and left out; -99% is kept', async () => {
    const crypto = (chg: number) => getCryptoPrice('bitcoin', (async () => ({
      ok: true, status: 200, json: async () => ({ bitcoin: { usd: 10, usd_24h_change: chg } }),
    })) as any);
    assert.doesNotMatch((await crypto(-150)).speech, /% in 24h/);
    assert.doesNotMatch((await crypto(-100)).speech, /% in 24h/);
    assert.match((await crypto(-99)).speech, /-99\.0% in 24h/);
    // The guard is on the spoken value: -99.99 passed a raw > -100 check and
    // was read out as "-100.0%". Anything rounding to -100 or below is left
    // out; what still speaks as a real fall is kept.
    for (const chg of [-99.99, -99.95, -99.951]) {
      assert.doesNotMatch((await crypto(chg)).speech, /% in 24h|-100/, String(chg));
    }
    assert.match((await crypto(-99.94)).speech, /-99\.9% in 24h/);
    assert.match((await crypto(0.04)).speech, /\(0\.0% in 24h\)/, 'no signed zero');
    const stockQuote = (chg: number) => getStockQuote('AAPL', (async () => ({
      ok: true, status: 200,
      json: async () => ({ chart: { result: [{ meta: { regularMarketPrice: 10, regularMarketChangePercent: chg } }], error: null } }),
    })) as any);
    const stock = await stockQuote(-101);
    assert.equal(stock.ok, true);
    assert.doesNotMatch(stock.speech, /% today/);
    assert.doesNotMatch((await stockQuote(-99.999)).speech, /% today|-100/, 'rounds to -100.00');
    assert.match((await stockQuote(-99.99)).speech, /-99\.99% today/, 'two digits: still a real fall');
  });
});

describe('unmeasured audio is unavailable, never idle', () => {
  const only = { includeVault: false, includeReading: false, includeSchedule: false };
  // The exact shape both production callers assemble from telemetry.
  const asProduction = (t: Awaited<ReturnType<typeof fetchSystemTelemetry>>) =>
    ({ system: { audioEngineStatus: t.audioEngineStatus, memoryUsedMb: t.memoryUsedMb, cpuLoadPct: t.cpuLoadPct } });

  it('production state — no native source, flag unset — measures and claims nothing', async () => {
    setAudioEngineStatus(undefined); // nothing in production sets it
    const t = await fetchSystemTelemetry(async () => null);
    assert.equal(t.audioEngineStatus, undefined);
    const exec = new JarvisExecutive();
    const b = await exec.generateBriefing(only, asProduction(t));
    assert.equal(b.chunks[0].verified, false, 'zero measured fields wear no Verified');
    assert.match(b.fullText, /System status: not available\./);
    assert.match(b.summary, /System: not available/);
    assert.doesNotMatch(`${b.fullText} ${b.summary}`, /idle|No audio is playing/);
    assert.doesNotMatch(exec.renderSummaryCard(b).innerHTML, /Verified|idle/);
    const card = workspaceTeamCards({
      vaultCount: null, pendingReading: null, remindersCount: null,
      audioEngineStatus: t.audioEngineStatus ?? null,
    })[3];
    assert.equal(card.badge, undefined);
    assert.equal(card.metrics[0].value, 'not available');
  });

  it('measured memory and processor survive unmeasured audio', async () => {
    setAudioEngineStatus(undefined);
    const t = await fetchSystemTelemetry(async () => stats());
    assert.deepEqual([t.audioEngineStatus, t.memoryUsedMb, t.cpuLoadPct], [undefined, 6144, 63]);
    const exec = new JarvisExecutive();
    const b = await exec.generateBriefing(only, asProduction(t));
    assert.equal(b.chunks[0].verified, true, 'something was actually measured');
    assert.match(b.fullText, /System memory used: 6144 MB\./);
    assert.match(b.fullText, /Processor use: 63%\./);
    assert.match(b.fullText, /Audio status: not available\./);
    assert.doesNotMatch(`${b.fullText} ${b.summary}`, /idle|No audio is playing/);
    assert.match(b.summary, /System: 6144 MB used/);
    const card = exec.renderSummaryCard(b).innerHTML;
    assert.match(card, /Verified Local Data/);
    assert.match(card, /6144 MB/);
    assert.doesNotMatch(card, /idle|No audio is playing/);
    // Processor alone is still a measurement, not "not available".
    const cpuOnly = await exec.generateBriefing(only, { system: { cpuLoadPct: 63.4 } });
    assert.equal(cpuOnly.chunks[0].verified, true);
    assert.match(cpuOnly.summary, /System: processor 63%/);
    assert.match(cpuOnly.fullText, /Audio status: not available\./);
    // Junk handed straight to the briefing is unmeasured, not Verified.
    const junk = await exec.generateBriefing(only,
      { system: { audioEngineStatus: 'banana', memoryUsedMb: Number.NaN, cpuLoadPct: 140, volume: 9 } });
    assert.equal(junk.chunks[0].verified, false);
    assert.doesNotMatch(junk.fullText, /banana|NaN|140|idle/);
  });

  it('a status a player really reported is kept — and clearing unmeasures it', async () => {
    const exec = new JarvisExecutive();
    try {
      for (const status of ['playing', 'processing', 'idle'] as const) {
        setAudioEngineStatus(status);
        assert.equal((await fetchSystemTelemetry(async () => null)).audioEngineStatus, status);
      }
      setAudioEngineStatus('idle');
      const idle = await exec.generateBriefing(only,
        asProduction(await fetchSystemTelemetry(async () => null)));
      assert.equal(idle.chunks[0].verified, true, 'reported idle is a measurement');
      assert.match(idle.fullText, /Audio engine is idle\. .*No audio is playing\./s);
      setAudioEngineStatus('playing');
      const playing = await exec.generateBriefing(only,
        asProduction(await fetchSystemTelemetry(async () => stats())));
      assert.match(playing.summary, /System: playing/);
      assert.match(playing.fullText, /System memory used: 6144 MB\./);
      assert.doesNotMatch(playing.fullText, /Audio status: not available/);
      (globalThis as any).__anfAudioEngineStatus = 'banana';
      assert.equal((await fetchSystemTelemetry(async () => null)).audioEngineStatus, undefined,
        'an unknown flag is unmeasured, not idle');
    } finally {
      setAudioEngineStatus(undefined);
    }
    assert.equal((await fetchSystemTelemetry(async () => null)).audioEngineStatus, undefined);
  });
});
