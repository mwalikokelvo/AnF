import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MODEL_CATALOG, OvernightQueue, assessFit, estimateRam, hubModel, inWindow,
  pickBestQuant, planDownload, popularityNote, sortHub, totalMemoryGb,
  wifiOffProof, type HubModel,
} from '../../shared/domain/model-hub.js';

const laptop = { ramGb: 8.3, vramGb: 4, integratedGpu: true };
const qwen4 = hubModel('qwen4-35b-a3b')!;
const small = hubModel('qwen3.5-4b')!;
const nine = hubModel('9b-heretic')!;
const installed = { downloadedLocally: true, engine: 'local', cloudDependency: false };
const synth = (over: Partial<HubModel> = {}): HubModel => ({
  id: 's', label: 'Synthetic', note: '', engine: 'local', cloudDependency: false,
  kvGbPer1kTokens: 0, overheadGb: 0,
  quants: [{ id: 'q', label: 'q', qualityRank: 1, mainGb: 6 }], ...over,
});

test('8.3 GB laptop: Qwen4 blocked at every quant, offload included, with need vs have', () => {
  assert.equal(totalMemoryGb(laptop), 8.3); // integrated VRAM is shared RAM
  for (const q of qwen4.quants) for (const ssdOffloadEngram of [false, true]) {
    const fit = assessFit(qwen4, q.id, laptop, { ssdOffloadEngram });
    assert.equal(fit.status, 'blocked', `${q.id} offload=${ssdOffloadEngram}`);
    assert.match(fit.reason, /needs about [\d.]+ GB \(estimate\) and this machine has 8\.3 GB/);
  }
  const iq3 = assessFit(qwen4, 'UD-IQ3_XXS', laptop, { ssdOffloadEngram: true });
  assert.ok(iq3.needGb > 17 && iq3.needGb < 19, `18 GB-class, got ${iq3.needGb}`);
  assert.equal(pickBestQuant(qwen4, laptop, { ssdOffloadEngram: true }), null);
});

test('8.3 GB laptop: 4B fits, 9B is tight/marginal and never labelled fits', () => {
  assert.equal(assessFit(small, 'UD-Q4_K_XL', laptop).status, 'fits');
  const fit9 = assessFit(nine, 'Q4_K_M', laptop);
  assert.equal(fit9.status, 'tight');
  assert.match(fit9.reason, /tight\/marginal, not a comfortable fit/);
});

test('boundaries: 75% fits, above is tight, 95% tight, above blocked; bad input throws', () => {
  const at = (mainGb: number) => assessFit(
    synth({ quants: [{ id: 'q', label: 'q', qualityRank: 1, mainGb }] }), 'q', { ramGb: 8 }).status;
  assert.equal(at(6), 'fits');
  assert.equal(at(6.01), 'tight');
  assert.equal(at(7.6), 'tight');
  assert.equal(at(7.61), 'blocked');
  assert.throws(() => estimateRam(small, 'UD-Q4_K_XL', { contextTokens: NaN }));
  assert.throws(() => assessFit(small, 'UD-Q4_K_XL', { ramGb: 0 }));
  assert.throws(() => estimateRam(small, 'no-such-quant'));
  assert.equal(totalMemoryGb({ ramGb: 16, vramGb: 8 }), 24); // dedicated VRAM counts
});

test('quant picker: RAM = resident + KV + overhead, download separate, context grows KV', () => {
  const e = estimateRam(qwen4, 'UD-IQ3_XXS', { ssdOffloadEngram: true });
  assert.equal(e.isEstimate, true);
  assert.equal(e.downloadGb, 28.72);
  assert.ok(Math.abs(e.totalGb - (e.residentWeightsGb + e.kvGb + e.overheadGb)) < 0.01);
  assert.equal(estimateRam(qwen4, 'UD-IQ1_S').downloadGb, 21.27);
  assert.equal(estimateRam(qwen4, 'UD-Q4_K_M').downloadGb, 35.18);
  const short = estimateRam(small, 'UD-Q4_K_XL', { contextTokens: 4096 });
  const long = estimateRam(small, 'UD-Q4_K_XL', { contextTokens: 65536 });
  assert.ok(long.kvGb > short.kvGb && long.totalGb > short.totalGb);
  assert.equal(long.downloadGb, short.downloadGb);
  // Best fitting, not best overall: Q4 is only tight on 32 GB with offload.
  assert.equal(pickBestQuant(qwen4, { ramGb: 32 }, { ssdOffloadEngram: true })!.estimate.quantId, 'UD-IQ3_XXS');
  assert.equal(pickBestQuant(qwen4, { ramGb: 64 }, { ssdOffloadEngram: true })!.estimate.quantId, 'UD-Q4_K_M');
  assert.equal(pickBestQuant(nine, laptop)!.status, 'tight'); // labelled, not hidden
});

