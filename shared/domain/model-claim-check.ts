// Model claim check: before believing a "banned / free / beats everything"
// video, verify the model at the primary source and check it fits this
// machine. Pure functions over a snapshot the caller fetched (e.g. the
// Hugging Face model API); no network, no download, no weights here.

export interface ModelFile { name: string; sizeGb: number | null }
export interface ModelSnapshot {
  repoId: string;
  found: boolean | null;            // primary source returned the repo at all
  gated: boolean | 'manual' | null; // login / terms wall before files
  isPrivate: boolean | null;
  license: string | null;
  downloads: number | null;
  lastModified: string | null;
  files: ModelFile[];
}
export interface ClaimCheckInput {
  snapshot: ModelSnapshot;
  ramBudgetGb: number | null;       // RAM this model may use, not total RAM
  claim: string;             // what the video/post claimed, in plain words
  authorBenchmarkClaim?: string; // e.g. "exceeds base on all 7 benchmarks"
}
export interface QuantRung { name: string; sizeGb: number; fits: boolean }
export interface ClaimVerdict {
  availability: 'available' | 'gated' | 'private' | 'not-found' | 'unknown';
  uncensoredLabel: boolean;
  license: string | null;
  ladder: QuantRung[];       // real weight files only, smallest first
  smallestFitting: QuantRung | null;
  verdict: string;           // one plain line
  warnings: string[];
}

// Reserve for KV cache + runtime + the rest of the app beside the weights.
export const RUNTIME_RESERVE_GB = 1.5;

const UNCENSORED = /abliterat|uncensor|heretic|de-?censor/i;
// Vision towers and patches are not standalone chat weights.
const NOT_WEIGHTS = /mmproj|patch|imatrix|tokenizer/i;

const positiveFinite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;
// Standard GGUF shards are numbered starting at 00001, with the same
// five-digit total in every filename; the full path is part of the identity.
const SHARD = /^(.*)-(\d{5})-of-(\d{5})\.gguf$/i;
const SHARD_LIKE = /-\d+-of-\d+\.gguf$/i;

function quantFiles(files: ModelFile[], warnings: string[]): { name: string; sizeGb: number }[] {
  const singles = new Map<string, number | null>();
  const groups = new Map<string, { total: number; parts: Map<number, number>; invalid: boolean }>();
  for (const f of files) {
    if (!/\.gguf$/i.test(f.name) || NOT_WEIGHTS.test(f.name)) continue;
    const m = SHARD.exec(f.name);
    if (m) {
      const [, stem, partText, totalText] = m;
      const part = Number(partText), total = Number(totalText);
      const g = groups.get(stem) ?? { total, parts: new Map<number, number>(), invalid: false };
      groups.set(stem, g);
      if (!stem || total < 1 || part < 1 || part > total || total !== g.total ||
          g.parts.has(part) || !positiveFinite(f.sizeGb)) {
        g.invalid = true;
      } else {
        g.parts.set(part, f.sizeGb);
      }
    } else if (SHARD_LIKE.test(f.name)) {
      warnings.push(`Invalid GGUF shard numbering: ${f.name}; not assessed.`);
    } else {
      singles.set(f.name, singles.has(f.name) || !positiveFinite(f.sizeGb) ? null : f.sizeGb);
    }
  }
  const complete: { name: string; sizeGb: number }[] = [];
  for (const [name, sizeGb] of singles) {
    if (sizeGb === null) warnings.push(`Duplicate or unknown file size: ${name}; not assessed.`);
    else complete.push({ name, sizeGb });
  }
  for (const [stem, g] of groups) {
    const sizeGb = [...g.parts.values()].reduce((sum, n) => sum + n, 0);
    if (g.invalid || g.parts.size !== g.total || !positiveFinite(sizeGb)) {
      warnings.push(`Incomplete, conflicting or unknown GGUF shards: ${stem}; not assessed.`);
    } else {
      complete.push({ name: `${stem} (${g.total}/${g.total} shards)`, sizeGb });
    }
  }
  return complete.sort((a, b) => a.sizeGb - b.sizeGb);
}

function availabilityOf(s: ModelSnapshot): ClaimVerdict['availability'] {
  if (s.found === false) return 'not-found';
  if (s.found !== true) return 'unknown';
  if (s.isPrivate === true) return 'private';
  if (s.isPrivate !== false) return 'unknown';
  if (s.gated === true || s.gated === 'manual') return 'gated';
  return s.gated === false ? 'available' : 'unknown';
}

