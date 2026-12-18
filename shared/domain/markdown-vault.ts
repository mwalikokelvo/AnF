/**
 * Markdown vault in/out with provenance and approval — pure core.
 *
 * One Markdown file per note (YAML frontmatter + wikilinks, the open file
 * format common Markdown apps read), so the user's notes are never locked
 * into this app's stores, and a folder they own can come back in. Original
 * code and original template text; compatibility is a file format, not any
 * other app's code, config, or look. No app-config folder is shipped and no
 * plugin syntax is emitted.
 *
 * Hard rules, enforced by shape rather than by caller discipline:
 * - In-memory transform only: no disk, network, or model. It transforms
 *   exactly what it is handed, so every install starts empty and the user's
 *   memory/notes/vault are never bundled, committed, synced, or shipped.
 * - Export scope is explicit. Notes and the daily log default on; memory
 *   facts, templates, chat history, and source texts are each a separate
 *   opt-in, default off — source text is never inlined silently. Every
 *   export carries the plaintext warning below for the adapter to show.
 * - Import is plan first, always. `planImport` is the dry run: it writes
 *   nothing. `applyPlan` returns only writes the user approved; conflicts
 *   default to keeping the current copy, and deletes are never inferred
 *   from missing files.
 * - No auto-rewrite: an agent edit exists only as `proposeEdit` (a diff plus
 *   a reason), and applying it requires an explicit approval.
 * - Unknown frontmatter the user already had is preserved verbatim. We only
 *   add keys that are absent, record which ones we generated, and strip
 *   exactly those (plus our `anf_*` keys) on the way back in — so a
 *   round trip returns the original draft, and projects need no new field.
 *   The user's own frontmatter wins over generated values.
 *
 * Identity: `anf_hash` is a hash of the original full draft, produced by an
 * injected hasher so this core stays sync and dependency-free. Adapters must
 * pass a real SHA-256 (not a 32-bit change hint); the hash is what tells a
 * fast-forward apart from a both-sides-changed conflict.
 *
 * Not here, honestly: the desktop zip adapter and panel, the Android
 * adapter, attachments/images, live folder sync, and encrypting the memory
 * store at rest. This core is platform-neutral so each app ships its slice.
 */
import { references } from './knowledge-data';

export const PLAINTEXT_WARNING =
  'This export is plain text: anyone who has the files can read them. ' +
  'Your encrypted vault stays encrypted; this copy is not. ' +
  'Check the scope below before sharing it anywhere.';

/** Draft size limit already enforced by the project store (2 MB). */
export const MAX_NOTE_BYTES = 2_000_000;

/**
 * Whole-import caps, on top of the per-file one: a folder is not trusted
 * just because each file in it is small. A caller may lower these (see
 * `planImport` limits); nothing can raise them.
 */
export const MAX_IMPORT_FILES = 20_000;
export const MAX_IMPORT_BYTES = 256_000_000;

export interface VaultFile { path: string; text: string }
export interface ProvenanceEntry { source: string; hash?: string; at?: string }
export type Hasher = (text: string) => string;

export interface VaultNote {
  id: string;
  name: string;
  draft: string;
  created?: string;
  updated?: string;
  provenance?: ProvenanceEntry[];
  /** Attached source documents. Exported only on explicit opt-in. */
  sources?: { name: string; text: string }[];
  /** Chat history already rendered by the adapter. Opt-in only. */
  historyText?: string;
}

export interface VaultFact {
  id: string;
  fact: string;
  category: string;
  created_at?: string;
  updated_at?: string;
  /** Where the fact came from, when known. Never invented. */
  source?: string;
  /** e.g. "user-said", "note:<id>", "import:<path>", "agent". */
  origin?: string;
}

export interface ExportScope {
  notes: boolean;
  daily: boolean;
  memory: boolean;
  templates: boolean;
  history: boolean;
  sources: boolean;
}
export const DEFAULT_SCOPE: ExportScope = {
  notes: true, daily: true, memory: false, templates: false, history: false, sources: false,
};

export interface ExportResult {
  files: VaultFile[];
  scope: ExportScope;
  warning: string;
  counts: { notes: number; daily: number; facts: number; templates: number; history: number; sources: number };
}

