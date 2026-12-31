// Agent control room core — original, local only.
//
// Sessions with a validated status machine grouped Needs attention /
// Working / Pinned / Idle & done; an ACP agent registry (stdio command,
// HTTP endpoint, or built-in mock) with an initialize-handshake test;
// unified-diff parsing with per-file included/pending; delegation
// receipts. State persists through a storage adapter the panel hands in
// (localStorage in the app); this module never touches the network
// except the explicit HTTP handshake test the user taps.
//
// Honest limits: the mock answers in-process and is labelled mock in
// every verdict. A stdio command cannot be spawned from the webview, so
// testing a stdio agent here returns a labelled manual result — use a
// desktop runner for a real stdio handshake. Registering an agent does
// not run tasks on it; a passing handshake proves only that something
// answered `initialize` at test time.

export type SessionStatus =
  | 'needs_attention' | 'working' | 'idle' | 'done' | 'failed';
export type GroupKey = 'needs_attention' | 'working' | 'pinned' | 'idle_done';
export type Transport = 'stdio' | 'http' | 'mock';

export interface Transition {
  from: SessionStatus | null; to: SessionStatus; at: number; note: string;
}
export interface ControlSession {
  id: string; title: string; agent: string; task: string;
  status: SessionStatus; pinned: boolean; evidence: string;
  diff: string; included: string[] | null; // null = all files included
  history: Transition[]; created: number; updated: number;
}
export interface TestVerdict {
  ok: boolean; mock: boolean; manual?: boolean;
  detail: string; agentName?: string; protocolVersion?: unknown;
  at: number; ms: number;
}
export interface RegisteredAgent {
  id: string; name: string; transport: Transport; target: string;
  lastTest: TestVerdict | null; created: number;
}
export interface ControlRoomState {
  sessions: ControlSession[]; agents: RegisteredAgent[];
}
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const STATUSES: SessionStatus[] =
  ['needs_attention', 'working', 'idle', 'done', 'failed'];
export const TRANSITIONS: Record<SessionStatus, SessionStatus[]> = {
  idle: ['working', 'needs_attention'],
  working: ['needs_attention', 'idle', 'done', 'failed'],
  needs_attention: ['working', 'idle', 'done', 'failed'],
  done: ['working'],
  failed: ['working', 'idle'],
};
export const STORAGE_KEY = 'anf-agent-control-room-v1';
export const MAX_DIFF_CHARS = 500_000;
export const MAX_FILES = 200;
export const MAX_LINES_PER_FILE = 400;

const clean = (v: unknown, cap: number): string =>
  // Single-line fields: newlines would let a title spoof receipt lines.
  (typeof v === 'string' ? v : '').split(/\s+/).filter(Boolean)
    .join(' ').slice(0, cap);
const uid = (prefix: string): string =>
  prefix + Math.random().toString(36).slice(2, 10) +
  Date.now().toString(36);

export function emptyState(): ControlRoomState {
  return { sessions: [], agents: [] };
}

export function loadState(storage: StorageLike): ControlRoomState {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw) as Partial<ControlRoomState>;
    return {
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      agents: Array.isArray(parsed.agents) ? parsed.agents : [],
    };
  } catch {
    return emptyState();
  }
}

export function saveState(storage: StorageLike, state: ControlRoomState): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function groupOf(s: ControlSession): GroupKey {
  if (s.pinned) return 'pinned';
  if (s.status === 'needs_attention' || s.status === 'working') {
    return s.status;
  }
  return 'idle_done';
}

export function board(state: ControlRoomState):
    Record<GroupKey, ControlSession[]> {
  const groups: Record<GroupKey, ControlSession[]> = {
    needs_attention: [], working: [], pinned: [], idle_done: [],
  };
  for (const s of [...state.sessions].sort((a, b) => b.updated - a.updated)) {
    groups[groupOf(s)].push(s);
  }
  return groups;
}

