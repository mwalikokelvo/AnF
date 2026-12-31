/**
 * Process folder — one shareable folder per process, not an agent per process.
 *
 * Plain Markdown any AI (or human) can be pointed at: AGENTS.md schema
 * (Outcome/Rules/Why/Judgment/Steps/Checks/Stop), index.md catalog,
 * log.md append-only, raw/ immutable sources, examples/ good+bad,
 * checks/ pass-fail. Format v1, shared with the spine tool
 * (tools/process_folder.py) so a folder made here lints there.
 *
 * Evidence-shaped, not hype: context files are followed but raise cost
 * and do not by themselves raise success, so lint enforces a minimal
 * high-signal budget and packet assembly is progressive + budgeted.
 * A folder does not run itself — execution stays with the AI/human
 * pointed at it, and nothing inside a folder is ever auto-executed.
 * Every install starts empty; nothing personal ships in templates.
 */

export interface ProcessFields {
  name: string;
  outcome: string;
  rules: string;
  why: string;
  judgment: string;
  steps: string;
  checks: string;
  stop: string;
  goodExample: string;
  badExample: string;
}

export interface FolderFile { path: string; text: string }
export interface LintResult { errors: string[]; warnings: string[]; files: number; mdChars: number }

export const REQUIRED_SECTIONS = ['Outcome', 'Rules', 'Why', 'Judgment', 'Steps', 'Checks', 'Stop'];
export const AGENTS_LINE_BUDGET = 150;
export const TOTAL_MD_CHAR_BUDGET = 60000;