// ---------------------------------------------------------------- templates
// Original, tiny: frontmatter plus a few headings, fields over prose. Only
// {{date}} {{title}} {{time}} substitution — no plugin template syntax.
export const VAULT_TEMPLATES: Record<string, string> = {
  Daily: '---\ntitle: "{{date}}"\ntags:\n  - "daily"\n---\n\n## Today\n\n## Notes\n\n## Before sleep\n',
  'Reading log': '---\ntitle: "{{title}}"\ncreated: "{{date}}"\ntags:\n  - "reading"\n---\n\n## Source\n\n## What stood out\n\n## Questions\n\n- [ ] Revisit\n',
  'Meeting record': '---\ntitle: "{{title}}"\ncreated: "{{date}}"\ntags:\n  - "meeting"\n---\n\n## Who was there\n\n## Discussion\n\n## Decisions\n\n## Actions\n\n- [ ] Action, owner, due date\n',
  'Project brief': '---\ntitle: "{{title}}"\ncreated: "{{date}}"\ntags:\n  - "project"\n---\n\n## Goal\n\n## Scope\n\n## Milestones\n\n- [ ] First milestone\n\n## Risks\n',
  Decision: '---\ntitle: "{{title}}"\ncreated: "{{date}}"\ntags:\n  - "decision"\n---\n\n## The choice\n\n## Options considered\n\n## Why this one\n\n## Revisit when\n',
  'Source note': '---\ntitle: "{{title}}"\ncreated: "{{date}}"\ntags:\n  - "source"\n---\n\n## Where it came from\n\n## In my own words\n\n## Worth keeping\n',
};

export function renderTemplate(text: string, vars: { date: string; title: string; time?: string }): string {
  return text
    .replaceAll('{{date}}', vars.date)
    .replaceAll('{{title}}', vars.title)
    .replaceAll('{{time}}', vars.time ?? '');
}

// -------------------------------------------------------------- frontmatter
interface FrontmatterBlock { key: string; lines: string[] }
interface Parsed { blocks: FrontmatterBlock[] | null; body: string }

const KEY_LINE = /^([A-Za-z0-9_-]+):(?:\s|$)/;

/**
 * Frontmatter only when the fenced block really looks like YAML keys. A
 * draft opening with `---` as a thematic break stays a draft.
 */
function parseFrontmatter(text: string): Parsed {
  const open = /^---\r?\n/.exec(text);
  if (!open) return { blocks: null, body: text };
  const rest = text.slice(open[0].length);
  const close = /^---[ \t]*(?:\r?\n|$)/m.exec(rest);
  if (!close) return { blocks: null, body: text };
  const inner = rest.slice(0, close.index).replace(/\r\n/g, '\n').replace(/\n$/, '');
  const body = rest.slice(close.index + close[0].length);
  if (!inner.trim()) return { blocks: null, body: text };
  const blocks: FrontmatterBlock[] = [];
  for (const line of inner.split('\n')) {
    const key = KEY_LINE.exec(line);
    if (key) blocks.push({ key: key[1], lines: [line] });
    else if (blocks.length && (/^\s/.test(line) || line.trim() === '' || line.trim().startsWith('- '))) {
      blocks[blocks.length - 1].lines.push(line);
    } else return { blocks: null, body: text }; // not YAML-shaped
  }
  return blocks.length ? { blocks, body } : { blocks: null, body: text };
}

const q = (value: string) => JSON.stringify(value);

function scalarLines(key: string, value: string): string[] { return [`${key}: ${q(value)}`]; }
function listLines(key: string, values: string[]): string[] {
  return values.length ? [`${key}:`, ...values.map((v) => `  - ${q(v)}`)] : [`${key}: []`];
}
function provenanceLines(entries: ProvenanceEntry[]): string[] {
  if (!entries.length) return ['anf_provenance: []'];
  const lines = ['anf_provenance:'];
  for (const e of entries) {
    lines.push(`  - source: ${q(e.source)}`);
    if (e.hash) lines.push(`    hash: ${q(e.hash)}`);
    if (e.at) lines.push(`    at: ${q(e.at)}`);
  }
  return lines;
}

function unquote(raw: string): string {
  const value = raw.trim();
  if (value.startsWith('"')) { try { return String(JSON.parse(value)); } catch { return value.slice(1, -1); } }
  if (value.startsWith("'") && value.endsWith("'")) return value.slice(1, -1).replaceAll("''", "'");
  return value;
}

function blockScalar(block: FrontmatterBlock | undefined): string | undefined {
  if (!block) return undefined;
  const raw = block.lines[0].slice(block.lines[0].indexOf(':') + 1).trim();
  return raw && raw !== '[]' ? unquote(raw) : undefined;
}