function findSession(state: ControlRoomState, id: string): ControlSession {
  const s = state.sessions.find((x) => x.id === id);
  if (!s) throw new Error('unknown session');
  return s;
}

export function createSession(
  state: ControlRoomState,
  input: { title: string; agent?: string; task?: string;
           status?: SessionStatus; pinned?: boolean },
  now = Date.now(),
): ControlSession {
  const title = clean(input.title, 200);
  if (!title) throw new Error('session title required');
  const status = input.status ?? 'working';
  if (!STATUSES.includes(status)) throw new Error('unknown status');
  const s: ControlSession = {
    id: uid('crs_'), title, agent: clean(input.agent, 120),
    task: clean(input.task, 2000), status, pinned: input.pinned === true,
    evidence: '', diff: '', included: null,
    history: [{ from: null, to: status, at: now, note: 'created' }],
    created: now, updated: now,
  };
  state.sessions.push(s);
  return s;
}

export function transitionSession(
  state: ControlRoomState, id: string, target: SessionStatus,
  note = '', evidence = '', now = Date.now(),
): ControlSession {
  const s = findSession(state, id);
  if (!STATUSES.includes(target)) throw new Error('unknown status');
  if (target !== s.status && !TRANSITIONS[s.status].includes(target)) {
    throw new Error(
      `cannot move ${s.status} -> ${target}; allowed: ` +
      TRANSITIONS[s.status].join(', '));
  }
  s.history.push({ from: s.status, to: target, at: now,
                   note: clean(note, 300) });
  s.history = s.history.slice(-100);
  s.status = target;
  if (clean(evidence, 4000)) s.evidence = clean(evidence, 4000);
  s.updated = now;
  return s;
}

export function setPinned(
  state: ControlRoomState, id: string, pinned: boolean,
  now = Date.now(),
): ControlSession {
  const s = findSession(state, id);
  s.pinned = pinned === true;
  s.updated = now;
  return s;
}

export function deleteSession(state: ControlRoomState, id: string): void {
  findSession(state, id);
  state.sessions = state.sessions.filter((s) => s.id !== id);
}

// ------------------------------------------------------------------- diffs
export interface DiffLine { kind: 'add' | 'del' | 'context' | 'hunk' | 'meta';
                            text: string }
export interface DiffFile {
  path: string; oldPath: string; additions: number; deletions: number;
  binary: boolean; truncated: boolean; lines: DiffLine[];
}
export interface ParsedDiff {
  files: DiffFile[]; additions: number; deletions: number;
}

const HUNK = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;

