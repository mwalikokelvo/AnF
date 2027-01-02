// Variant Cut Desk — original AnF computation (patterns only from a
// Jan 2 study; no copied code or look).
//
// One cut, many variants: the user names factors (opening, size, ...)
// with their values, scene pieces with durations and the factors each
// piece actually depends on, and a brief of checkable lines. The desk
// expands the variant matrix, gives every distinct piece a stable
// hash key from only the factors it depends on (so unchanged pieces
// are shared, not redrawn), estimates frames drawn vs total frames,
// checks every brief line against every variant (first failure
// named), and lists contact-sheet moments to inspect before any
// render. Honest limit, shown in the panel: this computes and
// exports a plan; it does not render video pixels.

export interface CutFactor { name: string; values: string[] }
export interface CutPiece {
  name: string;
  seconds: number;
  /** Factor names this piece changes with; [] = same in every variant. */
  dependsOn: string[];
  /** Words shown/spoken in this piece, for quoted-words brief lines. */
  words: string;
}
export interface CutInput {
  brief: string[];
  factors: CutFactor[];
  pieces: CutPiece[];
  fps: number;
}
export interface BriefCheck {
  line: string;
  pass: boolean;
  /** Why it passed/failed, naming the actual value seen. */
  detail: string;
}
export interface CutVariant {
  id: string;
  label: string;
  choices: Record<string, string>;
  size: string | null;
  seconds: number;
  pieceKeys: string[];
  brief: BriefCheck[];
  firstFailure: string | null;
}
export interface DistinctPiece {
  key: string;
  piece: string;
  seconds: number;
  frames: number;
  dependsOn: string[];
  choices: Record<string, string>;
  usedBy: number;
  shared: boolean;
}
export interface ContactMoment {
  variant: string;
  piece: string;
  key: string;
  atSec: number;
  frame: number;
  why: string;
}
export interface CutPlan {
  signature: 'AnF';
  kind: 'variant-cut-plan';
  exportedAt: string;
  input: CutInput;
  variants: CutVariant[];
  distinctPieces: DistinctPiece[];
  frames: { fps: number; total: number; drawn: number; saved: number; savedPct: number };
  contactSheet: ContactMoment[];
  summary: string;
  limit: string;
}

export const MAX_VARIANTS = 256;
export const CUT_LIMIT =
  'Plan and estimate only: frames drawn assumes a renderer reuses a ' +
  'piece whose key is unchanged. This desk does not render video.';

const clean = (s: unknown, max = 300): string =>
  typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, max) : '';

/** Stable 64-bit-style hash (two FNV-1a passes) as 16 hex chars. */
export function stableHash(text: string): string {
  const pass = (seed: number): string => {
    let hash = seed >>> 0;
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash.toString(16).padStart(8, '0');
  };
  return pass(0x811c9dc5) + pass(0x1000193 ^ 0x811c9dc5);
}

/**
 * Cache key for one piece in one variant. Only the factors the piece
 * depends on enter the key, in sorted order, so key equality is
 * exactly "this piece is unchanged and can be reused".
 */
export function pieceKey(piece: CutPiece, choices: Record<string, string>): string {
  const relevant: Record<string, string> = {};
  for (const name of [...piece.dependsOn].sort()) relevant[name] = choices[name] ?? '';
  return stableHash(JSON.stringify({
    piece: piece.name, seconds: piece.seconds, words: piece.words, relevant,
  }));
}

/** "opening: bold, soft" per line. Errors are named, never dropped. */
export function parseFactors(text: string): { factors: CutFactor[]; errors: string[] } {
  const factors: CutFactor[] = [];
  const errors: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const at = line.indexOf(':');
    if (at < 1) { errors.push(`Factor line needs "name: value, value" — "${line}"`); continue; }
    const name = clean(line.slice(0, at), 60).toLowerCase();
    const values = [...new Set(line.slice(at + 1).split(',').map((v) => clean(v, 80)).filter(Boolean))];
    if (!name || !values.length) { errors.push(`Factor line has no values — "${line}"`); continue; }
    if (factors.some((f) => f.name === name)) { errors.push(`Factor "${name}" is listed twice`); continue; }
    factors.push({ name, values });
  }
  return { factors, errors };
}

/**
 * One piece per line: `name | seconds | depends-on (comma list or -) | "words"`.
 * The words field is optional; quotes around it are stripped.
 */
export function parsePieces(text: string): { pieces: CutPiece[]; errors: string[] } {
  const pieces: CutPiece[] = [];
  const errors: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const parts = line.split('|').map((p) => p.trim());
    const name = clean(parts[0], 80);
    const seconds = Number(parts[1]);
    if (!name || !Number.isFinite(seconds) || seconds <= 0 || seconds > 3600) {
      errors.push(`Piece line needs "name | seconds | depends | words" — "${line}"`);
      continue;
    }
    const depRaw = (parts[2] ?? '-').toLowerCase();
    const dependsOn = depRaw === '-' || depRaw === 'none' || depRaw === ''
      ? []
      : [...new Set(depRaw.split(',').map((d) => clean(d, 60)).filter(Boolean))];
    const words = clean((parts[3] ?? '').replace(/^["“]|["”]$/g, ''), 300);
    pieces.push({ name, seconds, dependsOn, words });
  }
  return { pieces, errors };
}