function blockList(block: FrontmatterBlock | undefined): string[] {
  if (!block) return [];
  const inline = block.lines[0].slice(block.lines[0].indexOf(':') + 1).trim();
  if (inline.startsWith('[') && inline.endsWith(']')) {
    const inside = inline.slice(1, -1).trim();
    return inside ? inside.split(',').map(unquote).filter(Boolean) : [];
  }
  if (inline) return [unquote(inline)];
  return block.lines.slice(1)
    .map((l) => /^\s*-\s+(.*)$/.exec(l)?.[1])
    .filter((v): v is string => v !== undefined && !/^[A-Za-z0-9_-]+:/.test(v))
    .map(unquote);
}

function blockProvenance(block: FrontmatterBlock | undefined): ProvenanceEntry[] {
  if (!block) return [];
  const entries: ProvenanceEntry[] = [];
  for (const line of block.lines.slice(1)) {
    const first = /^\s*-\s+source:\s*(.*)$/.exec(line);
    if (first) { entries.push({ source: unquote(first[1]) }); continue; }
    const more = /^\s+(hash|at):\s*(.*)$/.exec(line);
    if (more && entries.length) entries[entries.length - 1][more[1] as 'hash' | 'at'] = unquote(more[2]);
  }
  return entries;
}

const find = (blocks: FrontmatterBlock[], key: string) => blocks.find((b) => b.key === key);

function render(blocks: FrontmatterBlock[], body: string): string {
  return `---\n${blocks.flatMap((b) => b.lines).join('\n')}\n---\n${body}`;
}

// -------------------------------------------------------------------- paths
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

/** Filesystem-legal basename. Never slugified: links resolve by basename. */
export function safeBasename(name: string): string {
  let base = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').trim().replace(/[. ]+$/, '');
  // A leading dot makes a hidden file: other apps hide it and our own
  // import skips it, so a note named ".hidden" would export into a hole.
  // The original name still rides along in anf_name and aliases.
  base = base.replace(/^\.+/, '-');
  if (base.length > 120) base = base.slice(0, 120).trim().replace(/[. ]+$/, '');
  if (!base) base = 'Untitled';
  if (RESERVED.test(base)) base = `${base}_`;
  return base;
}

class PathAllocator {
  private used = new Set<string>();
  take(folder: string, basename: string): string {
    let candidate = basename;
    for (let n = 2; this.used.has(`${folder}/${candidate}`.toLocaleLowerCase()); n++) {
      candidate = `${basename} (${n})`;
    }
    this.used.add(`${folder}/${candidate}`.toLocaleLowerCase());
    return candidate;
  }
}

const DAILY_NAME = /^Daily · (\d{4}-\d{2}-\d{2})$/;