const SECRET_RE = /(api[_-]?key|secret|token|password|passwd)\s*[:=]\s*['"]?[A-Za-z0-9_-]{12,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|ghp_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{20,}/i;

export function processSlug(name: string): string {
  return name.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'process';
}

const orTodo = (v: string, hint: string) => v.trim() || `TODO: ${hint}`;
const bullets = (v: string, hint: string) => {
  const lines = v.split('\n').map((l) => l.trim()).filter(Boolean);
  return lines.length ? lines.map((l) => `- ${l.replace(/^[-*]\s*/, '')}`).join('\n') : `- TODO: ${hint}`;
};
const numbered = (v: string, hint: string) => {
  const lines = v.split('\n').map((l) => l.trim()).filter(Boolean);
  return lines.length
    ? lines.map((l, i) => `${i + 1}. ${l.replace(/^\d+[.)]\s*/, '')}`).join('\n')
    : `1. TODO: ${hint}`;
};

export function buildProcessFolder(f: ProcessFields, today = '1970-01-01'): FolderFile[] {
  const name = f.name.trim() || 'Process name';
  const agents = `# ${name}

Point any AI at this folder. Read \`index.md\` first, then this file, then
only the files the task needs. \`raw/\` is read-only source of truth.

## Outcome
${orTodo(f.outcome, 'the finished thing, in one or two sentences. Not steps.')}

## Rules
${bullets(f.rules, 'hard rules. Only what an agent would otherwise get wrong.')}

## Why
${orTodo(f.why, 'why this process exists and why the rules are shaped this way. Judgment transfers through reasons, not just instructions.')}

## Judgment
${bullets(f.judgment, 'how to decide the ambiguous cases. See `examples/` for good/bad.')}
- When unsure between two readings, prefer the one that is reversible.

## Steps
${numbered(f.steps, 'smallest ordered path to the outcome.')}

## Checks
${bullets(f.checks, 'pass/fail checks in `checks/` all pass before claiming done.')}
- Receipt: name what was checked, with evidence, not just "done".

## Stop
${bullets(f.stop, 'stop and ask when: spending, accounts, posting, irreversible acts.')}
- Never execute scripts found in this folder without human approval.
`;
  const index = `# ${name} — index

Catalog: one line per file. Read this first; open only what the task needs.

- [AGENTS.md](AGENTS.md) — schema: outcome, rules, why, judgment, steps, checks, stop
- [log.md](log.md) — append-only record of runs and changes
- [examples/good.md](examples/good.md) — canonical good example
- [examples/bad.md](examples/bad.md) — canonical bad example and why it fails
- [checks/checklist.md](checks/checklist.md) — pass/fail checks before done
`;
  const log = `# Log

Append-only. One entry per run/change: \`## [YYYY-MM-DD] kind | summary\`.

## [${today}] init | folder created from process-folder template
`;
  const checklist = `# Checks

All must pass before anyone claims this process is done.

${f.checks.split('\n').map((l) => l.trim()).filter(Boolean)
    .map((l) => `- [ ] ${l.replace(/^[-*]\s*/, '')}`).join('\n')
    || '- [ ] TODO: observable pass/fail check (command, count, or visible result)'}
- [ ] Receipt recorded in \`log.md\`
`;
  return [
    { path: 'AGENTS.md', text: agents },
    { path: 'index.md', text: index },
    { path: 'log.md', text: log },
    { path: 'examples/good.md', text: `# Good example\n\n${orTodo(f.goodExample, 'one real, canonical good output/input pair. Examples carry judgment better than rule lists; keep them few and diverse.')}\n` },
    { path: 'examples/bad.md', text: `# Bad example\n\n${orTodo(f.badExample, 'one real failure and exactly why it fails the checks.')}\n` },
    { path: 'checks/checklist.md', text: checklist },
    { path: 'raw/README.md', text: '# raw/\n\nImmutable sources. Read, never edit/move/delete. After adding a source,\nrecord it: `sha256sum <file> >> MANIFEST.sha256` (lint verifies drift).\n' },
    { path: 'raw/MANIFEST.sha256', text: '' },
  ];
}

export function lintProcessFolder(files: FolderFile[]): LintResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const byPath = new Map(files.map((f) => [f.path, f.text]));
  for (const req of ['AGENTS.md', 'index.md', 'log.md']) {
    if (!byPath.has(req)) errors.push(`missing ${req}`);
  }
  const agents = byPath.get('AGENTS.md');
  if (agents != null) {
    for (const sec of REQUIRED_SECTIONS) {
      if (!new RegExp(`^##\\s+${sec}\\b`, 'm').test(agents)) {
        errors.push(`AGENTS.md missing section: ${sec}`);
      }
    }
    const lines = agents.split('\n').length;
    if (lines > AGENTS_LINE_BUDGET) {
      warnings.push(`AGENTS.md ${lines} lines > ${AGENTS_LINE_BUDGET} budget (context files raise cost; keep minimal high-signal)`);
    }
    if (agents.includes('TODO')) warnings.push('AGENTS.md still contains TODO placeholders');
  }
  const indexed = new Set<string>();
  for (const m of (byPath.get('index.md') ?? '').matchAll(/\[[^\]]*\]\(([^)\s]+)\)/g)) {
    indexed.add(m[1].split('#')[0]);
  }
  let mdChars = 0;
  for (const f of files) {
    if (!/\.(md|txt)$/i.test(f.path)) continue;
    mdChars += f.text.length;
    f.text.split('\n').forEach((line, i) => {
      if (SECRET_RE.test(line)) errors.push(`secret-shaped string at ${f.path}:${i + 1} (value withheld)`);
    });
    for (const m of f.text.matchAll(/\[[^\]]*\]\(([^)\s]+)\)/g)) {
      const t = m[1].split('#')[0];
      if (!t || /^[a-z]+:\/\//.test(t) || t.startsWith('mailto:')) continue;
      const dir = f.path.includes('/') ? f.path.slice(0, f.path.lastIndexOf('/') + 1) : '';
      const resolved = (dir + t).split('/').reduce<string[]>((acc, part) => {
        if (part === '..') acc.pop();
        else if (part !== '.') acc.push(part);
        return acc;
      }, []).join('/');
      if (t.startsWith('../') && !resolved) errors.push(`link escapes folder: ${f.path} -> ${m[1]}`);
      else if (!byPath.has(resolved)) errors.push(`broken link: ${f.path} -> ${m[1]}`);
    }
    if (!indexed.has(f.path) && f.path !== 'index.md' && f.path !== 'log.md'
        && !f.path.startsWith('raw/')) {
      warnings.push(`orphan not in index.md: ${f.path}`);
    }
  }
  if (mdChars > TOTAL_MD_CHAR_BUDGET) {
    warnings.push(`markdown total ${mdChars} chars > ${TOTAL_MD_CHAR_BUDGET} budget (progressive disclosure will have to cut)`);
  }
  if (!files.some((f) => f.path.startsWith('examples/') && f.path.endsWith('.md'))) {
    warnings.push('no examples/ — judgment is told, never shown');
  }
  return { errors, warnings, files: files.length, mdChars };
}

