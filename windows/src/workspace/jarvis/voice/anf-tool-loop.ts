/**
 * The bounded tool-result loop (Dec 17, 2026): the one thing AnF's agent
 * could not do. Until now a model turn was one call, the tools ran, and the
 * joined results were spoken — the model never saw what a tool found, so
 * "search my notes and summarise what you find" could not work in one
 * request.
 *
 * The shape is stolen as a pattern, not a dependency (no agent framework in
 * a TypeScript + Rust app on an 8 GB laptop): a hard budget, a typed exit
 * verdict, and an honest unresolved list instead of silent success.
 *
 * The brakes, all in code and none of them the model's to waive:
 *
 * - at most 3 tool rounds, then one tools-off final answer;
 * - data tools only (`isLoopDataTool`): an action, clear, clipboard or
 *   mixed-mode tool the model asks for mid-loop is refused by name and
 *   lands in `unresolved`, so tool data — the new injection surface — can
 *   never steer AnF into acting;
 * - a repeat fingerprint stops the loop instead of running the same call
 *   again (the classic small-model spin);
 * - a wall-clock cap checked between calls, and the user's Stop
 *   (generation change) checked before every round and model call;
 * - tool data arrives redacted, capped and labelled as data
 *   (`anf-action-guard.ts`), with a total budget across the loop.
 *
 * Cost, stated plainly: every extra round is another local-model call, and
 * on the user's 8 GB machine a routine call has measured from under a
 * minute to several minutes under load. That is why the caller only opens
 * this loop for a synthesis request (`wantsAnFToolLoop`) whose first calls
 * are all data tools — ordinary commands and lookups keep the existing
 * fast path and pay nothing. Device latency of the loop itself is
 * UNVERIFIED; the traces (`run_id` spans in the AnF log) exist so it can be
 * measured on the real machine instead of guessed.
 */
import {
  isLoopDataTool, anfCallFingerprint, anfToolResultForModel,
  ANF_TOOL_DATA_NOTE, ANF_TOOL_DATA_TOTAL_CAP,
} from './anf-action-guard';

export interface AnFLoopCall {
  name: string;
  arguments: Record<string, unknown>;
}

export interface AnFLoopToolResult {
  actionName: string;
  speechReply: string;
  handled?: boolean;
  status?: string;
  verified?: boolean;
}

export interface AnFLoopModelReply {
  text?: string;
  tool_calls?: AnFLoopCall[];
}

/** How the loop ended. Never a bare success: the trace and tests read this. */
export type AnFLoopVerdict =
  | 'answered'        // the model answered from the data, no more tools
  | 'exhausted'       // round budget reached; tools-off final answer
  | 'repeat-stopped'  // the model asked for a call it had already made
  | 'blocked'         // only non-data tools were asked for; none ran
  | 'time-capped'     // wall clock ran out between calls
  | 'cancelled'       // the user stopped it / a newer request took over
  | 'model-failed';   // a model call failed or came back empty

export interface AnFLoopResult {
  /** What to speak. On every failure this is the real tool results, not an apology with the data thrown away. */
  text: string;
  verdict: AnFLoopVerdict;
  rounds: number;
  modelCalls: number;
  toolNames: string[];
  results: AnFLoopToolResult[];
  /** Named, never silent: refused tools, repeats, the budget, the failure. */
  unresolved: string[];
  /** Deterministic trajectory receipt/eval, computed in code on every exit. */
  receipt: AnFLoopReceipt;
}

/**
 * The evaluator the loop was missing (Dec 31, 2026; evaluator-optimizer
 * pattern, original code): a receipt scored in code, never by the model
 * grading itself. `grounded` is narrow and honest — every number in the
 * final answer must appear in a tool result (or be a stated trajectory
 * count); an invented number is named in `ungroundedNumbers`, not silently
 * spoken as fact. It does not prove the prose is true, only that its
 * numbers came from the tools. Cost is the real proxy on a local model:
 * model calls + tool-data characters fed back at every invocation.
 */
export interface AnFLoopReceipt {
  verdict: AnFLoopVerdict;
  rounds: number;
  modelCalls: number;
  toolDataChars: number;
  answerChars: number;
  steps: { tool: string; ok: boolean }[];
  grounded: boolean;
  ungroundedNumbers: string[];
  /** 100 = answered, grounded, nothing unresolved; deductions are named above. */
  score: number;
}

// Sign is part of the number: a tool result of -5 does not ground an answer
// claiming 5. The lookbehind keeps ranges (3-5) from reading as negatives.
const numbersIn = (text: string): string[] =>
  [...text.replace(/\u2212/g, '-').matchAll(/(?<![\d.,])-?\d[\d,]*(?:\.\d+)?/g)]
    .map((m) => m[0].replace(/,/g, ''));