// ------------------------------------------------------------------- export
export function exportVault(
  input: { notes?: VaultNote[]; facts?: VaultFact[] },
  options: { now: string; hasher: Hasher; scope?: Partial<ExportScope> },
): ExportResult {
  // Scope flags are exact booleans, never truthiness: this input can arrive
  // as JSON from an adapter, and a stray "yes"/1 must not opt private
  // slices in. A flag left out keeps its default; a flag given counts only
  // when it is exactly true.
  const given = options.scope ?? {};
  const flag = (value: boolean | undefined, fallback: boolean) =>
    value === undefined ? fallback : value === true;
  const scope: ExportScope = {
    notes: flag(given.notes, true), daily: flag(given.daily, true),
    memory: given.memory === true, templates: given.templates === true,
    history: given.history === true, sources: given.sources === true,
  };
  const { hasher, now } = options;
  const files: VaultFile[] = [];
  const paths = new PathAllocator();
  const counts = { notes: 0, daily: 0, facts: 0, templates: 0, history: 0, sources: 0 };
  const indexLinks: string[] = [];
  const unresolved = new Set<string>();
  const known = new Set<string>();

  const notes = input.notes ?? [];
  for (const note of notes) known.add(note.name.trim().toLocaleLowerCase());

  for (const note of notes) {
    const daily = DAILY_NAME.exec(note.name.trim());
    if (daily ? !scope.daily : !scope.notes) continue;
    const folder = daily ? 'Daily' : 'Notes';
    const wanted = daily ? daily[1] : safeBasename(note.name);
    const basename = paths.take(folder, wanted);
    const parsed = parseFrontmatter(note.draft);
    const kept = (parsed.blocks ?? []).filter((b) => !b.key.startsWith('anf_'));
    const generated: string[] = [];
    const add = (key: string, lines: string[] | null) => {
      if (lines && !find(kept, key)) { kept.push({ key, lines }); generated.push(key); }
    };
    add('title', scalarLines('title', note.name));
    // Sanitizing, a collision, or the daily rename changed the basename:
    // keep the original name reachable as an alias so old links resolve.
    add('aliases', basename !== note.name ? listLines('aliases', [note.name]) : null);
    const tags = references(note.draft).tags;
    add('tags', tags.length ? listLines('tags', tags) : null);
    add('created', note.created ? scalarLines('created', note.created) : null);
    add('updated', note.updated ? scalarLines('updated', note.updated) : null);
    const blocks = [...kept,
      { key: 'anf_id', lines: scalarLines('anf_id', note.id) },
      { key: 'anf_kind', lines: scalarLines('anf_kind', daily ? 'daily' : 'note') },
      { key: 'anf_name', lines: scalarLines('anf_name', note.name) },
      { key: 'anf_hash', lines: scalarLines('anf_hash', hasher(note.draft)) },
      { key: 'anf_generated', lines: listLines('anf_generated', generated) },
      { key: 'anf_provenance', lines: provenanceLines(note.provenance ?? []) },
    ];
    files.push({ path: `${folder}/${basename}.md`, text: render(blocks, parsed.body) });
    if (daily) counts.daily++; else counts.notes++;
    indexLinks.push(`- [[${basename}]]`);
    for (const link of references(note.draft).links) {
      if (!known.has(link.trim().toLocaleLowerCase())) unresolved.add(link);
    }

    // Opt-in slices are their own files, never inlined into the note body —
    // inlining would pollute the draft on re-import. They point back here.
    if (scope.sources) {
      for (const source of note.sources ?? []) {
        const name = paths.take('Sources', safeBasename(`${note.name} — ${source.name.replace(/\.[^.]+$/, '')}`));
        files.push({
          path: `Sources/${name}.md`,
          text: render([
            { key: 'title', lines: scalarLines('title', source.name) },
            { key: 'anf_kind', lines: scalarLines('anf_kind', 'source') },
            { key: 'anf_note', lines: scalarLines('anf_note', `[[${basename}]]`) },
            { key: 'anf_hash', lines: scalarLines('anf_hash', hasher(source.text)) },
          ], source.text),
        });
        counts.sources++;
      }
    }
    if (scope.history && note.historyText?.trim()) {
      const name = paths.take('History', safeBasename(note.name));
      files.push({
        path: `History/${name}.md`,
        text: render([
          { key: 'title', lines: scalarLines('title', note.name) },
          { key: 'anf_kind', lines: scalarLines('anf_kind', 'history') },
          { key: 'anf_note', lines: scalarLines('anf_note', `[[${basename}]]`) },
        ], note.historyText),
      });
      counts.history++;
    }
  }

  if (scope.memory) {
    for (const fact of input.facts ?? []) {
      const folder = `Memory/${safeBasename(fact.category || 'general')}`;
      const basename = paths.take(folder, safeBasename(fact.id));
      const blocks: FrontmatterBlock[] = [];
      if (fact.created_at) blocks.push({ key: 'created', lines: scalarLines('created', fact.created_at) });
      if (fact.updated_at) blocks.push({ key: 'updated', lines: scalarLines('updated', fact.updated_at) });
      blocks.push(
        { key: 'anf_id', lines: scalarLines('anf_id', fact.id) },
        { key: 'anf_kind', lines: scalarLines('anf_kind', 'fact') },
        { key: 'anf_category', lines: scalarLines('anf_category', fact.category) },
        { key: 'anf_hash', lines: scalarLines('anf_hash', hasher(fact.fact)) },
        { key: 'anf_provenance', lines: provenanceLines(
          fact.source || fact.origin
            ? [{ source: fact.source ?? fact.origin!, at: fact.created_at }]
            : []) },
      );
      if (fact.source) blocks.push({ key: 'anf_source', lines: scalarLines('anf_source', fact.source) });
      if (fact.origin) blocks.push({ key: 'anf_origin', lines: scalarLines('anf_origin', fact.origin) });
      files.push({ path: `${folder}/${basename}.md`, text: render(blocks, fact.fact) });
      counts.facts++;
    }
  }

  if (scope.templates) {
    for (const [name, text] of Object.entries(VAULT_TEMPLATES)) {
      files.push({ path: `Templates/${name}.md`, text });
      counts.templates++;
    }
  }

  const scopeLine = (Object.entries(scope) as [keyof ExportScope, boolean][])
    .map(([key, on]) => `${key}: ${on ? 'included' : 'left out'}`).join(', ');
  files.unshift({
    path: 'AnF Vault.md',
    text: `# AnF Vault\n\nExported ${now}. Scope — ${scopeLine}.\n\n` +
      `Notes ${counts.notes}, daily ${counts.daily}, memory facts ${counts.facts}, ` +
      `templates ${counts.templates}, history ${counts.history}, sources ${counts.sources}.\n\n` +
      `${PLAINTEXT_WARNING}\n\n## Notes\n\n${indexLinks.join('\n') || 'No notes in this export.'}\n` +
      (unresolved.size
        ? `\n## Unresolved links\n\nLinks with no note yet — breadcrumbs, not errors:\n\n${[...unresolved].sort().map((l) => `- [[${l}]]`).join('\n')}\n`
        : ''),
  });
  return { files, scope, warning: PLAINTEXT_WARNING, counts };
}