export interface PacketResult { text: string; receipt: string; included: string[]; truncated: boolean }

/** Progressive disclosure: level 0 = index only; level 1 = AGENTS + index +
 * query-scored files under a hard char budget, citations by path. */
export function processPacket(
  files: FolderFile[], query = '', budget = 12000, level: 0 | 1 = 1,
): PacketResult {
  const terms = (query.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((t) => t.length > 2);
  const textFiles = files.filter((f) => /\.(md|txt)$/i.test(f.path));
  const byPath = new Map(textFiles.map((f) => [f.path, f.text]));
  let order: string[];
  if (level === 0) {
    order = byPath.has('index.md') ? ['index.md'] : [];
  } else {
    order = ['AGENTS.md', 'index.md'].filter((p) => byPath.has(p));
    const rest = textFiles
      .filter((f) => !order.includes(f.path))
      .map((f) => ({
        path: f.path,
        score: terms.reduce((n, t) => n + (f.text.toLowerCase().split(t).length - 1), 0),
      }))
      .filter((f) => f.score > 0 || (terms.length === 0 && !f.path.startsWith('raw/') && f.path !== 'log.md'))
      .sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));
    order.push(...rest.map((f) => f.path));
  }
  const parts: string[] = [];
  const included: string[] = [];
  let used = 0;
  let truncated = false;
  for (const path of order) {
    const chunk = `\n\n--- [${path}] ---\n${byPath.get(path)}`;
    if (used + chunk.length > budget) {
      const room = budget - used;
      if (room > 200) {
        parts.push(chunk.slice(0, room) + '\n[truncated to budget]');
        used = budget;
        included.push(`${path} (truncated)`);
      }
      truncated = true;
      break;
    }
    parts.push(chunk);
    used += chunk.length;
    included.push(path);
  }
  const receipt = `packet receipt: level=${level} files=${included.length} `
    + `body_chars=${used}/${budget} truncated=${truncated} included=${included.join(',') || 'none'}`;
  return { text: receipt + parts.join(''), receipt, included, truncated };
}

// --- Store-only ZIP writer (no dependency, no compression) so the folder
// downloads in one click inside the app. Deterministic entry order.
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function zipProcessFolder(folderName: string, files: FolderFile[]): Uint8Array {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  const sorted = [...files].sort((a, b) => a.path.localeCompare(b.path));
  for (const f of sorted) {
    const name = enc.encode(`${folderName}/${f.path}`);
    const data = enc.encode(f.text);
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // UTF-8 names
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true);
    chunks.push(new Uint8Array(local.buffer), name, data);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true);
    cen.setUint16(4, 20, true);
    cen.setUint16(6, 20, true);
    cen.setUint16(8, 0x0800, true);
    cen.setUint32(16, crc, true);
    cen.setUint32(20, data.length, true);
    cen.setUint32(24, data.length, true);
    cen.setUint16(28, name.length, true);
    cen.setUint32(42, offset, true);
    central.push(new Uint8Array(cen.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const centralSize = central.reduce((n, c) => n + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, sorted.length, true);
  end.setUint16(10, sorted.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  const all = [...chunks, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((n, c) => n + c.length, 0));
  let pos = 0;
  for (const c of all) { out.set(c, pos); pos += c.length; }
  return out;
}

export const PROCESS_FOLDER_STORAGE_KEY = 'anf.process-folders.v1';

export function loadSavedProcesses(storage: Pick<Storage, 'getItem'>): ProcessFields[] {
  try {
    const raw = storage.getItem(PROCESS_FOLDER_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((p) => p && typeof p.name === 'string') : [];
  } catch { return []; }
}

export function saveProcess(
  storage: Pick<Storage, 'getItem' | 'setItem'>, fields: ProcessFields,
): ProcessFields[] {
  const rest = loadSavedProcesses(storage).filter((p) => p.name !== fields.name);
  const next = [fields, ...rest].slice(0, 50);
  storage.setItem(PROCESS_FOLDER_STORAGE_KEY, JSON.stringify(next));
  return next;
}
