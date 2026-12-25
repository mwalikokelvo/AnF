/**
 * Phone brain — on-device GGUF tiering, benchmark receipts, voice
 * allocation and the gated local-API design. Shared core, zero deps.
 *
 * Original AnF code. Grounded in one measured device proof (Dec 25):
 * Samsung SM-G998U1, Android 35, 10.1 GB RAM, SM8350 — a 4B GGUF on CPU
 * at ctx 2048 generated 6.26 tok/s with 1351 ms time-to-first-token,
 * alongside Whisper Small (STT) and Kokoro/Kitten (TTS). That receipt
 * is the `PROOF_RECEIPT` fixture below; every default for the 8–12 GB
 * band derives from it, and other bands scale conservatively from it.
 *
 * Rules that never bend:
 * - The local API server is OFF by default. Enabling it requires a
 *   loopback bind AND a bearer token; there is no LAN mode here.
 * - Escalation never downloads a bigger model on its own. It may lower
 *   quant/context/threads automatically, or *offer* a step up.
 * - A benchmark claim is a receipt: device, model, PP/TG tok/s, TTFT
 *   and a verdict computed from the numbers, never adjectives alone.
 */

export interface PhoneTier {
  id: string;
  /** Inclusive lower bound of total device RAM, GB. */
  minRamGb: number;
  paramsB: number;
  quant: string;
  contextTokens: number;
  threads: number;
  whisper: 'tiny' | 'base' | 'small' | 'medium';
  tts: 'kitten' | 'kokoro';
  /** Rough resident footprint of the LLM weights + KV cache, MB. */
  llmResidentMb: number;
}

/** Ascending by RAM. The 8–12 GB row is the measured-proof default. */
export const PHONE_TIERS: PhoneTier[] = [
  { id: 'phone-4gb', minRamGb: 0, paramsB: 1, quant: 'Q4_K_M', contextTokens: 1024, threads: 2, whisper: 'tiny', tts: 'kitten', llmResidentMb: 800 },
  { id: 'phone-6gb', minRamGb: 4, paramsB: 2, quant: 'Q4_K_M', contextTokens: 1536, threads: 3, whisper: 'base', tts: 'kitten', llmResidentMb: 1400 },
  { id: 'phone-8gb', minRamGb: 6, paramsB: 3, quant: 'Q4_K_M', contextTokens: 2048, threads: 4, whisper: 'small', tts: 'kitten', llmResidentMb: 2100 },
  { id: 'phone-10gb', minRamGb: 8, paramsB: 4, quant: 'Q4_K_M', contextTokens: 2048, threads: 4, whisper: 'small', tts: 'kokoro', llmResidentMb: 2900 },
  { id: 'phone-12gb', minRamGb: 12, paramsB: 4, quant: 'Q5_K_M', contextTokens: 4096, threads: 4, whisper: 'small', tts: 'kokoro', llmResidentMb: 3600 },
  { id: 'phone-16gb', minRamGb: 16, paramsB: 8, quant: 'Q4_K_M', contextTokens: 4096, threads: 6, whisper: 'medium', tts: 'kokoro', llmResidentMb: 5400 },
];

export function tierForRam(ramGb: number): PhoneTier {
  let chosen = PHONE_TIERS[0];
  for (const tier of PHONE_TIERS) if (ramGb >= tier.minRamGb) chosen = tier;
  return chosen;
}

/**
 * Thread default: performance cores only, capped by the tier. Efficiency
 * cores add heat and jitter to token generation; on the proof device
 * (1 prime + 3 gold + 4 silver) that means 4 threads.
 */
export function defaultThreads(tier: PhoneTier, perfCores?: number): number {
  if (!perfCores || perfCores < 1) return tier.threads;
  return Math.max(1, Math.min(tier.threads, Math.floor(perfCores)));
}

export interface VoiceAllocation {
  whisper: PhoneTier['whisper'];
  whisperResidentMb: number;
  tts: PhoneTier['tts'];
  ttsResidentMb: number;
  llmResidentMb: number;
  totalResidentMb: number;
  /** Voice loop order; STT, LLM and TTS peaks never stack. */
  residency: string;
}

const WHISPER_MB: Record<PhoneTier['whisper'], number> = { tiny: 150, base: 300, small: 600, medium: 1500 };
const TTS_MB: Record<PhoneTier['tts'], number> = { kitten: 120, kokoro: 400 };

export function voiceAllocation(tier: PhoneTier): VoiceAllocation {
  const whisperResidentMb = WHISPER_MB[tier.whisper];
  const ttsResidentMb = TTS_MB[tier.tts];
  return {
    whisper: tier.whisper,
    whisperResidentMb,
    tts: tier.tts,
    ttsResidentMb,
    llmResidentMb: tier.llmResidentMb,
    totalResidentMb: tier.llmResidentMb + whisperResidentMb + ttsResidentMb,
    residency:
      'LLM stays resident; Whisper transcribes, then generation runs, ' +
      'then TTS speaks sentence-by-sentence as tokens stream. Peaks are ' +
      'sequential, so the budget is the sum of residents, not of peaks.',
  };
}

/* ------------------------------------------------------------------ */
/* Benchmark receipt                                                   */
/* ------------------------------------------------------------------ */

export interface BenchmarkReceipt {
  device: { model: string; android: number; ramGb: number; soc: string };
  model: { name: string; paramsB: number; quant: string; contextTokens: number; threads: number; backend: 'cpu' | 'gpu' | 'npu' };
  /** Prompt-processing speed, tok/s. Optional: not every runner reports it. */
  ppTokS?: number;
  /** Token-generation speed, tok/s. */
  tgTokS: number;
  ttftMs: number;
  measuredAt: string;
  source: string;
}