// --------------------------------------------------------------------- diff
export interface DiffLine { type: 'same' | 'add' | 'remove'; text: string }
export interface LineDiff {
  kind: 'lines' | 'summary';
  lines: DiffLine[];
  added: number;
  removed: number;
  /** Set when the size cap forced a summary — stated, never hidden. */
  note?: string;
}

const DIFF_CELL_CAP = 160_000;

/** Bounded line diff. Over the cap it says so instead of pretending. */
export function diffLines(before: string, after: string): LineDiff {
  const a = before.replace(/\r\n/g, '\n').split('\n');
  const b = after.replace(/\r\n/g, '\n').split('\n');
  if (a.length * b.length > DIFF_CELL_CAP) {
    let head = 0;
    while (head < a.length && head < b.length && a[head] === b[head]) head++;
    let tail = 0;
    while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
    return {
      kind: 'summary', lines: [],
      removed: a.length - head - tail, added: b.length - head - tail,
      note: `Too large for a line-by-line diff (${a.length} vs ${b.length} lines). ` +
        `The change sits between line ${head + 1} and the last ${tail} unchanged lines.`,
    };
  }
  const dp: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const lines: DiffLine[] = [];
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { lines.push({ type: 'same', text: a[i] }); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { lines.push({ type: 'remove', text: a[i] }); i++; }
    else { lines.push({ type: 'add', text: b[j] }); j++; }
  }
  while (i < a.length) lines.push({ type: 'remove', text: a[i++] });
  while (j < b.length) lines.push({ type: 'add', text: b[j++] });
  return {
    kind: 'lines', lines,
    added: lines.filter((l) => l.type === 'add').length,
    removed: lines.filter((l) => l.type === 'remove').length,
  };
}

/** The only shape an agent edit may take: a proposal, never a write. */
export interface ProposedEdit {
  before: string; after: string; why: string; diff: LineDiff;
  changed: boolean; requiresApproval: true;
}
export function proposeEdit(current: string, next: string, why: string): ProposedEdit {
  return {
    before: current, after: next, why, diff: diffLines(current, next),
    changed: current !== next, requiresApproval: true,
  };
}
/** Approval is an explicit true from the user; anything else keeps theirs. */
export function applyProposedEdit(proposal: ProposedEdit, approved: boolean): string {
  return approved === true ? proposal.after : proposal.before;
}

// ------------------------------------------------------------------- import
export type PlanAction = 'create' | 'update' | 'unchanged' | 'conflict' | 'skip';
export interface PlanEntry {
  path: string;
  action: PlanAction;
  itemKind: 'note' | 'fact';
  /** Matched or proposed id, when the entry is writable. */
  id?: string;
  name?: string;
  reason?: string;
  diff?: LineDiff;
  note?: VaultNote;
  fact?: VaultFact;
  /**
   * Id a keep-both copy would get, so the plan is fully inspectable.
   * Absent when that id is already taken — keep-both then writes nothing
   * rather than overwriting whoever holds it.
   */
  copyId?: string;
  /** Why keep-both is unavailable, when it is. */
  copyUnavailable?: string;
}
export interface ImportPlan {
  entries: PlanEntry[];
  counts: Record<PlanAction, number>;
  /** The dry-run report, one line per file. */
  report: string;
}

/**
 * One spelling per file. Backslashes, repeated slashes, and `.` segments
 * collapse, and the path is NFC-normalized, so the same file cannot enter
 * a plan twice under two spellings. `..` and hidden segments are kept on
 * purpose: they are what `skipReason` has to see.
 */
function normalizePath(path: string): string {
  return path.replace(/\\/g, '/').normalize('NFC')
    .split('/').filter((part) => part !== '' && part !== '.').join('/');
}

