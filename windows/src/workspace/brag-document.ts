/**
 * Developer Accomplishments & Impact Log Generator
 * Inspired by latent-spaces/brag.
 * Automatically synthesizes completed tasks, architectural milestones,
 * and shipped features into structured Markdown brag documents for engineering reviews.
 */

import { scanTextForSecrets } from './security/secret-scanner';

export interface BragItem {
  text: string;
  source?: string;
  category?: 'Feature' | 'Architecture' | 'Quality' | 'Standard';
}

export interface BragDocumentInput {
  title?: string;
  period?: string;
  author?: string;
  completedTasks: BragItem[];
  inProgressTasks?: BragItem[];
  architecturalMilestones?: string[];
  qualityMetrics?: {
    unitTestsPassing?: number;
    e2eTestsPassing?: number;
    testSuites?: number;
    regressionGatesPassing?: number;
    bundleBuildTime?: string;
  };
  keyLearnings?: string[];
  /** Coverage limit of the scan these tasks came from, if any. */
  coverageNote?: string;
}

/**
 * Categorize a task or accomplishment text into an engineering area.
 */
const oneLine = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim();

export function categorizeBragText(text: string): 'Feature' | 'Architecture' | 'Quality' | 'Standard' {
  const lower = text.toLowerCase();
  const has = (words: string[]) => words.some((k) =>
    new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(lower));
  if (has(['rfc', 'standard', 'podcasting', 'ics', 'icalendar', 'spec', 'format', 'yaml'])) {
    return 'Standard';
  }
  if (has(['test', 'tests', 'gate', 'gates', 'ci', 'verify', 'verification', 'regression', 'mock', 'assert', 'coverage', 'audit'])) {
    return 'Quality';
  }
  if (has(['engine', 'dsp', 'gain', 'crypto', 'cache', 'pipeline', 'adapter', 'refactor', 'decouple', 'architecture', 'graph'])) {
    return 'Architecture';
  }
  return 'Feature';
}

/**
 * Generate a clean, structured Markdown brag document with YAML frontmatter.
 */
