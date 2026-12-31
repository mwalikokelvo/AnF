// Per-call cost/latency ledger: local-only arithmetic over rows the user
// pastes (JSON lines or CSV: model, tokens, latencyMs, costUsd). No
// energy claim is made — AnF cannot measure GPU energy from here.
export interface CallRow { model: string; tokens: number; latencyMs: number; costUsd: number; }
export interface CallSummary { rows: number; skipped: number; tokens: number; costUsd: number; avgLatencyMs: number; p95LatencyMs: number; byModel: { model: string; rows: number; tokens: number; costUsd: number }[]; }
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : null; };
export function parseCallRows(input: string): { rows: CallRow[]; skipped: number } {
  const rows: CallRow[] = []; let skipped = 0;
  for (const raw of input.slice(0, 500000).split(/\r?\n/)) {
    const line = raw.trim(); if (!line) continue;
    let model = 'unknown', tokens: number | null = null, latencyMs: number | null = null, costUsd: number | null = 0;
    if (line.startsWith('{')) {
      try {
        const o = JSON.parse(line) as Record<string, unknown>;
        model = String(o.model ?? 'unknown').slice(0, 80);
        tokens = num(o.tokens ?? o.totalTokens); latencyMs = num(o.latencyMs ?? o.latency_ms); costUsd = num(o.costUsd ?? o.cost_usd ?? 0);
      } catch { skipped++; continue; }
    } else {
      const parts = line.split(',').map((p) => p.trim());
      if (/^model$/i.test(parts[0])) continue;
      if (parts.length < 3) { skipped++; continue; }
      model = parts[0].slice(0, 80) || 'unknown'; tokens = num(parts[1]); latencyMs = num(parts[2]); costUsd = num(parts[3] ?? 0);
    }
    if (tokens === null || latencyMs === null || costUsd === null || rows.length >= 10000) { skipped++; continue; }
    rows.push({ model, tokens, latencyMs, costUsd });
  }
  return { rows, skipped };
}
export function summarizeCalls(rows: CallRow[], skipped = 0): CallSummary {
  const lat = rows.map((r) => r.latencyMs).sort((a, b) => a - b);
  const by = new Map<string, { model: string; rows: number; tokens: number; costUsd: number }>();
  for (const r of rows) {
    const m = by.get(r.model) ?? { model: r.model, rows: 0, tokens: 0, costUsd: 0 };
    m.rows++; m.tokens += r.tokens; m.costUsd += r.costUsd; by.set(r.model, m);
  }
  return {
    rows: rows.length, skipped,
    tokens: rows.reduce((a, r) => a + r.tokens, 0),
    costUsd: rows.reduce((a, r) => a + r.costUsd, 0),
    avgLatencyMs: rows.length ? Math.round(lat.reduce((a, b) => a + b, 0) / rows.length) : 0,
    p95LatencyMs: lat.length ? lat[Math.min(lat.length - 1, Math.floor(lat.length * 0.95))] : 0,
    byModel: [...by.values()].sort((a, b) => b.costUsd - a.costUsd),
  };
}
