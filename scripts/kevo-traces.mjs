#!/usr/bin/env node
// Read Kevo's run traces out of the existing log, with no build step:
//
//   node scripts/kevo-traces.mjs <kevo-log.jsonl> [runs]
//
// One `run_id` per model request joins what used to be three unjoined logs:
// `trace` spans for each model call (attempt, tools offered, milliseconds),
// each tool (name, risk class, status, milliseconds) and the verdict that
// ended the run. Spans never carry the question, tool arguments or tool
// results — timings and names only — so this file is safe to paste into a
// pull request when a latency claim needs evidence. It reads one file and
// writes nothing.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Group JSONL trace spans by run, newest last. Non-trace lines are ignored. */
export function summarizeKevoTraces(lines, limit = 20) {
  const runs = new Map();
  for (const line of lines) {
    let entry;
    try { entry = JSON.parse(line); } catch { continue; }
    if (entry?.event !== 'trace' || typeof entry.run_id !== 'string') continue;
    const run = runs.get(entry.run_id) ?? { run_id: entry.run_id, spans: [], verdict: undefined };
    run.spans.push(entry);
    if (entry.span === 'verdict') run.verdict = entry.verdict;
    runs.set(entry.run_id, run);
  }
  return [...runs.values()].slice(-limit).map((run) => {
    const timed = run.spans.filter((s) => typeof s.ms === 'number');
    const slowest = timed.reduce((a, b) => (b.ms > (a?.ms ?? -1) ? b : a), undefined);
    return {
      run_id: run.run_id,
      verdict: run.verdict ?? 'unfinished',
      modelCalls: run.spans.filter((s) => s.span === 'model').length,
      tools: run.spans.filter((s) => s.span === 'tool').map((s) => s.tool),
      totalMs: timed.reduce((sum, s) => sum + s.ms, 0),
      slowest: slowest ? { span: slowest.span, tool: slowest.tool, ms: slowest.ms } : undefined,
      spans: run.spans,
    };
  });
}

// Name check too: the test runner bundles this file into a test, where
// import.meta.url is the test itself and the CLI must stay quiet.
if (process.argv[1]?.endsWith('kevo-traces.mjs') && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [file, limit] = process.argv.slice(2);
  if (!file) {
    console.error('usage: node scripts/kevo-traces.mjs <kevo-log.jsonl> [runs]');
    process.exit(2);
  }
  const runs = summarizeKevoTraces(readFileSync(file, 'utf8').split('\n'), Number(limit) || 20);
  for (const run of runs) {
    const slowest = run.slowest ? ` slowest=${run.slowest.tool ?? run.slowest.span}:${run.slowest.ms}ms` : '';
    console.log(`${run.run_id} verdict=${run.verdict} model=${run.modelCalls} tools=${run.tools.join(',') || '-'} total=${run.totalMs}ms${slowest}`);
  }
  if (runs.length === 0) console.log('No trace spans in that log yet.');
}