test('SSD offload: engram only, download unchanged, resident drops by engram, latency noted', () => {
  const on = estimateRam(qwen4, 'UD-IQ3_XXS', { ssdOffloadEngram: true });
  const off = estimateRam(qwen4, 'UD-IQ3_XXS');
  assert.equal(on.downloadGb, off.downloadGb);
  assert.ok(Math.abs(off.residentWeightsGb - on.residentWeightsGb - 11.52) < 0.001);
  assert.match(on.note, /only the engram table/);
  assert.match(on.note, /16 rows/);
  assert.match(on.note, /SSD lookup/);
  assert.throws(() => estimateRam(small, 'UD-Q4_K_XL', { ssdOffloadEngram: true }), /no engram table/);
});

test('download refusal is in code: blocked and unconfirmed refused, tight warned', () => {
  const blocked = planDownload(qwen4, 'UD-IQ1_S', laptop, { ssdOffloadEngram: true, userConfirmed: true });
  assert.equal(blocked.ok, false);
  if (!blocked.ok) assert.match(blocked.reason, /cannot run here/);
  assert.equal(planDownload(small, 'UD-Q4_K_XL', laptop, { userConfirmed: false }).ok, false);
  const tight = planDownload(nine, 'Q4_K_M', laptop, { userConfirmed: true });
  assert.equal(tight.ok, true);
  if (tight.ok) assert.match(tight.warning!, /tight\/marginal/);
  const ok = planDownload(small, 'UD-Q4_K_XL', laptop, { userConfirmed: true });
  assert.equal(ok.ok && ok.downloadGb, 2.99);
});

test('trending: provenance + aggregate warning, fit-first, no trust score', () => {
  assert.match(popularityNote(qwen4), /269,000 downloads \(official Hugging Face repo, 2026-12-13\)/);
  assert.match(popularityNote(qwen4), /aggregates across quants/);
  assert.match(popularityNote(qwen4), /not a trust or safety score/);
  assert.match(popularityNote(small), /unknown/);
  const viral = synth({ id: 'viral', label: 'Viral Huge',
    quants: [{ id: 'q', label: 'q', qualityRank: 1, mainGb: 40 }],
    popularity: { downloads: 99_000_000, source: 'x', asOf: '2026-12-17', warning: 'w' } });
  const order = sortHub([viral, qwen4, nine, small], laptop, { ssdOffloadEngram: true }).map((m) => m.id);
  assert.deepEqual(order.slice(0, 2), ['qwen3.5-4b', '9b-heretic']); // blocked never above fitting
  for (const m of MODEL_CATALOG) assert.ok(!('trustScore' in m) && !('safetyScore' in m));
});

test('Wi-Fi-off badge only when downloaded, local engine, no cloud dependency', () => {
  assert.equal(wifiOffProof(small, installed).badge, true);
  assert.equal(wifiOffProof(small, { ...installed, downloadedLocally: false }).badge, false);
  assert.equal(wifiOffProof(small, { ...installed, engine: 'cloud' }).badge, false);
  assert.equal(wifiOffProof(small, { ...installed, cloudDependency: true }).badge, false);
});

const window23to6 = { startMinute: 23 * 60, endMinute: 6 * 60 };
const atHour = (h: number) => new Date(2026, 11, 17, h, 0);
const queue = (now: () => Date, runner: any = async (j: any) => `done ${j.label}`) =>
  new OvernightQueue({ window: window23to6, now, runner });
const job = (over: any = {}) => ({ type: 'summarize', label: 'notes', model: small,
  quantId: 'UD-Q4_K_XL', hardware: laptop, install: installed, ...over });

test('window crosses midnight; outside runs nothing', async () => {
  assert.equal(inWindow(window23to6, atHour(23)), true);
  assert.equal(inWindow(window23to6, atHour(3)), true);
  assert.equal(inWindow(window23to6, atHour(6)), false);
  assert.equal(inWindow(window23to6, atHour(12)), false);
  assert.throws(() => inWindow({ startMinute: 60, endMinute: 60 }, atHour(1)));
  const q = queue(() => atHour(12));
  assert.equal(q.enqueue(job()).ok, true);
  assert.deepEqual(await q.drain(), []);
  assert.equal(q.list()[0].status, 'queued');
});

