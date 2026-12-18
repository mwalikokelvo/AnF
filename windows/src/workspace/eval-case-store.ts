// Bounded local store for eval evidence: draft decisions and explicit
// corrections, so the eval gate can be fed real cases instead of impressions.
//
// Privacy is the design, not a footnote. These records hold the user's real
// text, so: localStorage on this device only, at most 200 records, fields
// over 4,000 chars are not recorded at all (truncating an expected output
// would fake the check) — but never silently: text-free drop counters ride
// in the export, so "no records" can be told from "every draft was long".
// Credential-shaped text is dropped rather than kept mangled, by the gate's
// own credentialLike shapes AND the secret scanner: redactSecrets alone
// let api_key=..., password:..., Bearer ... and github_pat_... through, export happens only on the user's tap, delete-all is one tap
// beside it, nothing is synced, shipped, or committed, and every install
// starts empty. Recording never throws into the UI or delays a reply:
// losing one eval record is always better than breaking the draft or turn
// that produced it. Case/score logic lives once in
// shared/domain/eval-capture.mjs; this file only keeps records.
import { redactSecrets } from './security/secret-scanner';
// @ts-ignore plain ESM on purpose: the .learn CLI runs it with no build step
import { credentialLike, detectCorrection, normalizeText } from '../../../shared/domain/eval-capture.mjs';

export interface EvalRecord {
  kind: 'draft' | 'correction';
  at: string;
  [field: string]: string;
}

const KEY = 'anf-eval-records-v1';
const MAX_RECORDS = 200;
const MAX_CHARS = 4000;
const DROPS_KEY = 'anf-eval-drops-v1';

export interface EvalDrops { oversize: number; credentialShaped: number }

function readDrops(): EvalDrops {
  try {
    const parsed = JSON.parse(localStorage.getItem(DROPS_KEY) ?? '{}');
    return {
      oversize: Number.isFinite(parsed.oversize) ? parsed.oversize : 0,
      credentialShaped: Number.isFinite(parsed.credentialShaped) ? parsed.credentialShaped : 0,
    };
  } catch {
    return { oversize: 0, credentialShaped: 0 };
  }
}

function countDrop(kind: keyof EvalDrops): void {
  try {
    const drops = readDrops();
    drops[kind] += 1;
    localStorage.setItem(DROPS_KEY, JSON.stringify(drops)); // counts only, never the text
  } catch {
    // A lost counter never breaks the turn that produced it.
  }
}

function read(): EvalRecord[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((r) => r && (r.kind === 'draft' || r.kind === 'correction')) : [];
  } catch {
    return [];
  }
}

/** Clean one field, or null when it must not be recorded at all. */
function field(value: string): string | null {
  if (typeof value !== 'string' || !value) return null;
  if (value.length > MAX_CHARS) { countDrop('oversize'); return null; }
  if ((credentialLike as (v: string) => boolean)(value) || redactSecrets(value) !== value) {
    countDrop('credentialShaped');
    return null; // a secret shape: drop whole, never store mangled or redacted-in-place
  }
  return value;
}

function append(record: EvalRecord): boolean {
  try {
    const records = [...read(), record].slice(-MAX_RECORDS);
    localStorage.setItem(KEY, JSON.stringify(records));
    return true;
  } catch {
    return false; // full or unavailable storage loses evidence, never the user's work
  }
}

/** Accept / Keep-original: input, candidate and verdict in one place. */
export function recordDraftDecision(decision: 'accepted' | 'kept-original', original: string, proposed: string): boolean {
  try {
    const cleanOriginal = field(original);
    const cleanProposed = field(proposed);
    const same = (normalizeText as (v: string) => string)(cleanOriginal ?? '')
      === (normalizeText as (v: string) => string)(cleanProposed ?? '');
    if (!cleanOriginal || !cleanProposed || same) return false;
    return append({ kind: 'draft', decision, original: cleanOriginal, proposed: cleanProposed, at: new Date().toISOString() });
  } catch {
    return false; // recording never throws into the editor
  }
}

/**
 * An explicit correction ("that's wrong", "try again") against the previous
 * user/assistant pair. This is a draft record only: rejection supplies no
 * expected output, a model never invents one, and eval-capture refuses to
 * freeze it until the user or a rule says what should have happened.
 * Anything that is not an explicit correction records nothing.
 */
export function recordCorrection(correction: string, input: string, badOutput: string): boolean {
  try {
    const found = detectCorrection(correction) as { category: string } | null;
    if (!found) return false; // not a correction: nothing counted, nothing kept
    const cleanCorrection = field(correction);
    const cleanInput = field(input);
    const cleanBad = field(badOutput);
    if (!cleanCorrection || !cleanInput || !cleanBad) return false;
    return append({
      kind: 'correction', category: found.category, correction: cleanCorrection,
      input: cleanInput, badOutput: cleanBad, at: new Date().toISOString(),
    });
  } catch {
    return false; // recording never throws into the turn
  }
}

export function evalRecordCount(): number {
  return read().length;
}

/** Text-free drop counters: long or credential-shaped evidence is named. */
export function evalRecordDrops(): EvalDrops {
  return readDrops();
}

/** Export only on the user's tap; the file stays theirs and local. */
export function exportEvalRecordsJson(): string {
  return JSON.stringify({ exportedAt: new Date().toISOString(), dropped: readDrops(), records: read() }, null, 2);
}

export function deleteAllEvalRecords(): void {
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem(DROPS_KEY);
  } catch {
    // Nothing to delete if storage is unavailable.
  }
}
