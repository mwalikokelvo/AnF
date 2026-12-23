/**
 * Writing integrity check — sentence-level evidence for your own draft.
 *
 * This is NOT an AI detector and never gives an authorship verdict.
 * Detectors are not proof: they misjudge plain, formal, and
 * second-language writing, and most are trained mostly on English.
 * This check only points at sentences you can inspect yourself:
 * claims with no citation nearby, long quotes with no source, vague
 * wording, phrases repeated from your own notes, and references
 * whose identifier format needs checking. Every flag carries its
 * evidence and a confidence word; a flag is a prompt to look, not
 * a finding. Everything runs locally; nothing is sent anywhere,
 * and there is no rewrite-to-evade path by design.
 */

export type IntegrityKind =
  | 'uncited-claim'
  | 'uncited-quote'
  | 'vague-claim'
  | 'repeated-phrase'
  | 'reference-format';

export interface IntegrityFlag {
  kind: IntegrityKind;
  /** 1-based sentence number in the draft, or 0 for reference lines. */
  sentence: number;
  /** The exact sentence (or reference) the flag is about. */
  evidence: string;
  /** Why it was flagged, in plain words. */
  reason: string;
  /** How sure the pattern match is — never a probability of wrongdoing. */
  confidence: 'low' | 'medium';
}

export interface IntegrityReport {
  sentences: string[];
  flags: IntegrityFlag[];
  /** Identifier-shaped references that at least parse correctly. */
  referencesOk: string[];
  limits: string;
}

export const INTEGRITY_LIMITS =
  'Not proof of anything. This is a local pattern check with English cues only: ' +
  'it cannot tell who wrote a sentence, cannot verify that a source exists, ' +
  'and will miss problems written in other languages or other styles. ' +
  'Treat every flag as "look here", never as a verdict.';

const CITATION =
  /(\([A-Z][A-Za-z'’.-]+(?:\s+(?:&|and)\s+[A-Z][A-Za-z'’.-]+)?,?\s*(?:19|20)\d{2}[a-z]?\)|\[\d{1,3}\]|doi:\s*10\.\d{4,9}\/\S+|https?:\/\/\S+|arXiv:\d{4}\.\d{4,5}|\(p{1,2}\.\s*\d+\))/i;
const FACT_CUE =
  /(\b\d+(?:\.\d+)?\s?%|\bstud(?:y|ies)\s+(?:show|found|suggest)|\bresearch\s+(?:shows|finds|suggests)|\baccording to\b|\bstatistics\b|\bsurvey\b|\bproved?\b|\bproven\b|\bincreased by\b|\bdecreased by\b)/i;
const VAGUE =
  /\b(many|often|very|really|things|stuff|everyone|everybody|nobody|always|never|all people|in general|somehow|various|numerous)\b/i;
const QUOTE = /[“"]([^“”"]{40,})[”"]/;

export function splitSentences(text: string): string[] {
  return String(text || '')
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+(?=[A-Z0-9“"'(])/)
    .map((s) => s.trim())
    .filter(Boolean);
}

const words = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9\s']/g, ' ').split(/\s+/).filter(Boolean);

/** Index note phrases once per draft, not once per sentence. */
function sharedNoteRuns(notes: string): Set<string> {
  const bw = new Set<string>();
  const arr = words(notes);
  for (let n = 6; n <= 12; n++)
    for (let i = 0; i + n <= arr.length; i++) bw.add(arr.slice(i, i + n).join(' '));
  return bw;
}

function longestIndexedRun(aw: string[], bw: Set<string>): string {
  let best = '';
  for (let n = Math.min(12, aw.length); n >= 6; n--) {
    for (let i = 0; i + n <= aw.length; i++) {
      const gram = aw.slice(i, i + n).join(' ');
      if (bw.has(gram) && gram.length > best.length) best = gram;
    }
    if (best) break;
  }
  return best;
}

/** Longest run of consecutive words shared between two texts. */
export function longestSharedRun(a: string, b: string): string {
  const aw = words(a);
  return aw.length < 6 ? '' : longestIndexedRun(aw, sharedNoteRuns(b));
}

const DOI_OK = /^10\.\d{4,9}\/[^\s]+$/;
const ARXIV_OK = /^\d{4}\.\d{4,5}(v\d+)?$/;

/** Format-check identifier-shaped references. Shape only — existence
 *  cannot be checked locally and this never claims it was. */
export function checkReference(raw: string): { ok: boolean; reason: string; unsupported?: boolean } {
  const ref = String(raw || '').trim();
  if (!ref) return { ok: false, reason: 'Empty reference.' };
  // Find every explicit label/link independently, so an earlier valid ID
  // cannot mask a malformed later one. These are shape checks only.
  const labels = [...ref.matchAll(/(?:\bdoi:\s*(?:(?:https?:\/\/)?(?:dx\.)?doi\.org\/)?|(?:https?:\/\/)?(?:dx\.)?doi\.org\/|\barXiv:\s*(?:(?:https?:\/\/)?arxiv\.org\/(?:abs|pdf)\/)?|(?:https?:\/\/)?arxiv\.org\/(?:abs|pdf)\/)/gi)];
  const identifiers = labels.map((label, i) => {
    const tail = ref.slice(label.index! + label[0].length, labels[i + 1]?.index ?? ref.length);
    const id = (tail.trim().match(/^\S+/)?.[0] ?? '').replace(/[.,;)\]]+$/, '');
    return { doi: /doi/i.test(label[0]), id };
  });
  const bareDoi = ref.match(/^(10\.\S+)/);
  if (bareDoi) identifiers.unshift({ doi: true, id: bareDoi[1].replace(/[.,;)\]]+$/, '') });
  let legacy = false;
  for (const identifier of identifiers) {
    if (identifier.doi) {
      if (!DOI_OK.test(identifier.id))
        return { ok: false, reason: 'An explicit DOI does not match the expected identifier shape. Check the reference against the source.' };
      continue;
    }
    const id = identifier.id.replace(/\.pdf$/i, '');
    // Older archive/category IDs are not graded by the modern format rule.
    if (/^[a-z-]+(?:\.[A-Z]{2})?\/\d{7}(?:v\d+)?$/i.test(id)) {
      legacy = true;
      continue;
    }
    if (!ARXIV_OK.test(id))
      return { ok: false, reason: 'An explicit arXiv ID does not match the modern identifier shape (YYMM.NNNNN). Check the source.' };
    const month = Number(id.slice(2, 4));
    if (month < 1 || month > 12)
      return { ok: false, reason: 'An explicit arXiv ID has a month outside 01–12. Check the source.' };
  }
  if (legacy)
    return { ok: false, unsupported: true, reason: 'Legacy arXiv identifier format is not checked here. Search the source directly; this is not an invalid-ID finding.' };
  if (identifiers.length)
    return { ok: true, reason: 'Explicit identifier shape(s) parse. Existence not checked — open the source to confirm.' };
  const year = ref.match(/\b(19|20)\d{2}\b/);
  if (year && Number(year[0]) > new Date().getFullYear())
    return { ok: false, reason: `Year ${year[0]} is in the future.` };
  if (!year && !/https?:\/\//.test(ref))
    return { ok: false, reason: 'No year or link found by this pattern. Check that the reference is identifiable from its details.' };
  return { ok: true, reason: 'Has a year or link. That is shape only; open the source to confirm it exists and says this.' };
}