export function buildBragDocument(input: BragDocumentInput): string {
  const dateStr = new Date().toISOString().slice(0, 10);
  const docTitle = oneLine(input.title) || `Engineering Accomplishments · ${oneLine(input.period) || dateStr}`;
  const totalCompleted = input.completedTasks.length;

  // Group tasks by category
  const categories: Record<'Feature' | 'Architecture' | 'Quality' | 'Standard', BragItem[]> = {
    Feature: [],
    Architecture: [],
    Quality: [],
    Standard: [],
  };

  for (const task of input.completedTasks) {
    const cat = task.category || categorizeBragText(task.text);
    categories[cat].push(task);
  }

  const frontmatter = `---
title: ${JSON.stringify(docTitle)}
type: brag-document
date: ${dateStr}
period: ${JSON.stringify(oneLine(input.period) || dateStr)}
completed_items: ${totalCompleted}
tags:
  - brag
  - accomplishments
  - engineering-review
  - impact
---

# ${docTitle}

> **Summary:** **${totalCompleted}** completed item(s) listed below, from the tasks passed in — nothing here claims they shipped.${input.coverageNote ? ` Coverage: ${oneLine(input.coverageNote)}` : ''}${input.author ? `  
> **Author:** ${oneLine(input.author)}` : ''}  
> **Generated:** ${dateStr} locally in AnF from your own task lists.
`;

  const sections: string[] = [frontmatter];

  // Shipped features
  if (categories.Feature.length > 0) {
    sections.push(`## Features & User Capabilities (${categories.Feature.length})\n` +
      categories.Feature.map(t => `- [x] **${oneLine(t.text)}**${t.source ? ` *(Source: ${oneLine(t.source)})*` : ''}`).join('\n')
    );
  }

  // Architecture & DSP
  if (categories.Architecture.length > 0) {
    sections.push(`## Architectural & Core Engine Improvements (${categories.Architecture.length})\n` +
      categories.Architecture.map(t => `- [x] **${oneLine(t.text)}**${t.source ? ` *(Source: ${oneLine(t.source)})*` : ''}`).join('\n')
    );
  }

  // Standards & Interoperability
  if (categories.Standard.length > 0) {
    sections.push(`## Open Standards & Data Portability (${categories.Standard.length})\n` +
      categories.Standard.map(t => `- [x] **${oneLine(t.text)}**${t.source ? ` *(Source: ${oneLine(t.source)})*` : ''}`).join('\n')
    );
  }

  // Quality & Testing
  const qm = input.qualityMetrics;
  const count = (n?: number) => (n !== undefined && Number.isFinite(n) && n >= 0 ? Math.floor(n) : undefined);
  const metricParts = qm ? [
    ...(count(qm.unitTestsPassing) !== undefined ? [`${count(qm.unitTestsPassing)} unit tests passing${count(qm.testSuites) !== undefined ? ` (${count(qm.testSuites)} suites)` : ''}`] : []),
    ...(count(qm.e2eTestsPassing) !== undefined ? [`${count(qm.e2eTestsPassing)} E2E tests passing`] : []),
    ...(count(qm.regressionGatesPassing) !== undefined ? [`${count(qm.regressionGatesPassing)} release checks passing`] : []),
    ...(qm.bundleBuildTime ? [`Build: ${oneLine(qm.bundleBuildTime)}`] : []),
  ] : [];
  if (categories.Quality.length > 0 || metricParts.length > 0) {
    let qualStr = `## Quality, Testing & Reliability (${categories.Quality.length})\n`;
    // Only metrics actually passed in are printed; none are defaulted.
    if (metricParts.length > 0) {
      qualStr += `> **Automated Gates (as recorded by you):** ${metricParts.join(' · ')}\n\n`;
    if (input.qualityMetrics) {
      const qm = input.qualityMetrics;
      qualStr += `> **Automated Gates:** ${qm.unitTestsPassing ?? 'Unknown'} unit tests passing (${qm.testSuites ?? 'unknown'} suites) · ${qm.e2eTestsPassing ?? 'Unknown'} E2E tests · ${qm.regressionGatesPassing ?? 'Unknown'} release checks passing · Build: ${qm.bundleBuildTime ?? 'unknown'}\n\n`;
    }
    if (categories.Quality.length > 0) {
      qualStr += categories.Quality.map(t => `- [x] ${oneLine(t.text)}${t.source ? ` *(Source: ${oneLine(t.source)})*` : ''}`).join('\n');
    }
    sections.push(qualStr);
  }

  // Custom architectural milestones if provided
  if (input.architecturalMilestones && input.architecturalMilestones.length > 0) {
    sections.push(`## Major Architectural Milestones\n` +
      input.architecturalMilestones.map(m => `- ✨ ${oneLine(m)}`).join('\n')
    );
  }

  // Active in-progress tasks
  if (input.inProgressTasks && input.inProgressTasks.length > 0) {
    sections.push(`## In-Flight / Next Focus Items (${input.inProgressTasks.length})\n` +
      input.inProgressTasks.map(t => `- [ ] ⏳ **${oneLine(t.text)}**${t.source ? ` *(Source: ${oneLine(t.source)})*` : ''}`).join('\n')
    );
  }

  // Key learnings
  if (input.keyLearnings && input.keyLearnings.length > 0) {
    sections.push(`## Key Engineering Insights & Ponytail Senior Dev Lessons\n` +
      input.keyLearnings.map(l => `- 💡 ${oneLine(l)}`).join('\n')
    );
  }

  return sections.join('\n\n') + '\n';
}

// --- Work log from LOCAL git/PR data (least privilege) ---
// No token is requested, stored, or sent anywhere: the user pastes output
// of read-only local commands, e.g.
//   git log --since="4 weeks ago" --format="%ad %h %s" --date=short
//   gh pr list --state merged --json number,title,mergedAt   (their own gh login)
// Recognized credential shapes are dropped; this is not a guarantee of detection.

export interface WorkLogEntry {
  date: string;            // YYYY-MM-DD or ''
  text: string;
  pr?: number;
  hash?: string;
  repo?: string;
}

const SECRET_RE = /(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9_-]{16,}|AKIA[A-Z0-9]{16}|AIza[A-Za-z0-9_-]{30,}|xox[baprs]-[A-Za-z0-9-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|Bearer\s+[A-Za-z0-9._-]{16,}|ey[A-Za-z0-9_-]+\.ey[A-Za-z0-9_-]+\.[A-Za-z0-9_.-]+|\b(?:password|passwd|api[_-]?key|access[_-]?token|secret|authorization)\s*[:=]\s*\S+|https?:\/\/[^\s/@]+:[^\s/@]+@)/i;

// Keep the shared scanner's known shapes plus shorter/provider-specific
// formats and credentialed URLs. Heuristics cannot certify arbitrary text safe.
const EXTRA_SECRET_RE = /(?:sk-[A-Za-z0-9_-]{16,}|AIza[A-Za-z0-9_-]{30,}|glpat-[A-Za-z0-9_-]{10,}|xox[baprs]-[A-Za-z0-9-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|Bearer\s+[A-Za-z0-9._-]{16,}|[a-z][a-z0-9+.-]*:\/\/[^\s/@:]+:[^\s/@]+@)/i;
function looksLikeSecret(text: string): boolean {
  // Hashes and normal subjects are expected in a git log. Use known shapes,
  // not generic entropy scores, to avoid treating them as credentials.
  return SECRET_RE.test(text) || EXTRA_SECRET_RE.test(text) || scanTextForSecrets(text, Infinity).length > 0;
}

function containsSecret(value: unknown): boolean {
  const pending = [value];
  while (pending.length) {
    const item = pending.pop();
    if (typeof item === 'string' && looksLikeSecret(item)) return true;
    if (item && typeof item === 'object') {
      for (const [key, child] of Object.entries(item)) {
        if (looksLikeSecret(key)) return true;
        pending.push(child);
      }
    }
  }
  return false;
}

interface WorkLogParseResult {
  entries: WorkLogEntry[];
  droppedSecrets: number;
  repoRejected?: boolean;
  invalidExport?: boolean;
  skippedUnmerged?: number;
}

export function parseLocalWorkLog(paste: string, repo?: string): WorkLogParseResult {
  const entries: WorkLogEntry[] = [];
  let droppedSecrets = 0;
  if (repo && looksLikeSecret(repo)) return { entries, droppedSecrets: 0, repoRejected: true };
  const text = paste.trim();
  // PR JSON export (gh pr list --json ...) — parsed locally, never fetched.
  if (text.startsWith('[')) {
    try {
      for (const pr of JSON.parse(text) as Array<Record<string, unknown>>) {
        const title = oneLine(pr.title);
        if (!title) continue;
        const date = String(pr.mergedAt ?? pr.closedAt ?? pr.createdAt ?? '').slice(0, 10);
        if (SECRET_RE.test(title) || SECRET_RE.test(date) || (repo && SECRET_RE.test(repo))) { droppedSecrets++; continue; }
        entries.push({
          date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : '',
          text: title,
          pr: typeof pr.number === 'number' && Number.isInteger(pr.number) && pr.number > 0 ? pr.number : undefined,
          repo: repo ? oneLine(repo) : repo,
        });
    let rows: unknown;
    try { rows = JSON.parse(text); } catch {
      return { entries, droppedSecrets, invalidExport: true };
    }
    if (!Array.isArray(rows)) return { entries, droppedSecrets, invalidExport: true };
    let skippedUnmerged = 0;
    for (const row of rows) {
      if (containsSecret(row)) { droppedSecrets++; continue; }
      if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
      const pr = row as Record<string, unknown>;
      const title = typeof pr.title === 'string' ? pr.title.trim() : '';
      if (!title) continue;
      const mergedAt = typeof pr.mergedAt === 'string' ? pr.mergedAt : '';
      if (!/^\d{4}-\d{2}-\d{2}T/.test(mergedAt) ||
          !Number.isFinite(Date.parse(mergedAt)) ||
          (pr.state !== undefined && pr.state !== 'MERGED')) {
        skippedUnmerged++;
        continue;
      }
      entries.push({
        date: mergedAt.slice(0, 10),
        text: title,
        pr: typeof pr.number === 'number' ? pr.number : undefined,
        repo,
      });
    }
    return { entries: dedupeWorkLog(entries), droppedSecrets, skippedUnmerged };
  }
  let inPrivateKey = false;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    // Drop a whole private-key block, body included — dropping only
    // the header would keep the key material as work-log entries.
    if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(line)) { inPrivateKey = true; droppedSecrets++; continue; }
    if (inPrivateKey) {
      droppedSecrets++;
      if (/-----END [A-Z ]*PRIVATE KEY-----/.test(line)) inPrivateKey = false;
      continue;
    }
    if (SECRET_RE.test(line) || (repo && SECRET_RE.test(repo))) { droppedSecrets++; continue; }
  // Never retain the remaining lines of a pasted multiline key.
  if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/i.test(text))
    return { entries, droppedSecrets: 1 };
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    if (looksLikeSecret(line)) { droppedSecrets++; continue; }
    // "2026-12-23 abc1234 feat: thing (#485)" | "abc1234 feat: thing" | plain subject
    const m = line.match(/^(?:(\d{4}-\d{2}-\d{2})\s+)?(?:([0-9a-f]{7,40})\s+)?(.+)$/);
    if (!m) continue;
    const subject = m[3].replace(/^Merge pull request #(\d+) from \S+$/, 'Merged PR #$1').trim();
    const prMatch = subject.match(/\(#(\d+)\)\s*$/) ?? subject.match(/^Merged PR #(\d+)$/);
    entries.push({
      date: m[1] ?? '', hash: m[2], repo: repo ? oneLine(repo) : repo,
      text: subject.replace(/\s*\(#\d+\)\s*$/, ''),
      pr: prMatch ? Number(prMatch[1]) : undefined,
    });
  }
  return { entries: dedupeWorkLog(entries), droppedSecrets };
}

/** A merged PR and its squash commit are one accomplishment, not two. */
export function dedupeWorkLog(entries: WorkLogEntry[]): WorkLogEntry[] {
  const seen = new Set<string>(); const out: WorkLogEntry[] = [];
  for (const e of entries) {
    const key = e.pr ? `${e.repo ?? ''}#${e.pr}` : `${e.repo ?? ''}|${e.date}|${e.text.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key); out.push(e);
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

export function workLogToMarkdown(entries: WorkLogEntry[], periodLabel: string): string {
  const byRepo = new Map<string, WorkLogEntry[]>();
  for (const e of entries) byRepo.set(e.repo ?? 'Work', [...(byRepo.get(e.repo ?? 'Work') ?? []), e]);
  const parts = [`# Work log · ${periodLabel.trim() || 'recent work'}`,
    `Built locally from your own git/PR export — no token, nothing uploaded by this parser. ${entries.length} item(s).`];
  for (const [repo, items] of byRepo) {
    parts.push(`## ${oneLine(repo)} (${items.length})\n` + items.map((e) =>
      `- ${/^\d{4}-\d{2}-\d{2}$/.test(e.date) ? e.date + ' — ' : ''}${oneLine(e.text)}${e.pr ? ` (#${e.pr})` : ''}`).join('\n'));
  }
  if (!entries.length) parts.push('Nothing parsed yet — paste `git log --format="%ad %h %s" --date=short` output.');
  return parts.join('\n\n') + '\n';
}
