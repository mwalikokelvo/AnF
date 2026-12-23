/**
 * Writing integrity check — sentence-level evidence for your own draft.
 *
 * This is NOT an AI detector and never gives an authorship verdict.
 * Detectors are not proof: they misjudge plain, formal, and
 * second-language writing, and most are trained mostly on English.
 * This check only points at sentences you can inspect yourself:
 * claims with no citation nearby, long quotes with no source, vague
 * wording, phrases repeated from your own notes, and references
 * whose identifier format looks invented. Every flag carries its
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

/** Longest run of consecutive words shared between two texts. */
export function longestSharedRun(a: string, b: string): string {
  const aw = words(a);
  const bw = new Set<string>();
  const bwArr = words(b);
  for (let n = 6; n <= 12; n++)
    for (let i = 0; i + n <= bwArr.length; i++) bw.add(bwArr.slice(i, i + n).join(' '));
  let best = '';
  for (let n = 12; n >= 6; n--) {
    for (let i = 0; i + n <= aw.length; i++) {
      const gram = aw.slice(i, i + n).join(' ');
      if (bw.has(gram) && gram.length > best.length) best = gram;
    }
    if (best) break;
  }
  return best;
}

const DOI_OK = /^10\.\d{4,9}\/[^\s]+$/;
const ARXIV_OK = /^\d{4}\.\d{4,5}(v\d+)?$/;

/** Format-check identifier-shaped references. Shape only — existence
 *  cannot be checked locally and this never claims it was. */
export function checkReference(raw: string): { ok: boolean; reason: string } {
  const ref = String(raw || '').trim();
  if (!ref) return { ok: false, reason: 'Empty reference.' };
  const doi = ref.match(/(?:doi:\s*|doi\.org\/)?(10\.\S+)/i);
  if (doi) {
    const id = doi[1].replace(/[.,;)\]]+$/, '');
    return DOI_OK.test(id)
      ? { ok: true, reason: 'DOI shape parses (10.<registrant>/<suffix>). Existence not checked — open it to confirm.' }
      : { ok: false, reason: `"${id}" looks DOI-shaped but does not parse; invented references often fail exactly here.` };
  }
  const arxiv = ref.match(/arXiv:\s*(\S+)/i);
  if (arxiv) {
    const id = arxiv[1].replace(/[.,;)\]]+$/, '');
    if (!ARXIV_OK.test(id))
      return { ok: false, reason: `"arXiv:${id}" is not a valid arXiv id shape (YYMM.NNNNN).` };
    const month = Number(id.slice(2, 4));
    if (month < 1 || month > 12)
      return { ok: false, reason: `"arXiv:${id}" has month ${id.slice(2, 4)}, which does not exist.` };
    return { ok: true, reason: 'arXiv id shape parses. Existence not checked — open it to confirm.' };
  }
  const year = ref.match(/\b(19|20)\d{2}\b/);
  if (year && Number(year[0]) > new Date().getFullYear())
    return { ok: false, reason: `Year ${year[0]} is in the future.` };
  if (!year && !/https?:\/\//.test(ref))
    return { ok: false, reason: 'No year and no link — a reader cannot find this source from the reference alone.' };
  return { ok: true, reason: 'Has a year or link. That is shape only; open the source to confirm it exists and says this.' };
}

export function checkDraft(draft: string, ownNotes = '', references = ''): IntegrityReport {
  const sentences = splitSentences(draft);
  const flags: IntegrityFlag[] = [];
  sentences.forEach((sentence, i) => {
    const n = i + 1;
    const cited = CITATION.test(sentence) || CITATION.test(sentences[i + 1] || '');
    const quote = sentence.match(QUOTE);
    if (quote && !cited)
      flags.push({ kind: 'uncited-quote', sentence: n, evidence: sentence, confidence: 'medium',
        reason: 'Long quoted passage with no citation in this or the next sentence. Name the source and page.' });
    else if (FACT_CUE.test(sentence) && !cited)
      flags.push({ kind: 'uncited-claim', sentence: n, evidence: sentence, confidence: 'medium',
        reason: 'Reads as a factual claim (number, study, or "according to") with no citation nearby.' });
    if (VAGUE.test(sentence) && !/\d/.test(sentence))
      flags.push({ kind: 'vague-claim', sentence: n, evidence: sentence, confidence: 'low',
        reason: 'Vague wording with no number, name, or example to check. A rubric usually marks this down.' });
    if (ownNotes.trim()) {
      const run = longestSharedRun(sentence, ownNotes);
      if (run)
        flags.push({ kind: 'repeated-phrase', sentence: n, evidence: sentence, confidence: 'medium',
          reason: `Shares "${run}" word-for-word with your own notes. If the notes quote a source, quote and cite it; if they are your words, say it fresh.` });
    }
  });
  const referencesOk: string[] = [];
  for (const line of String(references || '').split('\n').map((s) => s.trim()).filter(Boolean)) {
    const r = checkReference(line);
    if (r.ok) referencesOk.push(line);
    else flags.push({ kind: 'reference-format', sentence: 0, evidence: line, reason: r.reason, confidence: 'medium' });
  }
  return { sentences, flags, referencesOk, limits: INTEGRITY_LIMITS };
}

/** Exportable receipt: evidence and limits together, never a score. */
export function integrityReceipt(report: IntegrityReport, dateLabel: string): string {
  const lines = [
    `## Writing integrity check · ${dateLabel}`,
    '',
    `> ${report.limits}`,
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
