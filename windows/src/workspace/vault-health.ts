/**
 * Vault Health, Broken Link Finder & Knowledge Graph Analytics
 *
 * Diagnoses knowledge vault integrity by detecting broken wikilinks,
 * identifying orphan notes, calculating graph connectivity metrics,
 * and generating actionable health reports for Obsidian / AnF vaults.
 * Follows Ponytail Lazy Senior Dev principles: pure TypeScript, zero dependencies.
 */

import { references, type KnowledgeNote } from './knowledge-data';

export interface BrokenLink {
  sourceNoteId: string;
  sourceNoteName: string;
  missingTarget: string;
}

export interface OrphanNote {
  noteId: string;
  noteName: string;
  wordCount: number;
}

export interface HubNote {
  noteId: string;
  noteName: string;
  inboundCount: number;
  outboundCount: number;
  totalConnections: number;
}

export interface VaultHealthReport {
  timestamp: string;
  totalNotes: number;
  totalWords: number;
  totalWikilinks: number;
  totalTags: number;
  uniqueTagsCount: number;
  brokenLinks: BrokenLink[];
  orphanNotes: OrphanNote[];
  hubNotes: HubNote[];
  graphDensity: number; // 0.0 to 1.0
  healthScore: number; // 0 to 100
}

/**
 * Analyzes a collection of knowledge notes and produces a comprehensive health report.
 */
export function auditVaultHealth(notes: KnowledgeNote[]): VaultHealthReport {
  const noteNameSet = new Set(notes.map(n => n.name.trim().toLowerCase()));
  const noteMap = new Map<string, KnowledgeNote>();
  for (const n of notes) {
    noteMap.set(n.id, n);
  }

  const outbound = new Map<string, Set<string>>(); // noteId -> targets
  const inbound = new Map<string, Set<string>>();  // noteNameLower -> sourceNoteIds
  const brokenLinks: BrokenLink[] = [];
  const allTags = new Set<string>();

  let totalWords = 0;
  let totalWikilinks = 0;

  for (const n of notes) {
    const text = n.draft || '';
    const words = text.trim() ? text.trim().split(/\s+/u).length : 0;
    totalWords += words;

    const refs = references(text);
    totalWikilinks += refs.links.length;

    for (const t of refs.tags) {
      allTags.add(t);
    }

    const noteOutbound = new Set<string>();
    for (const link of refs.links) {
      const cleanLink = link.trim().toLowerCase();
      noteOutbound.add(cleanLink);

      if (!noteNameSet.has(cleanLink)) {
        if (!brokenLinks.some((b) => b.sourceNoteId === n.id
          && b.missingTarget.trim().toLowerCase() === cleanLink)) {
          brokenLinks.push({
            sourceNoteId: n.id,
            sourceNoteName: n.name,
            missingTarget: link,
          });
        }
      } else if (cleanLink !== n.name.trim().toLowerCase()) {
        let inSet = inbound.get(cleanLink);
        if (!inSet) {
          inSet = new Set();
          inbound.set(cleanLink, inSet);
        }
        inSet.add(n.id);
      }
    }
    outbound.set(n.id, noteOutbound);
  }

  // Identify orphans (0 outbound valid links and 0 inbound links)
  const orphanNotes: OrphanNote[] = [];
  const hubNotes: HubNote[] = [];

  for (const n of notes) {
    const noteNameLower = n.name.trim().toLowerCase();
    const inCount = inbound.get(noteNameLower)?.size || 0;
    const outSet = outbound.get(n.id) || new Set();
    // Only count outbound links that actually resolve
    let validOutCount = 0;
    for (const target of outSet) {
      if (noteNameSet.has(target) && target !== noteNameLower) validOutCount++;
    }

    const totalConns = inCount + validOutCount;
    const wordCount = (n.draft || '').trim() ? (n.draft || '').trim().split(/\s+/u).length : 0;

    if (totalConns === 0) {
      orphanNotes.push({
        noteId: n.id,
        noteName: n.name,
        wordCount,
      });
    }

    if (totalConns > 0) {
      hubNotes.push({
        noteId: n.id,
        noteName: n.name,
        inboundCount: inCount,
        outboundCount: validOutCount,
        totalConnections: totalConns,
      });
    }
  }

  hubNotes.sort((a, b) => b.totalConnections - a.totalConnections);

  const n = notes.length;
  const maxPossibleEdges = n > 1 ? n * (n - 1) : 1;
  const actualEdges = Array.from(inbound.values()).reduce((acc, s) => acc + s.size, 0);
  const graphDensity = Math.round((actualEdges / maxPossibleEdges) * 1000) / 1000;

  // Compute Health Score (0-100)
  // Penalize broken links (-5 per broken link, max -40)
  // Penalize orphan note ratio (-30 * (orphan / total))
  // An empty vault has no score to earn: 0 notes is not 100/100.
  let score = 0;
  if (notes.length > 0) {
    const brokenPenalty = Math.min(40, brokenLinks.length * 5);
    const orphanPenalty = Math.min(30, Math.round((orphanNotes.length / notes.length) * 30));
    score = Math.max(0, 100 - brokenPenalty - orphanPenalty);
  }

  return {
    timestamp: new Date().toISOString(),
    totalNotes: notes.length,
    totalWords,
    totalWikilinks,
    totalTags: Array.from(allTags).length,
    uniqueTagsCount: allTags.size,
    brokenLinks,
    orphanNotes,
    hubNotes: hubNotes.slice(0, 10),
    graphDensity,
    healthScore: score,
  };
}

/**
 * Formats a VaultHealthReport into a clean Markdown note with frontmatter.
 */