export function parseBrief(text: string): string[] {
  return text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 100);
}

export function sanitizeCutInput(raw: unknown): CutInput {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<CutInput>;
  const factors = Array.isArray(r.factors) ? r.factors.slice(0, 12).flatMap((f) => {
    const name = clean((f as CutFactor)?.name, 60).toLowerCase();
    const values = Array.isArray((f as CutFactor)?.values)
      ? [...new Set((f as CutFactor).values.map((v) => clean(v, 80)).filter(Boolean))].slice(0, 32)
      : [];
    return name && values.length ? [{ name, values }] : [];
  }) : [];
  const pieces = Array.isArray(r.pieces) ? r.pieces.slice(0, 200).flatMap((p) => {
    const name = clean((p as CutPiece)?.name, 80);
    const seconds = Number((p as CutPiece)?.seconds);
    if (!name || !Number.isFinite(seconds) || seconds <= 0) return [];
    return [{
      name, seconds: Math.min(3600, seconds),
      dependsOn: Array.isArray((p as CutPiece).dependsOn)
        ? [...new Set((p as CutPiece).dependsOn.map((d) => clean(d, 60).toLowerCase()).filter(Boolean))]
        : [],
      words: clean((p as CutPiece).words, 300),
    }];
  }) : [];
  const fps = Number(r.fps);
  return {
    brief: Array.isArray(r.brief) ? r.brief.map((l) => clean(l, 300)).filter(Boolean).slice(0, 100) : [],
    factors, pieces,
    fps: Number.isFinite(fps) ? Math.min(240, Math.max(1, Math.round(fps))) : 30,
  };
}

/** Cartesian product of factor values; refuses past the named cap. */
export function expandMatrix(factors: CutFactor[]): { rows: Record<string, string>[]; error: string | null } {
  let rows: Record<string, string>[] = [{}];
  for (const factor of factors) {
    if (rows.length * factor.values.length > MAX_VARIANTS)
      return { rows: [], error: `Variant matrix would pass ${MAX_VARIANTS} variants at factor "${factor.name}" — trim values first.` };
    rows = rows.flatMap((row) => factor.values.map((v) => ({ ...row, [factor.name]: v })));
  }
  return { rows, error: null };
}

const SIZE_RE = /\b(\d{2,5})\s*[x×]\s*(\d{2,5})\b/;

/**
 * Check one brief line against one variant. Checkable forms: a size
 * (1080x1920), a seconds bound (<= 15s, under 15 seconds, exactly
 * 12s, at least 5s), quoted words ("Save today"), or factor=value.
 * Anything else fails as uncheckable, named — never silently passed.
 */
