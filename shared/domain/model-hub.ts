/**
 * Model hub core — shared, zero dependencies, no I/O.
 *
 * A hardware-aware catalog of local models. The point is refusal, not
 * decoration: a model that cannot run on the user's machine is blocked
 * in code (download planning and the overnight queue both refuse it),
 * with a plain reason naming what it needs versus what the machine has.
 * There is deliberately no override flag.
 *
 * Sizes in the catalog are verified download sizes (see docs/MODEL-HUB.md).
 * RAM figures are ESTIMATES: resident weights + KV cache for the chosen
 * context + a fixed runtime overhead. KV-per-token and overhead are
 * planning estimates, not measurements on any device. Download size is
 * always reported separately from RAM.
 *
 * This module never downloads, installs, or runs a model itself. Hosts
 * supply hardware, install state, a clock, and a runner.
 */

export interface Quant {
  id: string;
  label: string;
  /** Higher = better quality. Used only to pick among quants that fit. */
  qualityRank: number;
  /** Main weights, GB (downloaded and, when loaded, resident). */
  mainGb: number;
  /** Engram / per-layer embedding table, GB, when the model has one. */
  engramGb?: number;
}

export interface Popularity {
  /** Approximate downloads from the named source only. */
  downloads: number;
  source: string;
  asOf: string;
  /** Why bigger numbers seen elsewhere should not be trusted. */
  warning: string;
}

export interface HubModel {
  id: string;
  label: string;
  license?: string;
  note: string;
  engine: 'local';
  cloudDependency: false;
  /** Planning estimate, GB of KV cache per 1,000 context tokens. */
  kvGbPer1kTokens: number;
  /** Planning estimate for runtime buffers etc., GB. */
  overheadGb: number;
  quants: Quant[];
  popularity?: Popularity;
}

export interface Hardware {
  ramGb: number;
  /** Dedicated VRAM only counts when it is not shared system RAM. */
  vramGb?: number;
  integratedGpu?: boolean;
}

export const ENGRAM_OFFLOAD_NOTE =
  'SSD offload moves only the engram table (llama.cpp mmap, lazy ' +
  '-ot per_layer_token_embd=CPU; about 16 rows looked up per token). ' +
  'Download size is unchanged, resident RAM drops by the engram size, ' +
  'and each token pays an SSD lookup, so speed depends on the drive.';

