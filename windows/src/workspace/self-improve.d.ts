// Plain-ESM domain cores imported by the self-improvement panel.
// They stay dependency-free .mjs so node tests run them with no build
// step; these declarations keep the panel typechecked without copying
// the cores into TypeScript.
declare module '*self-improve-loop.mjs' {
  export const LOOP_DEFAULT_ENABLED: boolean;
  export const SAFE_SETTING_KEYS: string[];
  export const MAX_QUEUE: number;
  export function normalizeKind(kind?: unknown): string;
  export function redactSecrets(text?: unknown): string;
  export function createLoopState(raw?: unknown): any;
  export function checkAction(action?: Record<string, unknown>): any;
  export function requestDisable(state: any, opts?: Record<string, unknown>): any;
  export function requestEnable(state: any, opts?: Record<string, unknown>): any;
  export function observe(state: any, signal?: Record<string, unknown>): any;
  export function runCycle(state: any, input?: Record<string, unknown>): any;
  export function rollback(state: any, seq: number, opts?: Record<string, unknown>): any;
  export function exportLedger(state: any): string;
}
declare module '*self-improvement.mjs' {
  export function digestCases(cases: unknown[]): string;
  export function evaluatePromotion(input: Record<string, unknown>): any;
}