export function vaultHealthToMarkdown(report: VaultHealthReport): string {
  const cell = (v: string) => String(v ?? '').replace(/\\/g, '\\\\')
    .replace(/\|/g, '\\|').replace(/`/g, "'").replace(/\r?\n/g, ' ');
  const empty = report.totalNotes === 0;
  const frontmatter = [
    '---',
    'title: "Vault Health & Graph Analytics"',
    'type: vault-report',
    empty ? 'health_score: not-measured (no notes)' : `health_score: ${report.healthScore}`,
    `total_notes: ${report.totalNotes}`,
    `broken_links_count: ${report.brokenLinks.length}`,
    `orphan_notes_count: ${report.orphanNotes.length}`,
    `created_at: "${report.timestamp}"`,
    '---',
    '',
  ].join('\n');

  const lines = [
    frontmatter,
    '# Vault Health & Graph Analytics',
    '',
    empty
      ? '> **Overall Health Score**: not measured — no notes to audit, so an empty vault earns no score.'
      : `> **Overall Health Score**: **${report.healthScore}/100** | **Total Notes**: ${report.totalNotes.toLocaleString()} | **Total Words**: ${report.totalWords.toLocaleString()}`,
    '',
    '## Integrity Overview',
    `- **Broken Wikilinks**: \`${report.brokenLinks.length}\``,
    `- **Orphan Notes** (no links): \`${report.orphanNotes.length}\``,
    `- **Total Wikilinks**: \`${report.totalWikilinks}\``,
    `- **Unique Tags**: \`${report.uniqueTagsCount}\``,
    `- **Graph Density**: \`${(report.graphDensity * 100).toFixed(1)}%\``,
    '',
  ];

  if (report.brokenLinks.length > 0) {
    lines.push('## Broken Wikilinks (Missing Target Notes)');
    lines.push('| Source Note | Missing Target | Action |');
    lines.push('|---|---|---|');
    for (const b of report.brokenLinks) {
      lines.push(`| \`${cell(b.sourceNoteName)}\` | \`[[${cell(b.missingTarget)}]]\` | Create note or update link |`);
    }
    lines.push('');
  } else {
    lines.push('## Broken Wikilinks');
    lines.push(empty
      ? 'No notes were audited, so no link resolution is claimed.\n'
      : 'All wikilinks resolve successfully to existing notes in the vault.\n');
  }

  if (report.orphanNotes.length > 0) {
    lines.push('## Orphan Notes (Disconnected from Graph)');
    lines.push('| Note Name | Word Count | Suggestion |');
    lines.push('|---|---|---|');
    for (const o of report.orphanNotes) {
      lines.push(`| \`${cell(o.noteName)}\` | ${o.wordCount} words | Link from an index or daily note |`);
    }
    lines.push('');
  }

  if (report.hubNotes.length > 0) {
    lines.push('## Top Knowledge Hubs');
    lines.push('| Hub Note | Inbound Links | Outbound Links | Total Connections |');
    lines.push('|---|---|---|---|');
    for (const h of report.hubNotes) {
      lines.push(`| **${cell(h.noteName)}** | ${h.inboundCount} | ${h.outboundCount} | **${h.totalConnections}** |`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

export interface LinkRepairResult {
  repairedNotes: KnowledgeNote[];
  fixedLinksCount: number;
  repairs: Array<{ sourceNoteId: string; from: string; to: string }>;
}

/**
 * Self-healing link resolver (Multiplier 4):
 * Automatically detects and repairs broken wikilinks by matching case/punctuation/slug
 * variations to existing note names (e.g. [[distributed-consensus]] -> [[Distributed Consensus]]).
 */
export function repairVaultLinks(
  notes: KnowledgeNote[],
  manualAliasMap: Record<string, string> = {}
): LinkRepairResult {
  const noteNameMap = new Map<string, string>(); // normalizedKey -> realName
  for (const n of notes) {
    const real = n.name.trim();
    noteNameMap.set(real.toLowerCase(), real);
    // Also index normalized slug variations (hyphens/underscores to spaces)
    const slugKey = real.toLowerCase().replace(/[-_]+/g, ' ').trim();
    if (!noteNameMap.has(slugKey)) {
      noteNameMap.set(slugKey, real);
    }
  }

  let fixedLinksCount = 0;
  const repairs: Array<{ sourceNoteId: string; from: string; to: string }> = [];

  const repairedNotes = notes.map(n => {
    let draft = n.draft || '';
    if (!draft.includes('[[')) return n;

    let modified = false;
    draft = draft.replace(/\[\[([^\]\n]{1,160})\]\]/g, (match, target) => {
      const clean = target.trim();
      const lower = clean.toLowerCase();
      const slugKey = lower.replace(/[-_]+/g, ' ').trim();

      // Check explicit alias map
      if (manualAliasMap[clean]) {
        fixedLinksCount++;
        modified = true;
        repairs.push({ sourceNoteId: n.id, from: clean, to: manualAliasMap[clean] });
        return `[[${manualAliasMap[clean]}]]`;
      }

      // Check auto-resolution to existing note name
      const targetResolved = noteNameMap.get(lower) || noteNameMap.get(slugKey);
      if (targetResolved && targetResolved !== clean) {
        fixedLinksCount++;
        modified = true;
        repairs.push({ sourceNoteId: n.id, from: clean, to: targetResolved });
        return `[[${targetResolved}]]`;
      }

      return match;
    });

    return modified ? { ...n, draft } : n;
  });

  return { repairedNotes, fixedLinksCount, repairs };
}
