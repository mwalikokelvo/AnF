// Transcript miner: deterministic, local, suggest-only. Counts repeated
// lines/prompts and correction markers in text the user pastes or picks;
// secrets are redacted before anything is shown, and proposals change
// nothing until the user copies/applies them elsewhere (Apply gate).
export interface MinerProposal { kind: 'repeat' | 'correction'; text: string; count: number; proposal: string; }
export interface MinerResult { lines: number; proposals: MinerProposal[]; redacted: number; truncated: boolean; }
const SECRET = /(?:-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----|\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}|\b(?:sk-[A-Za-z0-9_-]{8,}|ghp_[A-Za-z0-9]{8,}|gho_[A-Za-z0-9]{8,}|github_pat_[A-Za-z0-9_]{8,}|xox[baprs]-[A-Za-z0-9-]{8,}|AKIA[0-9A-Z]{12,}|Bearer\s+[A-Za-z0-9._-]{8,}|(?:api[_-]?key|token|password|secret)\s*[:=]\s*\S+))/gi;
export function redactSecrets(text: string): { text: string; count: number } {
  let count = 0;
  const out = text.replace(SECRET, () => { count++; return '[redacted]'; });
  return { text: out, count };
}
const CORRECTION = /\b(no,|actually|instead|don'?t|never|always|stop|wrong|not that)\b/i;
export function mineTranscript(input: string, maxChars = 200000): MinerResult {
  const truncated = input.length > maxChars;
  const { text, count: redacted } = redactSecrets(input.slice(0, maxChars));
  const counts = new Map<string, number>(); const corrections = new Map<string, number>();
  let lines = 0;
  for (const raw of text.split(/\r?\n/)) {
    let line = raw.trim();
    // JSONL transcripts: pull a text/content field when present.
    if (line.startsWith('{')) {
      try {
        const o = JSON.parse(line) as Record<string, unknown>;
        const v = o.text ?? o.content ?? o.prompt ?? o.message;
        if (typeof v === 'string') line = v.trim();
      } catch { /* keep the raw line */ }
    }
    if (line.length < 8 || line.length > 500) continue;
    lines++;
    const key = line.toLowerCase().replace(/\s+/g, ' ');
    counts.set(key, (counts.get(key) ?? 0) + 1);
    if (CORRECTION.test(line)) corrections.set(key, (corrections.get(key) ?? 0) + 1);
  }
  const proposals: MinerProposal[] = [];
  for (const [textKey, count] of [...counts.entries()].sort((a, b) => b[1] - a[1])) {
    if (count < 3 || proposals.length >= 20) break;
    proposals.push({ kind: 'repeat', text: textKey.slice(0, 200), count,
      proposal: `Repeated ${count}× — consider a saved command, skill, or automation for this. Nothing is created until you apply it.` });
  }
  for (const [textKey, count] of [...corrections.entries()].sort((a, b) => b[1] - a[1])) {
    if (proposals.length >= 30) break;
    proposals.push({ kind: 'correction', text: textKey.slice(0, 200), count,
      proposal: 'Correction-shaped line — consider making it a standing rule. Nothing changes until you apply it.' });
  }
  return { lines, proposals, redacted, truncated };
}
