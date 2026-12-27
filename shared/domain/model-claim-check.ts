// Model claim check: before believing a "banned / free / beats everything"
// video, verify the model at the primary source and check it fits this
// machine. Pure functions over a snapshot the caller fetched (e.g. the
// Hugging Face model API); no network, no download, no weights here.

export interface ModelFile { name: string; sizeGb: number }
export interface ModelSnapshot {
  repoId: string;
  found: boolean;            // primary source returned the repo at all
  gated: boolean | 'manual'; // login / terms wall before files
  isPrivate: boolean;
  license: string | null;
  downloads: number | null;
  lastModified: string | null;
  files: ModelFile[];
}
export interface ClaimCheckInput {
  snapshot: ModelSnapshot;
  ramBudgetGb: number;       // RAM this model may use, not total RAM
  claim: string;             // what the video/post claimed, in plain words
  authorBenchmarkClaim?: string; // e.g. "exceeds base on all 7 benchmarks"
}
export interface QuantRung { name: string; sizeGb: number; fits: boolean }
export interface ClaimVerdict {
  availability: 'available' | 'gated' | 'private' | 'not-found';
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

export function checkModelClaim(input: ClaimCheckInput): ClaimVerdict {
  const s = input.snapshot;
  const availability = !s.found ? 'not-found'
    : s.isPrivate ? 'private'
    : s.gated ? 'gated' : 'available';
  const uncensoredLabel = UNCENSORED.test(s.repoId);
  const ladder = s.files
    .filter((f) => /\.gguf$/i.test(f.name) && !NOT_WEIGHTS.test(f.name))
    .sort((a, b) => a.sizeGb - b.sizeGb)
    .map((f) => ({
      name: f.name, sizeGb: f.sizeGb,
      fits: f.sizeGb + RUNTIME_RESERVE_GB <= input.ramBudgetGb,
    }));
  const smallestFitting = ladder.find((r) => r.fits) ?? null;

  const warnings: string[] = [];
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
    'Gated at the source: files need login/terms acceptance. A backup ' +
    'mirror listing is not a download; only trust a mirror file whose ' +
    'SHA-256 matches the primary source.');
  if (ladder.length && !smallestFitting) warnings.push(
    `Smallest real quant is ${ladder[0].sizeGb.toFixed(1)} GB; with the ` +
    `${RUNTIME_RESERVE_GB} GB runtime reserve it does not fit the ` +
    `${input.ramBudgetGb} GB budget. Downloading it would page or fail.`);

  const verdict = availability === 'not-found'
    ? `NOT FOUND at the primary source — claim "${input.claim}" cannot be verified; do not chase mirrors.`
    : availability === 'private'
    ? 'PRIVATE at the primary source — not downloadable; the claim does not hold for you.'
    : smallestFitting
    ? `${availability === 'gated' ? 'GATED but present' : 'AVAILABLE'}: smallest fitting quant ` +
      `${smallestFitting.name} (${smallestFitting.sizeGb.toFixed(1)} GB) fits the ${input.ramBudgetGb} GB budget.`
    : `${availability === 'gated' ? 'GATED but present' : 'AVAILABLE'} at the source, ` +
      `but no quant fits the ${input.ramBudgetGb} GB budget — not for this machine.`;

  return { availability, uncensoredLabel, license: s.license, ladder,
    smallestFitting, verdict, warnings };
}

const esc = (t: string) => t.replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export function renderClaimCheckCard(
  input: ClaimCheckInput, v: ClaimVerdict): string {
  const rows = v.ladder.slice(0, 8).map((r) =>
    `<tr><td>${esc(r.name)}</td><td>${r.sizeGb.toFixed(1)} GB</td>` +
    `<td>${r.fits ? 'fits' : 'too big'}</td></tr>`).join('');
  const warns = v.warnings.map((w) => `<li>${esc(w)}</li>`).join('');
  return `<section class="claim-check">
<h2>Model claim check</h2>
<p class="claim">Claim: ${esc(input.claim)}</p>
<p class="repo">${esc(input.snapshot.repoId)} · licence ${esc(v.license ?? 'unnamed')} · budget ${input.ramBudgetGb} GB</p>
<p class="verdict">${esc(v.verdict)}</p>
<table><thead><tr><th>Quant file</th><th>Size</th><th>Fit</th></tr></thead>
<tbody>${rows || '<tr><td colspan="3">No GGUF weight files listed</td></tr>'}</tbody></table>
${warns ? `<ul>${warns}</ul>` : ''}
</section>`;
}