export const MODEL_CATALOG: HubModel[] = [
  {
    id: 'qwen3.5-4b',
    label: 'Qwen3.5-4B',
    note: 'Routine always-on local brain.',
    engine: 'local',
    cloudDependency: false,
    kvGbPer1kTokens: 0.045,
    overheadGb: 0.6,
    quants: [{ id: 'UD-Q4_K_XL', label: 'UD-Q4_K_XL', qualityRank: 4, mainGb: 2.99 }],
  },
  {
    id: '9b-heretic',
    label: '9B heretic',
    note: 'Escalation model where the machine can carry it; marginal on 8 GB-class RAM.',
    engine: 'local',
    cloudDependency: false,
    kvGbPer1kTokens: 0.085,
    overheadGb: 0.7,
    quants: [{ id: 'Q4_K_M', label: 'Q4_K_M', qualityRank: 4, mainGb: 5.78 }],
  },
  {
    id: 'qwen4-35b-a3b',
    label: 'Qwen4-35B-A3B',
    license: 'Apache-2.0',
    note:
      '35B total (3B active) + 20B engram + 2B MTP. Even the 1-bit quant ' +
      'with the engram on SSD needs about 10-11 GB RAM+VRAM (Unsloth table); ' +
      '4-bit needs about 21-25 GB. Not an 8 GB-laptop model at any quant. ' +
      'Ollama builds are 36-37 GB and load the whole model including the ' +
      'engram, so they are not the low-RAM path.',
    engine: 'local',
    cloudDependency: false,
    kvGbPer1kTokens: 0.06,
    overheadGb: 0.5,
    quants: [
      { id: 'UD-IQ1_S', label: 'UD-IQ1_S (1-bit)', qualityRank: 1, mainGb: 9.75, engramGb: 11.52 },
      { id: 'UD-IQ3_XXS', label: 'UD-IQ3_XXS (3-bit)', qualityRank: 3, mainGb: 17.2, engramGb: 11.52 },
      { id: 'UD-Q4_K_M', label: 'UD-Q4_K_M (4-bit)', qualityRank: 4, mainGb: 23.66, engramGb: 11.52 },
    ],
    popularity: {
      downloads: 269_000,
      source: 'official Hugging Face repo',
      asOf: '2026-12-13',
      warning:
        'Headline "26M/30M+" figures are aggregates across quants and ' +
        'variants, not this model, and are not a trust signal.',
    },
  },
  {
    id: 'nemotron-cascade-3-30b-a3b',
    label: 'Nemotron-Labs Cascade-3 30B-A3B',
    license: 'OpenMDW-1.1',
    note:
      'Open agentic-coding model (31.58B total, about 3B active, hybrid ' +
      'Mamba/MoE, 1M-token config context), published 2026-12-18. It is a ' +
      'model, not an agent: it needs a harness (mini-swe-agent, Claude Code, ' +
      'OpenCode, OpenHands) and a server. The official BF16 checkpoint is ' +
      'about 63 GB and the card lists H100/H200/GB200 test hardware, so ' +
      '"runs on a laptop" is only true of community quants on a ' +
      'high-memory machine. Vendor-reported Terminal Bench 2.1 score 85.3; ' +
      'the card table has no closed-model comparator, so "beats" claims ' +
      'against one are unverified. AnF downloads nothing here.',
    engine: 'local',
    cloudDependency: false,
    kvGbPer1kTokens: 0.01, // hybrid Mamba: most layers carry state, not full KV
    overheadGb: 1.5,
    quants: [
      { id: 'BF16-official', label: 'BF16 (official checkpoint)', qualityRank: 5, mainGb: 63.16 },
      { id: 'NVFP4-community', label: 'NVFP4 (community quant, not NVIDIA)', qualityRank: 4, mainGb: 20.95 },
      // Smallest community GGUF found Dec 27, 2026 (HF file metadata,
      // 17.91 GB Q2_K): even this does not fit 8.3 GB or 10.1 GB machines.
      { id: 'Q2_K-community', label: 'Q2_K GGUF (smallest community quant, not NVIDIA)', qualityRank: 2, mainGb: 17.91 },
    ],
  },
];

export function hubModel(id: string): HubModel | undefined {
  return MODEL_CATALOG.find((m) => m.id === id);
}