/**
 * Duplicate key, blunter than the path itself: case folds (Windows and
 * macOS folders are case-insensitive) and trailing dots/spaces per segment
 * drop, because Windows drops them too — `Notes/A.md.` is `Notes/A.md`
 * there, not a second note.
 */
function pathKey(path: string): string {
  return path.split('/').map((part) => part.replace(/[. ]+$/, '')).join('/').toLowerCase();
}

function skipReason(rawPath: string, path: string, text: string, bytes: number): string | null {
  const raw = rawPath.replace(/\\/g, '/');
  if (raw.startsWith('/') || /^[A-Za-z]:/.test(raw) || path.split('/').includes('..')) {
    return 'path escapes the vault folder';
  }
  if (path.split('/').some((part) => part.startsWith('.'))) return 'hidden or app-config folder';
  if (!/\.md$/i.test(path)) return 'not a Markdown file';
  if (text.includes('\u0000')) return 'binary content';
  if (bytes > MAX_NOTE_BYTES) return 'larger than the 2 MB note limit';
  if (pathKey(path) === pathKey('AnF Vault.md')) return 'export index, not a note';
  return null;
}

/**
 * UTF-8 size without encoding a huge file just to refuse it: UTF-8 bytes
 * are never fewer than UTF-16 units, so an over-long text is already over
 * any cap its length alone breaks.
 */
function byteSize(text: string, cap: number): number {
  return text.length > cap ? text.length : new TextEncoder().encode(text).length;
}

/**
 * Dry run. Matches by `anf_id`, else by exact name, else creates. A foreign
 * folder (no `anf_id` anywhere) imports as creates; a foreign file whose
 * name matches a different current note is a conflict, never an overwrite.
 * Nothing here writes, and no entry is ever a delete.
 *
 * Deterministic ids are checked against the store, never trusted. A create
 * id is a hash of path and text, so re-importing a file whose note was
 * since renamed and edited would propose the very id that note now holds;
 * calling that a create would overwrite the edit on apply. A proposed id
 * already in the store is unchanged (same text) or a conflict (different),
 * an id held by the other kind is skipped, and a keep-both copy id already
 * taken makes keep-both unavailable for that file. Within one plan the
 * first file to claim a normalized path or a target id (primary or copy)
 * wins and later claimants are skipped, so one import can never write the
 * same item twice. Whole-import file and byte caps apply on top of the
 * per-file limit; `limits` may lower them, never raise them.
 */