export function checkBriefLine(
  line: string,
  variant: { choices: Record<string, string>; size: string | null; seconds: number },
  pieces: CutPiece[],
): BriefCheck {
  const fail = (detail: string): BriefCheck => ({ line, pass: false, detail });
  const pass = (detail: string): BriefCheck => ({ line, pass: true, detail });

  const quoted = line.match(/["“]([^"”]+)["”]/);
  if (quoted) {
    const wanted = quoted[1].trim().toLowerCase();
    const hit = pieces.find((p) => p.words.toLowerCase().includes(wanted));
    return hit
      ? pass(`words "${quoted[1].trim()}" are in piece "${hit.name}"`)
      : fail(`words "${quoted[1].trim()}" are in no piece`);
  }
  const size = line.match(SIZE_RE);
  if (size && /(size|1080|720|480|2160|portrait|landscape|square|vertical|horizontal|^\s*\d)/i.test(line)) {
    const wanted = `${size[1]}x${size[2]}`;
    return variant.size === wanted
      ? pass(`size is ${wanted}`)
      : fail(`size is ${variant.size ?? 'not set by any factor'}, brief wants ${wanted}`);
  }
  const secs = line.match(/(<=|>=|<|>|at most|at least|under|over|exactly|max|min)?\s*(\d+(?:\.\d+)?)\s*(s|sec|secs|second|seconds)\b/i);
  if (secs) {
    const op = (secs[1] ?? 'exactly').toLowerCase();
    const bound = Number(secs[2]);
    const actual = variant.seconds;
    const ok = op === '<=' || op === 'at most' || op === 'max' ? actual <= bound
      : op === '<' || op === 'under' ? actual < bound
      : op === '>=' || op === 'at least' || op === 'min' ? actual >= bound
      : op === '>' || op === 'over' ? actual > bound
      : actual === bound;
    return ok
      ? pass(`runs ${actual}s, brief allows ${op} ${bound}s`)
      : fail(`runs ${actual}s, brief wants ${op} ${bound}s`);
  }
  const eq = line.match(/^\s*([a-z][\w -]*?)\s*=\s*(.+?)\s*$/i);
  if (eq) {
    const name = eq[1].trim().toLowerCase();
    const wanted = eq[2].trim();
    if (!(name in variant.choices)) return fail(`no factor named "${name}" in this variant`);
    return variant.choices[name].toLowerCase() === wanted.toLowerCase()
      ? pass(`${name} is ${variant.choices[name]}`)
      : fail(`${name} is ${variant.choices[name]}, brief wants ${wanted}`);
  }
  return fail('uncheckable line — use a size (1080x1920), a seconds bound (<= 15s), quoted words, or factor=value');
}

export function buildCutPlan(input: CutInput, exportedAt: string): { plan: CutPlan | null; error: string | null } {
  const cleanInput = sanitizeCutInput(input);
  if (!cleanInput.pieces.length) return { plan: null, error: 'Add at least one scene piece (name | seconds | depends | words).' };
  const known = new Set(cleanInput.factors.map((f) => f.name));
  for (const piece of cleanInput.pieces)
    for (const dep of piece.dependsOn)
      if (!known.has(dep))
        return { plan: null, error: `Piece "${piece.name}" depends on "${dep}", which is not a factor.` };
  const { rows, error } = expandMatrix(cleanInput.factors);
  if (error) return { plan: null, error };

  const seconds = cleanInput.pieces.reduce((sum, p) => sum + p.seconds, 0);
  const distinct = new Map<string, DistinctPiece>();
  const contactSheet: ContactMoment[] = [];
  const seenMoment = new Set<string>();

  const variants: CutVariant[] = rows.map((choices, i) => {
    const label = Object.entries(choices).map(([k, v]) => `${k}=${v}`).join(', ') || 'single cut';
    const sizeRaw = choices.size ?? Object.values(choices).find((v) => SIZE_RE.test(v)) ?? null;
    const sizeMatch = sizeRaw?.match(SIZE_RE);
    const size = sizeMatch ? `${sizeMatch[1]}x${sizeMatch[2]}` : null;
    let at = 0;
    const pieceKeys = cleanInput.pieces.map((piece) => {
      const key = pieceKey(piece, choices);
      const existing = distinct.get(key);
      if (existing) existing.usedBy += 1;
      else {
        const relevant: Record<string, string> = {};
        for (const name of piece.dependsOn) relevant[name] = choices[name] ?? '';
        distinct.set(key, {
          key, piece: piece.name, seconds: piece.seconds,
          frames: Math.round(piece.seconds * cleanInput.fps),
          dependsOn: [...piece.dependsOn], choices: relevant, usedBy: 1, shared: false,
        });
      }
      if (!seenMoment.has(key)) {
        seenMoment.add(key);
        const mid = at + piece.seconds / 2;
        contactSheet.push({
          variant: label, piece: piece.name, key,
          atSec: Math.round(mid * 1000) / 1000,
          frame: Math.round(mid * cleanInput.fps),
          why: piece.dependsOn.length
            ? `first sight of this ${piece.name} (${piece.dependsOn.map((d) => `${d}=${choices[d]}`).join(', ')})`
            : `shared ${piece.name}, drawn once for every variant`,
        });
      }
      at += piece.seconds;
      return key;
    });
    const brief = cleanInput.brief.map((line) =>
      checkBriefLine(line, { choices, size, seconds }, cleanInput.pieces));
    const first = brief.find((b) => !b.pass);
    return {
      id: `v${i + 1}`, label, choices, size, seconds, pieceKeys, brief,
      firstFailure: first ? `${first.line} — ${first.detail}` : null,
    };
  });

  const distinctPieces = [...distinct.values()]
    .map((d) => ({ ...d, shared: d.usedBy > 1 }))
    .sort((a, b) => a.piece.localeCompare(b.piece) || a.key.localeCompare(b.key));
  const total = variants.length * Math.round(seconds * cleanInput.fps);
  const drawn = distinctPieces.reduce((sum, d) => sum + d.frames, 0);
  const passing = variants.filter((v) => !v.firstFailure).length;
  const shared = distinctPieces.filter((d) => d.shared).length;
  const plan: CutPlan = {
    signature: 'AnF', kind: 'variant-cut-plan', exportedAt, input: cleanInput,
    variants, distinctPieces,
    frames: {
      fps: cleanInput.fps, total, drawn, saved: total - drawn,
      savedPct: total ? Math.round(((total - drawn) / total) * 1000) / 10 : 0,
    },
    contactSheet,
    summary:
      `${variants.length} variant(s) from ${cleanInput.factors.length} factor(s); ` +
      `${distinctPieces.length} distinct piece(s) (${shared} shared, ${distinctPieces.length - shared} unique); ` +
      `${drawn} of ${total} frames to draw (${total ? Math.round(((total - drawn) / total) * 1000) / 10 : 0}% saved by reuse); ` +
      `brief passes on ${passing}/${variants.length} variant(s).`,
    limit: CUT_LIMIT,
  };
  return { plan, error: null };
}

/** Export receipt: byte count + stable hash of the exact JSON text. */
export function exportReceipt(json: string, filename: string): string {
  const bytes = new TextEncoder().encode(json).length;
  return `Exported ${filename} (${bytes} bytes, hash ${stableHash(json)}). ${CUT_LIMIT}`;
}