function positive(name: string, value: number): number {
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${name} must be a positive number`);
  return value;
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** Total memory that can hold weights. Integrated GPU RAM is system RAM. */
export function totalMemoryGb(hw: Hardware): number {
  positive('ramGb', hw.ramGb);
  if (hw.vramGb !== undefined && (!Number.isFinite(hw.vramGb) || hw.vramGb < 0)) {
    throw new Error('vramGb must be a non-negative number');
  }
  return hw.ramGb + (hw.integratedGpu ? 0 : hw.vramGb ?? 0);
}

export interface EstimateOptions {
  contextTokens?: number;
  /** Keep the engram table on SSD instead of resident. Engram models only. */
  ssdOffloadEngram?: boolean;
}

export interface RamEstimate {
  isEstimate: true;
  modelId: string;
  quantId: string;
  contextTokens: number;
  residentWeightsGb: number;
  kvGb: number;
  overheadGb: number;
  totalGb: number;
  /** Separate from RAM, and unchanged by SSD offload. */
  downloadGb: number;
  offloadApplied: boolean;
  note: string;
}

/**
 * Estimate RAM for one catalog quant. The quant is looked up by id inside
 * the model, so a caller cannot pass invented sizes for a known quant.
 */
export function estimateRam(model: HubModel, quantId: string, opts: EstimateOptions = {}): RamEstimate {
  const quant = model.quants.find((q) => q.id === quantId);
  if (!quant) throw new Error(`Unknown quant ${quantId} for ${model.label}`);
  const contextTokens = positive('contextTokens', opts.contextTokens ?? 8192);
  const offload = opts.ssdOffloadEngram === true;
  if (offload && !quant.engramGb) {
    throw new Error(`${model.label} ${quant.label} has no engram table, so SSD offload does not apply`);
  }
  const residentWeightsGb = quant.mainGb + (offload ? 0 : quant.engramGb ?? 0);
  const kvGb = (model.kvGbPer1kTokens * contextTokens) / 1000;
  return {
    isEstimate: true,
    modelId: model.id,
    quantId,
    contextTokens,
    residentWeightsGb: round3(residentWeightsGb),
    kvGb: round3(kvGb),
    overheadGb: model.overheadGb,
    totalGb: round3(residentWeightsGb + kvGb + model.overheadGb),
    downloadGb: round3(quant.mainGb + (quant.engramGb ?? 0)),
    offloadApplied: offload,
    note:
      'Estimate: resident weights + KV cache for this context + runtime overhead.' +
      (offload ? ` ${ENGRAM_OFFLOAD_NOTE}` : ''),
  };
}

export type FitStatus = 'fits' | 'tight' | 'blocked';

/** Comfortable ceiling; above it the OS and other apps start paging. */
export const FITS_FRACTION = 0.75;
/** Hard ceiling; the rest stays reserved for the OS. */
export const TIGHT_FRACTION = 0.95;

export interface Fit {
  status: FitStatus;
  estimate: RamEstimate;
  needGb: number;
  haveGb: number;
  reason: string;
}

export function assessFit(model: HubModel, quantId: string, hw: Hardware, opts: EstimateOptions = {}): Fit {
  const estimate = estimateRam(model, quantId, opts);
  const haveGb = round3(totalMemoryGb(hw));
  const needGb = estimate.totalGb;
  const eps = 1e-9;
  const status: FitStatus =
    needGb <= haveGb * FITS_FRACTION + eps ? 'fits'
    : needGb <= haveGb * TIGHT_FRACTION + eps ? 'tight'
    : 'blocked';
  const quant = model.quants.find((q) => q.id === quantId)!;
  const reason =
    status === 'fits'
      ? `${model.label} ${quant.label} needs about ${needGb} GB (estimate) and this machine has ${haveGb} GB.`
      : status === 'tight'
        ? `${model.label} ${quant.label} is tight/marginal, not a comfortable fit: about ${needGb} GB needed (estimate) of ${haveGb} GB, so other apps will compete for RAM.`
        : `${model.label} ${quant.label} cannot run here: it needs about ${needGb} GB (estimate) and this machine has ${haveGb} GB.`;
  return { status, estimate, needGb, haveGb, reason };
}

/**
 * Best quant for this machine: highest quality that fits comfortably;
 * only if none fits, the highest quality that is merely tight (labelled
 * as such). Null when every quant is blocked.
 */
export function pickBestQuant(model: HubModel, hw: Hardware, opts: EstimateOptions = {}): Fit | null {
  const fits = model.quants
    // Offload only where an engram table exists; other models assess as-is.
    .map((q) => ({ q, fit: assessFit(model, q.id, hw, { ...opts, ssdOffloadEngram: opts.ssdOffloadEngram && !!q.engramGb }) }))
    .filter(({ fit }) => fit.status !== 'blocked');
  for (const status of ['fits', 'tight'] as const) {
    const pool = fits.filter(({ fit }) => fit.status === status);
    if (pool.length) return pool.sort((a, b) => b.q.qualityRank - a.q.qualityRank)[0].fit;
  }
  return null;
}

/** Best status any quant of the model reaches (for ordering the hub). */
export function modelFitStatus(model: HubModel, hw: Hardware, opts: EstimateOptions = {}): FitStatus {
  // Offload only where it exists; other models are assessed as they are.
  const statuses = model.quants.map((q) =>
    assessFit(model, q.id, hw, { ...opts, ssdOffloadEngram: opts.ssdOffloadEngram && !!q.engramGb }).status);
  return statuses.includes('fits') ? 'fits' : statuses.includes('tight') ? 'tight' : 'blocked';
}

export type DownloadPlan =
  | { ok: true; fit: Fit; downloadGb: number; warning?: string }
  | { ok: false; reason: string; fit: Fit };

/**
 * Plan a download. Refuses blocked models outright — there is no override
 * parameter — and refuses to start anything the user did not just ask for,
 * so nothing here can auto-download. Planning is not downloading.
 */
export function planDownload(
  model: HubModel, quantId: string, hw: Hardware,
  opts: EstimateOptions & { userConfirmed: boolean },
): DownloadPlan {
  const fit = assessFit(model, quantId, hw, opts);
  if (fit.status === 'blocked') return { ok: false, reason: fit.reason, fit };
  if (!opts.userConfirmed) {
    return { ok: false, reason: 'Downloads start only when the user asks for one.', fit };
  }
  return {
    ok: true, fit, downloadGb: fit.estimate.downloadGb,
    ...(fit.status === 'tight' ? { warning: fit.reason } : {}),
  };
}

/** Downloads with provenance, or an honest unknown. Never a trust score. */
export function popularityNote(model: HubModel): string {
  const p = model.popularity;
  if (!p) return 'Download count unknown; popularity is not a trust or safety score.';
  return `About ${p.downloads.toLocaleString('en-US')} downloads (${p.source}, ${p.asOf}). ` +
    `${p.warning} Downloads and stars are not a trust or safety score.`;
}

/**
 * Hub ordering: what runs here first. Popularity only orders models
 * within the same fit band, so trending can never push a blocked model
 * above one that fits.
 */
export function sortHub(models: HubModel[], hw: Hardware, opts: EstimateOptions = {}): HubModel[] {
  const band: Record<FitStatus, number> = { fits: 0, tight: 1, blocked: 2 };
  return [...models].sort((a, b) =>
    band[modelFitStatus(a, hw, opts)] - band[modelFitStatus(b, hw, opts)] ||
    (b.popularity?.downloads ?? -1) - (a.popularity?.downloads ?? -1) ||
    a.label.localeCompare(b.label));
}

export interface InstallState {
  downloadedLocally: boolean;
  engine: string;
  cloudDependency: boolean;
}

/** "Works with Wi-Fi off" only when it is actually true, all three ways. */
export function wifiOffProof(
  model: HubModel, install: InstallState,
): { badge: boolean; reason: string } {
  if (!install.downloadedLocally) return { badge: false, reason: `${model.label} is not downloaded on this device.` };
  if (install.engine !== 'local' || model.engine !== 'local') {
    return { badge: false, reason: `${model.label} is not running on a local engine.` };
  }
  if (install.cloudDependency || model.cloudDependency) {
    return { badge: false, reason: `${model.label} depends on a cloud service.` };
  }
  return { badge: true, reason: `${model.label} is downloaded locally and runs on a local engine with no cloud dependency.` };
}

// --- Overnight local jobs -------------------------------------------------

/** Local, reversible work only. Sending, spending and releasing are absent. */
export const OVERNIGHT_JOB_TYPES = ['summarize', 'index', 'embed', 'transcribe', 'draft'] as const;
export type OvernightJobType = (typeof OVERNIGHT_JOB_TYPES)[number];

export interface OvernightWindow {
  /** Minutes after local midnight; end <= start means it crosses midnight. */
  startMinute: number;
  endMinute: number;
}

export function inWindow(window: OvernightWindow, at: Date): boolean {
  for (const m of [window.startMinute, window.endMinute]) {
    if (!Number.isInteger(m) || m < 0 || m >= 1440) throw new Error('Window minutes must be 0-1439');
  }
  if (window.startMinute === window.endMinute) throw new Error('Overnight window must not be empty or all day');
  const minute = at.getHours() * 60 + at.getMinutes();
  return window.startMinute < window.endMinute
    ? minute >= window.startMinute && minute < window.endMinute
    : minute >= window.startMinute || minute < window.endMinute;
}

export interface OvernightJob {
  id: string;
  type: OvernightJobType;
  label: string;
  modelId: string;
  quantId: string;
  status: 'queued' | 'running' | 'done' | 'failed' | 'cancelled';
  result?: string;
  error?: string;
}

export type EnqueueResult = { ok: true; job: OvernightJob } | { ok: false; reason: string };

export type JobRunner = (job: Readonly<OvernightJob>, isCancelled: () => boolean) => Promise<string>;

/**
 * One local job at a time, only inside the user's window, only on a model
 * that fits comfortably and is already downloaded. Unattended work gets
 * the strict bar: tight models and missing downloads are refused, and
 * nothing is ever downloaded to satisfy a job.
 */
export class OvernightQueue {
  private jobs: OvernightJob[] = [];
  private counter = 0;
  private runningId: string | null = null;
  private cancelRequested = new Set<string>();

  private deps: { window: OvernightWindow; now: () => Date; runner: JobRunner };

  constructor(deps: { window: OvernightWindow; now: () => Date; runner: JobRunner }) {
    this.deps = deps;
    inWindow(deps.window, deps.now()); // validate the window up front
  }

  list(): OvernightJob[] { return this.jobs.map((j) => ({ ...j })); }

  enqueue(args: {
    type: string; label: string; model: HubModel; quantId: string;
    hardware: Hardware; install: InstallState; estimate?: EstimateOptions;
  }): EnqueueResult {
    if (!(OVERNIGHT_JOB_TYPES as readonly string[]).includes(args.type)) {
      return { ok: false, reason: `Job type "${args.type}" is not allowed overnight; only ${OVERNIGHT_JOB_TYPES.join(', ')}.` };
    }
    const proof = wifiOffProof(args.model, args.install);
    if (!proof.badge) return { ok: false, reason: `${proof.reason} Overnight jobs never download a model.` };
    const fit = assessFit(args.model, args.quantId, args.hardware, args.estimate);
    if (fit.status !== 'fits') return { ok: false, reason: `${fit.reason} Unattended jobs need a comfortable fit.` };
    const job: OvernightJob = {
      id: `job-${++this.counter}`, type: args.type as OvernightJobType, label: args.label,
      modelId: args.model.id, quantId: args.quantId, status: 'queued',
    };
    this.jobs.push(job);
    return { ok: true, job: { ...job } };
  }

  /** Cancel a queued job, or ask the running one to stop and drop its result. */
  cancel(id: string): boolean {
    const job = this.jobs.find((j) => j.id === id);
    if (!job || job.status === 'done' || job.status === 'failed' || job.status === 'cancelled') return false;
    if (job.status === 'queued') job.status = 'cancelled';
    else this.cancelRequested.add(id);
    return true;
  }

  /** Run the next queued job if the window is open and nothing is running. */
  async runNext(): Promise<{ ran: OvernightJob | null; reason?: string }> {
    if (this.runningId) return { ran: null, reason: 'A job is already running; jobs run one at a time.' };
    if (!inWindow(this.deps.window, this.deps.now())) return { ran: null, reason: 'Outside the overnight window.' };
    const job = this.jobs.find((j) => j.status === 'queued');
    if (!job) return { ran: null, reason: 'Queue is empty.' };
    this.runningId = job.id;
    job.status = 'running';
    try {
      const result = await this.deps.runner({ ...job }, () => this.cancelRequested.has(job.id));
      if (this.cancelRequested.has(job.id)) job.status = 'cancelled';
      else { job.status = 'done'; job.result = result; }
    } catch (e) {
      if (this.cancelRequested.has(job.id)) job.status = 'cancelled';
      else { job.status = 'failed'; job.error = e instanceof Error ? e.message : String(e); }
    } finally {
      this.runningId = null;
      this.cancelRequested.delete(job.id);
    }
    return { ran: { ...job } };
  }

  /** Serial drain; the window is re-checked before every job. */
  async drain(): Promise<OvernightJob[]> {
    const done: OvernightJob[] = [];
    for (;;) {
      const { ran } = await this.runNext();
      if (!ran) return done;
      done.push(ran);
    }
  }

  costMeter(): { apiCostUsd: 0; jobsCompleted: number; note: string } {
    return {
      apiCostUsd: 0,
      jobsCompleted: this.jobs.filter((j) => j.status === 'done').length,
      note: '$0 API cost (local model) — electricity not counted.',
    };
  }
}