export function evaluateAnFLoopTrajectory(input: {
  verdict: AnFLoopVerdict;
  rounds: number;
  modelCalls: number;
  text: string;
  results: AnFLoopToolResult[];
  unresolved: string[];
  toolDataChars: number;
}): AnFLoopReceipt {
  const toolNumbers = new Set(input.results.flatMap((r) => numbersIn(r.speechReply)));
  // Trajectory counts are exempt ONLY as count statements ("3 rounds",
  // "rounds: 3"), never as a bare number anywhere in the answer: with one
  // tool, a bare 1 or 2 must still come from a tool result.
  const counts = new Set([input.rounds, input.modelCalls, input.results.length, input.results.length + 1].map(String));
  const countStated = new Set<string>();
  for (const m of input.text.matchAll(/(?<![\d.,])(\d[\d,]*)\s*(?:rounds?|tools?|results?|calls?|steps?)\b|\b(?:rounds?|tools?|results?|calls?|steps?)\s*[:=]?\s*(\d[\d,]*)/gi)) {
    const n = (m[1] ?? m[2]).replace(/,/g, '');
    if (counts.has(n)) countStated.add(n);
  }
  const ungroundedNumbers = [...new Set(numbersIn(input.text))]
    .filter((n) => !toolNumbers.has(n) && !countStated.has(n));
  const grounded = ungroundedNumbers.length === 0;
  let score = 100;
  if (input.verdict !== 'answered') score -= 30;
  if (!grounded) score -= Math.min(40, ungroundedNumbers.length * 20);
  score -= Math.min(30, input.unresolved.length * 10);
  if (!input.text.trim()) score = Math.min(score, 10);
  return {
    verdict: input.verdict,
    rounds: input.rounds,
    modelCalls: input.modelCalls,
    toolDataChars: input.toolDataChars,
    answerChars: input.text.length,
    steps: input.results.map((r) => ({ tool: r.actionName, ok: r.status !== 'failure' && r.handled !== false })),
    grounded,
    ungroundedNumbers,
    score: Math.max(0, score),
  };
}

export interface AnFLoopOptions {
  firstCalls: AnFLoopCall[];
  execute: (call: AnFLoopCall) => Promise<AnFLoopToolResult>;
  /** One local-model call. `toolsOff` must really send no tools. */
  ask: (input: { toolData: string; toolsOff: boolean; step: number }) => Promise<AnFLoopModelReply | string>;
  maxRounds?: number;
  wallClockMs?: number;
  now?: () => number;
  isCancelled?: () => boolean;
  /** A tool round is about to run: its number and the real budget, for the HUD. */
  onRound?: (round: number, maxRounds: number) => void;
}

export const ANF_LOOP_MAX_ROUNDS = 3;
/**
 * Between calls, not inside one: a single local call is stopped by the
 * user's Stop, which already cancels the model. Three minutes of loop on
 * top of the first call is the most a spoken request may quietly spend.
 */
export const ANF_LOOP_WALL_CLOCK_MS = 180_000;