export function checkModelClaim(input: ClaimCheckInput): ClaimVerdict {
  const s = input.snapshot;
  const availability = availabilityOf(s);
  const uncensoredLabel = UNCENSORED.test(s.repoId);
  const warnings: string[] = [];
  const budget = positiveFinite(input.ramBudgetGb) ? input.ramBudgetGb : null;
  const ladder = quantFiles(s.files, warnings).map((f) => ({
    ...f, fits: availability === 'available' && budget !== null && f.sizeGb + RUNTIME_RESERVE_GB <= budget,
  }));
  const smallestFitting = ladder.find((r) => r.fits) ?? null;

  if (uncensoredLabel) warnings.push(
    'Refusal-removed build (abliterated/uncensored label): most refusals are ' +
    'removed from the weights, some quality can go with them, and nothing ' +
    'is guaranteed. Never bundle or ship it; local research use only, ' +
    'with your own safety layer if anyone else can reach it.');
  if (!s.license) warnings.push(
    'No licence named at the source: do not download or redistribute ' +
    'until the licence is read on the model card.');
  if (input.authorBenchmarkClaim) warnings.push(
    `Benchmark claim "${input.authorBenchmarkClaim}" is the author's own ` +
    'number until an independent run reproduces it — treat as unverified.');
  if (availability === 'gated') warnings.push(
    'Gated at the source: files need login/terms acceptance. This check has not ' +
    'verified SHA-256 or download eligibility; follow the primary source terms.');
  if (budget === null) warnings.push('RAM budget unknown; no fit assessed.');
  if (!ladder.length) warnings.push('No complete GGUF weight set with known sizes; no fit assessed.');
  if (availability === 'available' && budget !== null && ladder.length && !smallestFitting) warnings.push(
    `Smallest complete quant is ${ladder[0].sizeGb.toFixed(1)} GB; with the ` +
    `${RUNTIME_RESERVE_GB} GB runtime reserve it does not fit the ` +
    `${budget} GB budget.`);

  const verdict = availability === 'not-found'
    ? `NOT FOUND in the snapshot — claim "${input.claim}" cannot be verified; do not chase mirrors.`
    : availability === 'private'
    ? 'PRIVATE in the snapshot — not assessable for download.'
    : availability === 'gated'
    ? 'GATED in the snapshot — download eligibility and fit not assessed.'
    : availability === 'unknown'
    ? 'Availability unknown in the snapshot — no fit assessed.'
    : budget === null || !ladder.length
    ? 'AVAILABLE in the snapshot, but fit is unknown.'
    : smallestFitting
    ? `AVAILABLE in the snapshot: smallest fitting quant by supplied size estimate ` +
      `${smallestFitting.name} (${smallestFitting.sizeGb.toFixed(1)} GB) fits the ${budget} GB budget.`
    : `AVAILABLE in the snapshot, but no quant fits the ${budget} GB budget by the size estimate.`;

  return { availability, uncensoredLabel, license: s.license, ladder,
    smallestFitting, verdict, warnings };
}

// The desktop checker accepts a small, explicitly provided public metadata
// object. Never fetch, save, or echo raw pasted input. Unexpected fields
// (including authentication fields) are rejected rather than retained.
export const MAX_SNAPSHOT_CHARS = 128_000;
const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const keysAllowed = (value: Record<string, unknown>, keys: string[]) =>
  Object.keys(value).every(k => keys.includes(k));
const nullableBoolean = (value: unknown): value is boolean | null | undefined =>
  value === undefined || value === null || typeof value === 'boolean';
const smallText = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= max && !/[\x00-\x1f\x7f]/.test(value);
export function parseSuppliedModelSnapshot(raw: string): ModelSnapshot {
  const invalid = () => new Error('Provide only the public snapshot fields and file names/sizes shown in the example.');
  if (!raw.trim() || raw.length > MAX_SNAPSHOT_CHARS) throw invalid();
  let value: unknown;
  try { value = JSON.parse(raw); } catch { throw invalid(); }
  if (!record(value) || !keysAllowed(value, ['repoId', 'found', 'gated', 'isPrivate', 'license', 'downloads', 'lastModified', 'files']) ||
      !smallText(value.repoId, 200) || !/^[\w.-]+\/[\w.-]+$/.test(value.repoId) ||
      !nullableBoolean(value.found) || !nullableBoolean(value.isPrivate) ||
      !(nullableBoolean(value.gated) || value.gated === 'manual') ||
      !(value.license == null || smallText(value.license, 120)) ||
      !(value.lastModified == null || smallText(value.lastModified, 64)) ||
      !(value.downloads == null || (typeof value.downloads === 'number' && Number.isSafeInteger(value.downloads) && value.downloads >= 0)) ||
      !Array.isArray(value.files) || value.files.length > 1000) throw invalid();
  const files = value.files.map((f): ModelFile => {
    if (!record(f) || !keysAllowed(f, ['name', 'sizeGb']) || !smallText(f.name, 500) ||
        !(f.sizeGb == null || typeof f.sizeGb === 'number')) throw invalid();
    return { name: f.name, sizeGb: positiveFinite(f.sizeGb) ? f.sizeGb : null };
  });
  return { repoId: value.repoId, found: value.found ?? null, gated: value.gated ?? null,
    isPrivate: value.isPrivate ?? null, license: typeof value.license === 'string' ? value.license : null,
    downloads: typeof value.downloads === 'number' ? value.downloads : null,
    lastModified: typeof value.lastModified === 'string' ? value.lastModified : null, files };
}

const esc = (t: string) => t.replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export function renderClaimCheckCard(
  input: ClaimCheckInput, v: ClaimVerdict): string {
  const known = positiveFinite(input.ramBudgetGb) && v.availability === 'available';
  const rows = v.ladder.slice(0, 8).map((r) =>
    `<tr><td>${esc(r.name)}</td><td>${r.sizeGb.toFixed(1)} GB</td>` +
    `<td>${!known ? 'not assessed' : r.fits ? 'fits by estimate' : 'too big'}</td></tr>`).join('');
  const warns = v.warnings.map((w) => `<li>${esc(w)}</li>`).join('');
  return `<section class="claim-check">
<h2>Model claim check</h2>
<p class="claim">Claim: ${esc(input.claim)}</p>
<p class="repo">${esc(input.snapshot.repoId)} · licence ${esc(v.license ?? 'unnamed')} · budget ${positiveFinite(input.ramBudgetGb) ? input.ramBudgetGb + ' GB' : 'unknown'}</p>
<p class="verdict">${esc(v.verdict)}</p>
<table><thead><tr><th>Complete quant</th><th>Size</th><th>Fit</th></tr></thead>
<tbody>${rows || '<tr><td colspan="3">No complete GGUF weight sets with known sizes</td></tr>'}</tbody></table>
${warns ? `<ul>${warns}</ul>` : ''}
</section>`;
}