export function planImport(
  files: VaultFile[],
  current: { notes?: VaultNote[]; facts?: VaultFact[] },
  options: { hasher: Hasher; limits?: { files?: number; bytes?: number } },
): ImportPlan {
  const { hasher } = options;
  const notes = current.notes ?? [];
  const facts = current.facts ?? [];
  const entries: PlanEntry[] = [];
  const limit = (value: number | undefined, max: number) =>
    value === undefined || !Number.isFinite(value) ? max : Math.max(0, Math.min(max, Math.floor(value)));
  const filesCap = limit(options.limits?.files, MAX_IMPORT_FILES);
  const bytesCap = limit(options.limits?.bytes, MAX_IMPORT_BYTES);
  const seenPaths = new Set<string>();
  const seenIds = new Set<string>();
  const idInStore = (id: string) => notes.some((n) => n.id === id) || facts.some((f) => f.id === id);
  const copyFields = (id: string, copyId: string) =>
    copyId === id || idInStore(copyId)
      ? { copyUnavailable: 'the keep-both copy id is already taken, so keep-both would overwrite it' }
      : { copyId };
  /** Last gate before an entry joins the plan: no target id is claimed twice. */
  const admit = (entry: PlanEntry, derivedMatch: boolean) => {
    if (derivedMatch) {
      entry.reason = entry.action === 'unchanged'
        ? 'already in the store under the id this file would create'
        : 'the id this file would create is already in the store with different text';
    }
    const targets = [entry.id, entry.copyId].filter((id): id is string => Boolean(id));
    if (targets.some((id) => seenIds.has(id))) {
      entries.push({
        path: entry.path, action: 'skip', itemKind: entry.itemKind, name: entry.name,
        reason: 'duplicate target id in this import — an earlier file already claims it',
      });
      return;
    }
    for (const id of targets) seenIds.add(id);
    entries.push(entry);
  };
  let totalBytes = 0;
  let bytesFull = false;

  for (let index = 0; index < files.length; index++) {
    if (index >= filesCap) {
      entries.push({
        path: '(import)', action: 'skip', itemKind: 'note',
        reason: `${files.length - index} file(s) beyond the ${filesCap}-file import limit, not read`,
      });
      break;
    }
    const file = files[index];
    const path = normalizePath(file.path);
    const bytes = bytesFull ? 0 : byteSize(file.text, MAX_NOTE_BYTES);
    if (bytesFull || totalBytes + bytes > bytesCap) {
      bytesFull = true;
      entries.push({ path, action: 'skip', itemKind: 'note', reason: 'beyond the total import size limit, not read' });
      continue;
    }
    totalBytes += bytes;
    if (seenPaths.has(pathKey(path))) {
      entries.push({
        path, action: 'skip', itemKind: 'note',
        reason: 'duplicate path in this import — an earlier file already claims it',
      });
      continue;
    }
    seenPaths.add(pathKey(path));
    const skip = skipReason(file.path, path, file.text, bytes);
    if (skip) { entries.push({ path, action: 'skip', itemKind: 'note', reason: skip }); continue; }

    const parsed = parseFrontmatter(file.text);
    const blocks = parsed.blocks ?? [];
    const kind = blockScalar(find(blocks, 'anf_kind'));
    if (kind === 'source' || kind === 'history' || kind === 'template' || pathKey(path).startsWith('templates/')) {
      entries.push({ path, action: 'skip', itemKind: 'note', reason: `${kind ?? 'template'} file, not imported as a note` });
      continue;
    }
    const anfId = blockScalar(find(blocks, 'anf_id'));
    const baseHash = blockScalar(find(blocks, 'anf_hash'));

    if (kind === 'fact') {
      const factText = parsed.body.replace(/\n+$/, '');
      const proposedId = anfId ?? hasher(`anf-import-fact:${path}\n${factText}`);
      const existing = facts.find((f) => f.id === proposedId);
      if (!existing && notes.some((n) => n.id === proposedId)) {
        entries.push({ path, action: 'skip', itemKind: 'fact', reason: 'id already used by a note' });
        continue;
      }
      // Matched only by the id this file would create: no shared base may
      // be claimed, whatever hash the file carries — unchanged or conflict.
      const derivedMatch = !anfId && Boolean(existing);
      const fact: VaultFact = {
        id: proposedId,
        fact: factText,
        category: blockScalar(find(blocks, 'anf_category')) ?? 'general',
        created_at: blockScalar(find(blocks, 'created')),
        updated_at: blockScalar(find(blocks, 'updated')),
        source: blockScalar(find(blocks, 'anf_source')),
        origin: blockScalar(find(blocks, 'anf_origin')) ?? `import:${path}`,
      };
      admit(classify({
        path, itemKind: 'fact', id: fact.id, name: fact.category, fact,
        ...copyFields(fact.id, hasher(`anf-copy:${path}\n${factText}`)),
      }, existing?.fact, factText, derivedMatch ? undefined : baseHash, hasher, Boolean(existing)), derivedMatch);
      continue;
    }

    // Strip only our keys and the standard keys we generated; the rest of
    // the user's frontmatter goes back into the draft verbatim.
    const generated = new Set(blockList(find(blocks, 'anf_generated')));
    const kept = blocks.filter((b) => !b.key.startsWith('anf_') && !generated.has(b.key));
    const draft = kept.length ? render(kept, parsed.body) : parsed.body;
    const basename = path.split('/').pop()!.replace(/\.md$/i, '');
    const dailyFile = /^Daily\/(\d{4}-\d{2}-\d{2})\.md$/i.exec(path);
    const name = blockScalar(find(blocks, 'anf_name'))
      ?? (dailyFile && !anfId ? `Daily · ${dailyFile[1]}` : basename);
    const byName = notes.filter((n) => n.name.trim().toLocaleLowerCase() === name.trim().toLocaleLowerCase());
    const matched = (anfId ? notes.find((n) => n.id === anfId) : undefined)
      ?? (!anfId && byName.length === 1 ? byName[0] : undefined);
    if (!anfId && byName.length > 1) {
      entries.push({ path, action: 'skip', itemKind: 'note', name, reason: 'name matches more than one current note' });
      continue;
    }
    const proposedId = matched?.id ?? anfId ?? hasher(`anf-import:${path}\n${draft}`);
    const existing = matched ?? notes.find((n) => n.id === proposedId);
    if (!existing && facts.some((f) => f.id === proposedId)) {
      entries.push({ path, action: 'skip', itemKind: 'note', name, reason: 'id already used by a memory fact' });
      continue;
    }
    const derivedMatch = !matched && Boolean(existing);
    const note: VaultNote = {
      id: proposedId,
      name, draft,
      created: blockScalar(find(blocks, 'created')),
      updated: blockScalar(find(blocks, 'updated')),
      provenance: [...blockProvenance(find(blocks, 'anf_provenance')), { source: `import:${path}` }],
    };
    admit(classify({
      path, itemKind: 'note', id: note.id, name, note,
      ...copyFields(note.id, hasher(`anf-copy:${path}\n${draft}`)),
    }, existing?.draft, draft, derivedMatch ? undefined : baseHash, hasher, Boolean(existing)), derivedMatch);
  }

  const counts: Record<PlanAction, number> = { create: 0, update: 0, unchanged: 0, conflict: 0, skip: 0 };
  for (const entry of entries) counts[entry.action]++;
  const report = [
    `Dry run — nothing written. Create ${counts.create}, update ${counts.update}, ` +
    `unchanged ${counts.unchanged}, conflict ${counts.conflict}, skipped ${counts.skip}. ` +
    'Missing files never delete anything.',
    ...entries.map((e) => `${e.action}: ${e.path}${e.reason ? ` (${e.reason})` : ''}`),
  ].join('\n');
  return { entries, counts, report };
}