export async function runAnFToolLoop(options: AnFLoopOptions): Promise<AnFLoopResult> {
  const maxRounds = Math.max(1, Math.min(ANF_LOOP_MAX_ROUNDS, options.maxRounds ?? ANF_LOOP_MAX_ROUNDS));
  const wallClockMs = options.wallClockMs ?? ANF_LOOP_WALL_CLOCK_MS;
  const now = options.now ?? Date.now;
  const started = now();
  const seen = new Set<string>();
  const results: AnFLoopToolResult[] = [];
  const unresolved: string[] = [];
  const dataBlocks: string[] = [];
  let rounds = 0;
  let modelCalls = 0;
  // Tool-data characters actually fed to the model, counted at EVERY
  // invocation: later rounds re-send earlier blocks, so summing the stored
  // blocks once would understate the real cost proxy.
  let toolDataCharsFed = 0;
  let pending = options.firstCalls;

  const toolText = () => results.map((r) => r.speechReply).filter(Boolean).join(' ').trim();
  const done = (verdict: AnFLoopVerdict, text = toolText()): AnFLoopResult => {
    const receipt = evaluateAnFLoopTrajectory({
      verdict, rounds, modelCalls, text, results, unresolved,
      toolDataChars: toolDataCharsFed,
    });
    if (!receipt.grounded) {
      unresolved.push(`answer numbers not in any tool result: ${receipt.ungroundedNumbers.join(', ')}`);
    }
    return {
      text, verdict, rounds, modelCalls,
      toolNames: results.map((r) => r.actionName), results, unresolved, receipt,
    };
  };
  const outOfTime = () => now() - started > wallClockMs;
  const toolData = () => {
    const joined = `${ANF_TOOL_DATA_NOTE}\n\n${dataBlocks.join('\n\n')}`;
    return joined.length <= ANF_TOOL_DATA_TOTAL_CAP
      ? joined
      : `${joined.slice(0, ANF_TOOL_DATA_TOTAL_CAP).trimEnd()}\n[later tool data truncated to the loop budget]`;
  };

  /** The tools-off final answer, or the real results when the model cannot give one. */
  const finalAnswer = async (verdict: AnFLoopVerdict): Promise<AnFLoopResult> => {
    if (options.isCancelled?.()) return done('cancelled', '');
    if (outOfTime()) {
      unresolved.push('wall-clock cap reached before the final answer');
      return done('time-capped');
    }
    try {
      modelCalls += 1;
      const fed = toolData(); toolDataCharsFed += fed.length;
      const reply = await options.ask({ toolData: fed, toolsOff: true, step: rounds + 1 });
      if (options.isCancelled?.()) return done('cancelled', '');
      const text = (typeof reply === 'string' ? reply : reply.text ?? '').trim();
      // A small model may still emit a tool call with no tools offered.
      // It is named and never run.
      const stray = typeof reply === 'string' ? [] : reply.tool_calls ?? [];
      for (const call of stray) unresolved.push(`${call.name}: asked for after tools were turned off, not run`);
      return done(verdict, text || toolText());
    } catch (err) {
      unresolved.push(`final model call failed: ${err instanceof Error ? err.message : String(err)}`);
      return done('model-failed');
    }
  };

  while (pending.length > 0) {
    if (options.isCancelled?.()) return done('cancelled', '');
    if (rounds >= maxRounds) {
      for (const call of pending) unresolved.push(`${call.name}: tool budget of ${maxRounds} rounds reached, not run`);
      return finalAnswer('exhausted');
    }
    const runnable: AnFLoopCall[] = [];
    let repeats = 0;
    let blocked = 0;
    for (const call of pending) {
      if (!isLoopDataTool(call.name)) {
        blocked += 1;
        unresolved.push(`${call.name}: not a data tool, never run inside the loop`);
        continue;
      }
      const fingerprint = anfCallFingerprint(call.name, call.arguments);
      if (seen.has(fingerprint)) {
        repeats += 1;
        unresolved.push(`${call.name}: same call repeated, stopped instead of spinning`);
        continue;
      }
      seen.add(fingerprint);
      runnable.push(call);
    }
    if (runnable.length === 0) {
      // Nothing new may run. With data in hand the user still gets an
      // answer from it; with none, there is nothing honest to summarise.
      if (results.length === 0) return done(blocked > 0 && repeats === 0 ? 'blocked' : 'repeat-stopped', '');
      return finalAnswer(repeats > 0 ? 'repeat-stopped' : 'blocked');
    }
    if (outOfTime()) {
      unresolved.push('wall-clock cap reached before the next tool round');
      return done('time-capped');
    }

    options.onRound?.(rounds + 1, maxRounds);
    for (const call of runnable) {
      if (options.isCancelled?.()) return done('cancelled', '');
      const result = await options.execute(call);
      results.push(result);
      dataBlocks.push(anfToolResultForModel(call.name, result.speechReply || '(no result)'));
    }
    rounds += 1;

    if (options.isCancelled?.()) return done('cancelled', '');
    if (rounds >= maxRounds) {
      unresolved.push(`tool budget of ${maxRounds} rounds reached`);
      return finalAnswer('exhausted');
    }
    if (outOfTime()) {
      unresolved.push('wall-clock cap reached after a tool round');
      return done('time-capped');
    }
    let reply: AnFLoopModelReply | string;
    try {
      modelCalls += 1;
      const fed = toolData(); toolDataCharsFed += fed.length;
      reply = await options.ask({ toolData: fed, toolsOff: false, step: rounds + 1 });
    } catch (err) {
      unresolved.push(`model call failed: ${err instanceof Error ? err.message : String(err)}`);
      return done('model-failed');
    }
    if (options.isCancelled?.()) return done('cancelled', '');
    const calls = typeof reply === 'string' ? [] : reply.tool_calls ?? [];
    if (calls.length === 0) {
      const text = (typeof reply === 'string' ? reply : reply.text ?? '').trim();
      if (!text) {
        unresolved.push('the model returned neither an answer nor a tool call');
        return done('model-failed');
      }
      return done('answered', text);
    }
    pending = calls;
  }
  return done('blocked', '');
}