export function parseDiff(text: string): ParsedDiff {
  if (!text || !text.trim()) throw new Error('diff text required');
  if (text.length > MAX_DIFF_CHARS) {
    throw new Error(`diff over ${MAX_DIFF_CHARS} chars; split it`);
  }
  const files: DiffFile[] = [];
  const holder: { current: DiffFile | null } = { current: null };
  let oldLeft = 0, newLeft = 0;
  const newFile = (oldPath: string, path: string) => {
    if (files.length >= MAX_FILES) {
      throw new Error(`diff over ${MAX_FILES} files; split it`);
    }
    holder.current = { path, oldPath, additions: 0, deletions: 0,
                binary: false, truncated: false, lines: [] };
    files.push(holder.current);
  };
  const addLine = (kind: DiffLine['kind'], content: string) => {
    if (!holder.current) return;
    if (kind === 'add') holder.current.additions += 1;
    if (kind === 'del') holder.current.deletions += 1;
    if (holder.current.lines.length < MAX_LINES_PER_FILE) {
      holder.current.lines.push({ kind, text: content.slice(0, 500) });
    } else {
      holder.current.truncated = true;
    }
  };
  for (const raw of text.split('\n')) {
    if ((oldLeft > 0 || newLeft > 0) && holder.current) {
      // Inside a hunk, ---/+++ are content, never headers.
      if (raw.startsWith('+')) { addLine('add', raw.slice(1)); newLeft -= 1; }
      else if (raw.startsWith('-')) { addLine('del', raw.slice(1)); oldLeft -= 1; }
      else if (raw.startsWith('\\')) addLine('meta', raw);
      else {
        addLine('context', raw.startsWith(' ') ? raw.slice(1) : raw);
        oldLeft -= 1; newLeft -= 1;
      }
      continue;
    }
    if (raw.startsWith('diff --git ')) {
      const parts = raw.split(' ');
      const old = parts[2]?.startsWith('a/') ? parts[2].slice(2) : '';
      const next = parts[3]?.startsWith('b/') ? parts[3].slice(2) : old;
      newFile(old, next);
      continue;
    }
    if (raw.startsWith('--- ')) {
      const path = raw.slice(4).trim();
      const open = holder.current;
      if (!open || open.lines.length) {
        newFile(path === '/dev/null' ? '' : path.replace(/^a\//, ''), '');
      } else if (path !== '/dev/null') {
        open.oldPath = path.replace(/^a\//, '');
      }
      continue;
    }
    if (raw.startsWith('+++ ')) {
      const path = raw.slice(4).trim();
      if (!holder.current) newFile('', '');
      const open2 = holder.current;
      if (open2) {
        open2.path = path === '/dev/null'
          ? open2.oldPath : path.replace(/^b\//, '');
      }
      continue;
    }
    const cur = holder.current;
    if (!cur) continue;
    if (raw.startsWith('Binary files') || raw.startsWith('GIT binary patch')) {
      cur.binary = true;
      continue;
    }
    if (/^(index |new file|deleted file|similarity|rename |old mode|new mode)/
        .test(raw)) {
      if (raw.startsWith('rename to ')) cur.path = raw.slice(10).trim();
      if (raw.startsWith('rename from ')) {
        cur.oldPath = raw.slice(12).trim();
      }
      continue;
    }
    const m = HUNK.exec(raw);
    if (m) {
      addLine('hunk', raw);
      oldLeft = Number(m[2] ?? 1);
      newLeft = Number(m[4] ?? 1);
    } else if (raw.startsWith('+')) addLine('add', raw.slice(1));
    else if (raw.startsWith('-')) addLine('del', raw.slice(1));
    else if (raw.startsWith('\\')) addLine('meta', raw);
    else if (raw.startsWith(' ') || raw === '') {
      addLine('context', raw.slice(1));
    }
  }
  const kept = files.filter((f) => f.path || f.oldPath);
  if (!kept.length) throw new Error('no file diffs found in that text');
  for (const f of kept) f.path = f.path || f.oldPath;
  return {
    files: kept,
    additions: kept.reduce((n, f) => n + f.additions, 0),
    deletions: kept.reduce((n, f) => n + f.deletions, 0),
  };
}

export function attachDiff(
  state: ControlRoomState, id: string, diff: string, now = Date.now(),
): ParsedDiff {
  const s = findSession(state, id);
  const parsed = parseDiff(diff);
  s.diff = diff;
  s.included = null;
  s.updated = now;
  return parsed;
}

export function sessionDiff(state: ControlRoomState, id: string):
    ParsedDiff & { included: string[] } {
  const s = findSession(state, id);
  if (!s.diff) return { files: [], additions: 0, deletions: 0, included: [] };
  const parsed = parseDiff(s.diff);
  const included = s.included ?? parsed.files.map((f) => f.path);
  return { ...parsed, included };
}

export function setIncluded(
  state: ControlRoomState, id: string, included: string[],
  now = Date.now(),
): ParsedDiff & { included: string[] } {
  const s = findSession(state, id);
  if (!s.diff) throw new Error('attach a diff before choosing files');
  const paths = new Set(parseDiff(s.diff).files.map((f) => f.path));
  const unknown = included.filter((p) => !paths.has(p));
  if (unknown.length) throw new Error(`not in this diff: ${unknown[0]}`);
  s.included = [...new Set(included)].sort();
  s.updated = now;
  return sessionDiff(state, id);
}

// ------------------------------------------------------------- ACP registry
export function addAgent(
  state: ControlRoomState,
  input: { name: string; transport: Transport; target?: string },
  now = Date.now(),
): RegisteredAgent {
  const name = clean(input.name, 80);
  if (!name) throw new Error('agent name required');
  if (!['stdio', 'http', 'mock'].includes(input.transport)) {
    throw new Error('transport must be stdio, http or mock');
  }
  let target = clean(input.target, 500);
  if (input.transport === 'mock') target = 'synthetic-mock';
  else if (input.transport === 'stdio') {
    if (!target) throw new Error('stdio agent needs a command');
  } else {
    let url: URL;
    try { url = new URL(target); } catch {
      throw new Error('endpoint must be an http(s) URL');
    }
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname) {
      throw new Error('endpoint must be an http(s) URL');
    }
    if (url.username || url.password) {
      throw new Error('no credentials in the endpoint URL');
    }
  }
  if (state.agents.some((a) => a.name === name)) {
    throw new Error(`agent "${name}" already registered`);
  }
  const agent: RegisteredAgent = {
    id: uid('cra_'), name, transport: input.transport, target,
    lastTest: null, created: now,
  };
  state.agents.push(agent);
  return agent;
}

export function removeAgent(state: ControlRoomState, id: string): void {
  if (!state.agents.some((a) => a.id === id)) {
    throw new Error('unknown agent');
  }
  state.agents = state.agents.filter((a) => a.id !== id);
}

export function initializeRequest() {
  return {
    jsonrpc: '2.0', id: 1, method: 'initialize',
    params: {
      protocolVersion: 1, clientCapabilities: {},
      clientInfo: { name: 'agent-control-room', version: '1' },
    },
  };
}

export function judgeHandshake(payload: unknown, mock: boolean):
    Omit<TestVerdict, 'at' | 'ms'> {
  const label = mock ? 'mock (synthetic, in-process)' : 'real handshake';
  if (!payload || typeof payload !== 'object') {
    return { ok: false, mock, detail: `${label}: no JSON-RPC response object` };
  }
  const p = payload as { error?: unknown; result?: unknown };
  if (p.error) {
    const msg = (p.error as { message?: unknown })?.message ?? p.error;
    return { ok: false, mock,
             detail: `${label}: agent returned error: ${String(msg).slice(0, 200)}` };
  }
  if (!p.result || typeof p.result !== 'object') {
    return { ok: false, mock, detail: `${label}: response has no result object` };
  }
  const result = p.result as {
    protocolVersion?: unknown; agentInfo?: { name?: unknown };
  };
  const agentName = clean(result.agentInfo?.name, 80);
  return {
    ok: true, mock, agentName,
    protocolVersion: result.protocolVersion,
    detail: `${label}: initialize answered` +
      (agentName ? ` by ${agentName}` : ''),
  };
}

export type FetchLike = (
  url: string, init: { method: string; headers: Record<string, string>;
                       body: string; signal?: AbortSignal },
) => Promise<{ text(): Promise<string> }>;

export async function testAgent(
  state: ControlRoomState, id: string,
  fetchFn: FetchLike | null = null, now = Date.now(),
): Promise<TestVerdict> {
  const agent = state.agents.find((a) => a.id === id);
  if (!agent) throw new Error('unknown agent');
  const started = Date.now();
  let verdict: Omit<TestVerdict, 'at' | 'ms'>;
  if (agent.transport === 'mock') {
    verdict = judgeHandshake({
      jsonrpc: '2.0', id: 1,
      result: { protocolVersion: 1,
                agentInfo: { name: 'synthetic-mock' },
                agentCapabilities: {} },
    }, true);
  } else if (agent.transport === 'stdio') {
    verdict = {
      ok: false, mock: false, manual: true,
      detail: 'manual: a stdio command cannot run inside this app; ' +
        'test it from a desktop runner — not verified here',
    };
  } else {
    const doFetch = fetchFn ??
      (typeof fetch !== 'undefined' ? (fetch as unknown as FetchLike) : null);
    if (!doFetch) {
      verdict = { ok: false, mock: false, manual: true,
                  detail: 'manual: no fetch available in this surface' };
    } else {
      try {
        const controller = typeof AbortController !== 'undefined'
          ? new AbortController() : null;
        const timer = controller
          ? setTimeout(() => controller.abort(), 6000) : null;
        const resp = await doFetch(agent.target, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json',
                     Accept: 'application/json' },
          body: JSON.stringify(initializeRequest()),
          ...(controller ? { signal: controller.signal } : {}),
        });
        if (timer) clearTimeout(timer);
        const raw = await resp.text();
        if (raw.length > 65_536) {
          verdict = { ok: false, mock: false,
                      detail: 'real handshake: response over size cap' };
        } else {
          try {
            verdict = judgeHandshake(JSON.parse(raw), false);
          } catch {
            verdict = { ok: false, mock: false,
                        detail: 'real handshake: reply was not JSON-RPC' };
          }
        }
      } catch (e) {
        verdict = {
          ok: false, mock: false,
          detail: 'real handshake: request failed (offline, CORS, or ' +
            `agent down): ${String(e).slice(0, 160)}`,
        };
      }
    }
  }
  const full: TestVerdict = { ...verdict, at: now, ms: Date.now() - started };
  agent.lastTest = full;
  return full;
}

// ----------------------------------------------------------------- receipt
export function delegationReceipt(
  state: ControlRoomState, id: string, now = Date.now(),
): { data: Record<string, unknown>; markdown: string } {
  const s = findSession(state, id);
  const diff = sessionDiff(state, id);
  const includedFiles = diff.files.filter((f) => diff.included.includes(f.path));
  const pending = diff.files
    .filter((f) => !diff.included.includes(f.path)).map((f) => f.path);
  const note = 'Generated from stored control-room state. Status and ' +
    'evidence are as recorded; a receipt does not prove the work ' +
    'itself was verified.';
  const data: Record<string, unknown> = {
    kind: 'delegation-receipt', version: 1, generatedAt: now,
    session: {
      id: s.id, title: s.title, agent: s.agent, task: s.task,
      status: s.status, pinned: s.pinned, evidence: s.evidence,
      created: s.created, updated: s.updated,
    },
    group: groupOf(s),
    diff: {
      filesTotal: diff.files.length,
      filesIncluded: includedFiles.map((f) => f.path),
      filesPending: pending,
      additionsIncluded: includedFiles.reduce((n, f) => n + f.additions, 0),
      deletionsIncluded: includedFiles.reduce((n, f) => n + f.deletions, 0),
    },
    history: s.history, note,
  };
  const d = data.diff as { additionsIncluded: number;
                           deletionsIncluded: number };
  const lines = [
    `# Delegation receipt — ${s.title}`, '',
    `- Agent: ${s.agent || '(unnamed)'}`,
    `- Task: ${s.task || '(none recorded)'}`,
    `- Status: ${s.status} (group: ${groupOf(s)})` +
      (s.pinned ? ' · pinned' : ''),
    `- Evidence: ${s.evidence || '(none recorded)'}`,
    `- Diff: ${includedFiles.length}/${diff.files.length} files ` +
      `included, +${d.additionsIncluded}/-${d.deletionsIncluded} ` +
      'in included files',
  ];
  if (pending.length) lines.push(`- Pending files: ${pending.join(', ')}`);
  lines.push('', '## Transitions');
  for (const h of s.history) {
    lines.push(`- ${h.from ?? '∅'} → ${h.to}` +
      (h.note ? ` — ${h.note}` : ''));
  }
  lines.push('', `_${note}_`);
  return { data, markdown: lines.join('\n') + '\n' };
}