test('enqueue refuses blocked, tight, not-downloaded, cloud and send/spend/release', () => {
  const q = queue(() => atHour(1));
  assert.equal(q.enqueue(job({ model: qwen4, quantId: 'UD-IQ1_S', estimate: { ssdOffloadEngram: true } })).ok, false);
  assert.equal(q.enqueue(job({ model: nine, quantId: 'Q4_K_M' })).ok, false); // tight: not unattended
  const missing = q.enqueue(job({ install: { ...installed, downloadedLocally: false } }));
  assert.equal(missing.ok, false);
  if (!missing.ok) assert.match(missing.reason, /never download/);
  assert.equal(q.enqueue(job({ install: { ...installed, engine: 'cloud' } })).ok, false);
  for (const type of ['send', 'spend', 'release', 'email', 'publish']) {
    assert.equal(q.enqueue(job({ type })).ok, false, type);
  }
  assert.deepEqual(q.list(), []);
});

test('queue is serial, cancellable, survives failure, $0 API meter is honest', async () => {
  let active = 0; let peak = 0; const order: string[] = [];
  const q = queue(() => atHour(1), async (j: any) => {
    active++; peak = Math.max(peak, active); order.push(j.label);
    await new Promise((r) => setTimeout(r, 5));
    active--;
    if (j.label === 'bad') throw new Error('runner down');
    return `ok ${j.label}`;
  });
  q.enqueue(job({ label: 'a' })); q.enqueue(job({ label: 'bad' }));
  const c = q.enqueue(job({ label: 'skip' })); q.enqueue(job({ label: 'b' }));
  assert.equal(c.ok && q.cancel(c.job.id), true);
  const [first, concurrent] = await Promise.all([q.runNext(), q.runNext()]);
  assert.ok(first.ran || concurrent.ran);
  assert.match((first.reason ?? concurrent.reason)!, /one at a time/);
  await q.drain();
  assert.equal(peak, 1);
  assert.deepEqual(order, ['a', 'bad', 'b']);
  assert.deepEqual(q.list().map((j) => j.status), ['done', 'failed', 'cancelled', 'done']);
  assert.equal(q.cancel(q.list()[0].id), false); // finished jobs stay finished
  const meter = q.costMeter();
  assert.equal(meter.apiCostUsd, 0); assert.equal(meter.jobsCompleted, 2);
  assert.match(meter.note, /\$0 API cost \(local model\) — electricity not counted/);
});

test('cancelling the running job drops its result', async () => {
  let q: OvernightQueue;
  q = queue(() => atHour(2), async (j: any) => { q.cancel(j.id); return 'should be dropped'; });
  q.enqueue(job());
  const { ran } = await q.runNext();
  assert.equal(ran!.status, 'cancelled');
  assert.equal(ran!.result, undefined);
});

test('drain stops when the window closes between jobs', async () => {
  let hour = 5;
  const q = queue(() => atHour(hour), async () => { hour = 7; return 'one'; });
  q.enqueue(job({ label: 'a' })); q.enqueue(job({ label: 'b' }));
  assert.equal((await q.drain()).length, 1);
  assert.equal(q.list()[1].status, 'queued');
});

test('pickBestQuant with SSD offload does not throw on non-engram models', () => {
  const fourB = hubModel('qwen3.5-4b')!;
  assert.equal(pickBestQuant(fourB, { ramGb: 8 }, { ssdOffloadEngram: true })!.status, 'fits');
  assert.equal(pickBestQuant(qwen4, { ramGb: 8 }, { ssdOffloadEngram: true }), null);
});

test('Nemotron Cascade-3 catalogued honestly; NOCA is an agent, not a model', () => {
  const nemotron = hubModel('nemotron-cascade-3-30b-a3b');
  assert.ok(nemotron, 'Nemotron-Labs Cascade-3 30B-A3B in the catalog');
  assert.equal(nemotron.license, 'OpenMDW-1.1');
  // Beats-a-closed-model claims stay labelled unverified, and even the
  // smallest community quant is blocked on an 8.3 GB laptop.
  assert.match(nemotron.note, /"beats" claims.*unverified/);
  assert.ok(nemotron.quants.every((q) => q.mainGb > 8.3));
  assert.equal(pickBestQuant(nemotron, laptop), null);
  assert.equal(planDownload(nemotron, nemotron.quants[0].id, laptop,
    { userConfirmed: true }).ok, false);
  // NOCA (computer-use agent) has no model weights to size, so it must
  // not be dressed up as a downloadable HubModel; it lives on the
  // Free Shelf as an UNVERIFIED-needs pointer instead.
  assert.equal(hubModel('nvidia-noca'), undefined);
  assert.ok(!MODEL_CATALOG.some((m) => /noca/i.test(m.id + m.label)));
});