function classify(
  entry: Omit<PlanEntry, 'action'>,
  currentText: string | undefined,
  incomingText: string,
  baseHash: string | undefined,
  hasher: Hasher,
  matched: boolean,
): PlanEntry {
  if (!matched || currentText === undefined) return { ...entry, action: 'create' };
  if (currentText === incomingText) return { ...entry, action: 'unchanged' };
  const diff = diffLines(currentText, incomingText);
  if (baseHash && hasher(currentText) === baseHash) {
    return { ...entry, action: 'update', diff, reason: 'only the file changed since export' };
  }
  if (baseHash && hasher(incomingText) === baseHash) {
    return { ...entry, action: 'unchanged', reason: 'file unchanged since export; current copy is newer' };
  }
  return {
    ...entry, action: 'conflict', diff,
    reason: baseHash ? 'both sides changed since export' : 'same name, different text, no shared base',
  };
}

export type ImportDecision = 'approve' | 'keep-mine' | 'take-file' | 'keep-both';

/**
 * The exact writes the user approved, and nothing else. No decisions means
 * no writes. A plain `approve` on a conflict still keeps the current copy:
 * taking the file or keeping both must be said out loud, per file.
 *
 * Decisions are an exact allowlist per action, checked at runtime because
 * they can arrive as JSON the types never saw: create/update write only on
 * `approve`, a conflict only on `take-file` or `keep-both` (and keep-both
 * only with a copy id the plan could still claim), unchanged/skip never.
 * Anything else — a typo, `true`, "yes", a decision meant for another
 * action — writes nothing. Unrecognised must never read as consent.
 */
export function applyPlan(
  plan: ImportPlan,
  decisions: Record<string, ImportDecision> = {},
): { notes: VaultNote[]; facts: VaultFact[] } {
  const notes: VaultNote[] = [];
  const facts: VaultFact[] = [];
  // planImport already refuses duplicate targets; refuse them again here,
  // so even a plan assembled elsewhere cannot write one item twice.
  const written = new Set<string>();
  for (const entry of plan.entries) {
    const decision = decisions[entry.path];
    // A plan can come back through JSON too: a copy id that is not a
    // non-empty string distinct from the item's own id is no copy id.
    const both = entry.action === 'conflict' && decision === 'keep-both'
      && typeof entry.copyId === 'string' && entry.copyId.length > 0 && entry.copyId !== entry.id;
    const writable = ((entry.action === 'create' || entry.action === 'update') && decision === 'approve')
      || (entry.action === 'conflict' && decision === 'take-file')
      || both;
    if (!writable) continue;
    const note = entry.note
      ? (both ? { ...entry.note, id: entry.copyId!, name: `${entry.note.name} (imported copy)` } : entry.note)
      : undefined;
    const fact = !note && entry.fact
      ? (both ? { ...entry.fact, id: entry.copyId! } : entry.fact)
      : undefined;
    const writeId = note?.id ?? fact?.id;
    if (typeof writeId !== 'string' || !writeId || written.has(writeId)) continue;
    written.add(writeId);
    if (note) notes.push(note); else if (fact) facts.push(fact);
  }
  return { notes, facts };
}