export type BenchmarkVerdict = 'usable' | 'slow' | 'too-slow';

export function verdictFor(receipt: BenchmarkReceipt): { verdict: BenchmarkVerdict; reason: string } {
  const { tgTokS, ttftMs } = receipt;
  if (tgTokS >= 5 && ttftMs <= 2000)
    return { verdict: 'usable', reason: `${tgTokS} tok/s generation and ${ttftMs} ms TTFT keep a spoken reply feeling live.` };
  if (tgTokS >= 3 && ttftMs <= 4000)
    return { verdict: 'slow', reason: `${tgTokS} tok/s / ${ttftMs} ms TTFT works for short answers; step down quant or context for conversation.` };
  return { verdict: 'too-slow', reason: `${tgTokS} tok/s / ${ttftMs} ms TTFT is below the conversation floor; use a smaller tier.` };
}

/** The Dec 25 measured proof this slice is grounded in. */
export const PROOF_RECEIPT: BenchmarkReceipt = {
  device: { model: 'SM-G998U1', android: 35, ramGb: 10.1, soc: 'SM8350' },
  model: { name: 'Gemma 3 4B', paramsB: 4, quant: 'Q4', contextTokens: 2048, threads: 4, backend: 'cpu' },
  tgTokS: 6.26,
  ttftMs: 1351,
  measuredAt: '2026-12-25',
  source: 'on-device GGUF runner, CPU',
};

export function formatReceipt(receipt: BenchmarkReceipt): string {
  const { device: d, model: m } = receipt;
  const pp = receipt.ppTokS !== undefined ? ` PP ${receipt.ppTokS} tok/s ·` : '';
  const { verdict, reason } = verdictFor(receipt);
  return [
    `${d.model} · Android ${d.android} · ${d.ramGb} GB · ${d.soc}`,
    `${m.name} ${m.quant} · ctx ${m.contextTokens} · ${m.threads} threads · ${m.backend.toUpperCase()}`,
    `${pp} TG ${receipt.tgTokS} tok/s · TTFT ${receipt.ttftMs} ms`.trim(),
    `Verdict: ${verdict} — ${reason}`,
    `Measured ${receipt.measuredAt} (${receipt.source})`,
  ].join('\n');
}

/* ------------------------------------------------------------------ */
/* Escalation                                                          */
/* ------------------------------------------------------------------ */

export interface EscalationAdvice {
  action: 'keep' | 'step-down' | 'offer-step-up';
  detail: string;
  /** Automatic changes only ever lower load; step-ups need the user. */
  automatic: boolean;
}

export function escalationAdvice(receipt: BenchmarkReceipt, tier: PhoneTier): EscalationAdvice {
  const { verdict } = verdictFor(receipt);
  if (verdict === 'too-slow')
    return {
      action: 'step-down', automatic: true,
      detail: `Drop to the next tier below ${tier.id} (smaller model or Q4 at ctx ${Math.max(1024, tier.contextTokens / 2)}); re-benchmark before judging again.`,
    };
  if (verdict === 'slow')
    return {
      action: 'step-down', automatic: true,
      detail: `Keep ${tier.paramsB}B but halve context to ${Math.max(1024, tier.contextTokens / 2)} and re-measure; TTFT is usually prompt-bound.`,
    };
  if (receipt.tgTokS >= 8 && tier.contextTokens < 4096)
    return {
      action: 'offer-step-up', automatic: false,
      detail: 'Headroom measured at this tier. Offer a ctx 4096 trial on the same model (never auto-download a bigger one); the user taps to accept, then re-benchmark.',
    };
  return { action: 'keep', automatic: true, detail: `${tier.id} defaults match the measured receipt. Keep ${tier.paramsB}B ${tier.quant} at ctx ${tier.contextTokens}, ${tier.threads} threads.` };
}

/* ------------------------------------------------------------------ */
/* Local API server — design gate (off by default, loopback + token)   */
/* ------------------------------------------------------------------ */

export interface LocalApiConfig {
  enabled: boolean;
  bind: string;
  port: number;
  /** Bearer token from the OS credential store; never persisted in config files. */
  token?: string;
}

export const DEFAULT_LOCAL_API: LocalApiConfig = { enabled: false, bind: '127.0.0.1', port: 11435 };

const LOOPBACK = ['127.0.0.1', 'localhost', '::1', '[::1]'];

/** Returns every reason the config may not start; empty means it may. */
export function localApiBlockers(config: LocalApiConfig): string[] {
  if (!config.enabled) return ['disabled by default'];
  const blockers: string[] = [];
  if (!LOOPBACK.includes(config.bind)) blockers.push(`bind ${config.bind} is not loopback; LAN exposure is not supported`);
  if (!config.token || config.token.length < 32) blockers.push('a bearer token of at least 32 characters is required');
  if (!Number.isInteger(config.port) || config.port < 1024 || config.port > 65535)
    blockers.push(`port ${config.port} is outside 1024–65535`);
  return blockers;
}

/** Constant-time bearer check; the token itself is never logged or echoed. */
export function localApiAuthorized(authorizationHeader: string | undefined, config: LocalApiConfig): boolean {
  if (localApiBlockers(config).length > 0 || !authorizationHeader) return false;
  const presented = authorizationHeader.replace(/^Bearer\s+/i, '');
  const expected = config.token as string;
  if (presented.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= presented.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}