export function checkDraft(draft: string, ownNotes = '', references = ''): IntegrityReport {
  const sentences = splitSentences(draft);
  const flags: IntegrityFlag[] = [];
  const noteRuns = ownNotes.trim() ? sharedNoteRuns(ownNotes) : null;
  // A citation-only line immediately after the claim can be its marker.
  // A separate prose sentence might cite its own claim, not this one.
  const standaloneCitation = /^\s*(?:\([A-Z][A-Za-z'’.-]+(?:\s+(?:&|and)\s+[A-Z][A-Za-z'’.-]+)?,?\s*(?:19|20)\d{2}[a-z]?\)|\[\d{1,3}\])\s*[.!?]?\s*$/i;
  sentences.forEach((sentence, i) => {
    const n = i + 1;
    const cited = CITATION.test(sentence) || standaloneCitation.test(sentences[i + 1] || '');
    const quote = sentence.match(QUOTE);
    if (quote && !cited)
      flags.push({ kind: 'uncited-quote', sentence: n, evidence: sentence, confidence: 'medium',
        reason: 'Long quoted passage without a citation-like marker here or on its own immediately after. Check the source and page.' });
    else if (FACT_CUE.test(sentence) && !cited)
      flags.push({ kind: 'uncited-claim', sentence: n, evidence: sentence, confidence: 'medium',
        reason: 'Contains a factual-claim cue (number, study, or "according to") without a citation-like marker here or on its own immediately after. Check whether a citation belongs.' });
    if (VAGUE.test(sentence) && !/\d/.test(sentence))
      flags.push({ kind: 'vague-claim', sentence: n, evidence: sentence, confidence: 'low',
        reason: 'Contains a broad wording cue. Decide whether this sentence needs more specific detail; no judgment about a rubric or whether an example is already provided.' });
    if (noteRuns) {
      const run = longestIndexedRun(words(sentence), noteRuns);
      if (run)
        flags.push({ kind: 'repeated-phrase', sentence: n, evidence: sentence, confidence: 'medium',
          reason: `Shares "${run}" in sequence with your own notes (case and punctuation ignored). If the notes quote a source, check quotation and citation; reusing your own words is not itself a finding.` });
    }
  });
  const referencesOk: string[] = [];
  for (const line of String(references || '').split('\n').map((s) => s.trim()).filter(Boolean)) {
    const r = checkReference(line);
    if (r.ok) referencesOk.push(line);
    else flags.push({ kind: 'reference-format', sentence: 0, evidence: line, reason: r.reason, confidence: r.unsupported ? 'low' : 'medium' });
  }
  return { sentences, flags, referencesOk, limits: INTEGRITY_LIMITS };
}

/** Exportable receipt: evidence and limits together, never a score. */
export function integrityReceipt(report: IntegrityReport, dateLabel: string): string {
  const lines = [
    `## Writing integrity check · ${dateLabel}`,
    '',
    `> ${report.limits}`,
    '> This receipt can contain verbatim draft, note and reference excerpts. Saving copies them to the local daily log.',
    '',
    `${report.sentences.length} sentence(s) checked locally. ${report.flags.length} flag(s) to look at; ${report.referencesOk.length} reference(s) parse by shape (existence not checked).`,
    '',
  ];
  for (const f of report.flags)
    lines.push(`- **${f.kind}** (${f.confidence} confidence${f.sentence ? `, sentence ${f.sentence}` : ''}): ${f.reason}`,
      `  > ${f.evidence}`);
  if (!report.flags.length) lines.push('- No flags. That means no pattern matched — not that the draft is proven clean.');
  return lines.join('\n') + '\n';
}
