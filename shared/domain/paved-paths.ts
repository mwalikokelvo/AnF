// Paved Paths — watch what you actually do, then pave it.
// Adopted Dec 28, 2026 from a 43s clip: "Don't design the system.
// Watch people… let them walk through the grass… then pave the dirt
// paths, because those are where people are going to be. That is
// the least friction environment." Original implementation.
// Honest scope: on-device counts of named destinations only. No
// content, no network, no trackers. A dirt path emerges after 3
// uses in 14 days; paving pins a one-tap shortcut. Dismissal
// suppresses until use doubles. Manual paths are labelled Manual.
// Safety fence the clip omits: destructive / sending / paying
// destinations are never recorded and can never be paved.
export const PAVED_PATHS_KEY = 'anf-paved-paths-v1';
const DAY = 86400000;
const UNSAFE = /(delete|remove|erase|destroy|pay|buy|purchase|checkout|send|submit|reset|uninstall|sign.?out|log.?out|clear|wipe|archive|block|report|publish|post|share|upload|download|install|update|merge|release|approve|reject|confirm)/i;
const ID_OK = /^[A-Za-z][A-Za-z0-9_.:-]{0,79}$/;

export interface PavedPath {
  label: string; uses: number[]; total: number; paved: boolean;
  manual: boolean; dismissedAt: number; pavedAtTotal: number; steps: number;
}
export interface PavedState { v: 1; recording: boolean; paths: Record<string, PavedPath>; }
export interface PathStore {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}
export interface PathSuggestion {
  id: string; label: string; total: number; recent: number;
  score: number; lastUsed: number; stepsSavedEstimate: number;
}
export interface PavedEntry extends PathSuggestion { manual: boolean; stale: boolean; }

export function cleanLabel(s: unknown): string {
  return String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
}
export function isSafeTarget(id: string, label: unknown): boolean {
  return ID_OK.test(String(id || '')) && !UNSAFE.test(`${id} ${cleanLabel(label)}`);
}
export function createPavedState(raw: unknown): PavedState {
  const s: PavedState = {v: 1, recording: true, paths: {}};
  if (!raw || typeof raw !== 'object') return s;
  const r = raw as Partial<PavedState>;
  if (r.recording === false) s.recording = false;
  const paths = (r.paths && typeof r.paths === 'object') ? r.paths : {};
  for (const id of Object.keys(paths).slice(0, 200)) {
    const p = paths[id] as Partial<PavedPath> | undefined;
    if (!p || typeof p !== 'object' || !isSafeTarget(id, p.label)) continue;
    const uses = (Array.isArray(p.uses) ? p.uses : [])
      .filter((t): t is number => typeof t === 'number' && isFinite(t) && t > 0)
      .slice(-50);
    s.paths[id] = {
      label: cleanLabel(p.label) || id, uses,
      total: Math.max(uses.length, Math.min(100000, (p.total ?? 0) | 0)),
      paved: p.paved === true, manual: p.manual === true,
      dismissedAt: Math.max(0, (p.dismissedAt ?? 0) | 0),
      pavedAtTotal: Math.max(0, (p.pavedAtTotal ?? 0) | 0),
      steps: Math.max(1, Math.min(20, (p.steps ?? 0) | 0 || 3)),
    };
  }
  return s;
}
export function loadPavedState(store: PathStore): PavedState {
  try { return createPavedState(JSON.parse(store.getItem(PAVED_PATHS_KEY) || 'null')); }
  catch { return createPavedState(null); }
}
export function savePavedState(store: PathStore, state: PavedState): void {
  store.setItem(PAVED_PATHS_KEY, JSON.stringify(state));
}
export function recordUse(state: PavedState, id: string, label: string,
    at: number, steps = 3): {recorded: boolean; reason?: string; total?: number} {
  if (!state.recording) return {recorded: false, reason: 'recording-off'};
  if (!isSafeTarget(id, label)) return {recorded: false, reason: 'unsafe-or-unnamed'};
  let p = state.paths[id];
  if (!p) {
    if (Object.keys(state.paths).length >= 200)
      return {recorded: false, reason: 'path-cap'};
    p = state.paths[id] = {label: cleanLabel(label) || id, uses: [], total: 0,
      paved: false, manual: false, dismissedAt: 0, pavedAtTotal: 0,
      steps: Math.max(1, Math.min(20, steps | 0 || 3))};
  }
  if (label) p.label = cleanLabel(label) || p.label;
  p.uses.push(isFinite(at) ? at : Date.now());
  if (p.uses.length > 50) p.uses = p.uses.slice(-50);
  p.total += 1;
  return {recorded: true, total: p.total};
}
export function recentUses(p: PavedPath, now: number, days = 14): number {
  const cut = now - days * DAY;
  return p.uses.filter((t) => t >= cut && t <= now + DAY).length;
}
export function pathScore(p: PavedPath, now: number): number {
  let s = 0;
  for (const t of p.uses) s += Math.pow(0.5, Math.max(0, (now - t) / DAY) / 14);
  return Math.round(s * 100) / 100;
}
function entry(id: string, p: PavedPath, now: number): PathSuggestion {
  return {id, label: p.label, total: p.total, recent: recentUses(p, now),
    score: pathScore(p, now), lastUsed: Math.max(0, ...p.uses),
    stepsSavedEstimate: Math.max(0, p.total - p.pavedAtTotal) * Math.max(0, p.steps - 1)};
}
export function suggestions(state: PavedState, now: number): PathSuggestion[] {
  return Object.keys(state.paths)
    .filter((id) => {
      const p = state.paths[id];
      return !p.paved && !p.manual && recentUses(p, now) >= 3
        && !(p.dismissedAt && p.total < p.dismissedAt * 2);
    })
    .map((id) => entry(id, state.paths[id], now))
    .sort((a, b) => b.score - a.score);
}
export function pavedList(state: PavedState, now: number): PavedEntry[] {
  return Object.keys(state.paths)
    .filter((id) => state.paths[id].paved)
    .map((id) => {
      const p = state.paths[id], e = entry(id, p, now);
      return {...e, manual: p.manual,
        stale: !p.manual && e.lastUsed > 0 && now - e.lastUsed > 30 * DAY};
    })
    .sort((a, b) => b.score - a.score || b.total - a.total);
}
export function pave(state: PavedState, id: string): boolean {
  const p = state.paths[id];
  if (!p || !isSafeTarget(id, p.label)) return false;
  p.paved = true; p.dismissedAt = 0; p.pavedAtTotal = p.total; return true;
}
export function unpave(state: PavedState, id: string): boolean {
  const p = state.paths[id]; if (!p) return false;
  p.paved = false; return true;
}
export function dismiss(state: PavedState, id: string): boolean {
  const p = state.paths[id]; if (!p) return false;
  p.dismissedAt = Math.max(1, p.total); return true;
}
export function addManual(state: PavedState, id: string, label: string):
    {ok: boolean; reason?: string} {
  if (!isSafeTarget(id, label)) return {ok: false, reason: 'unsafe-or-unnamed'};
  if (!state.paths[id] && Object.keys(state.paths).length >= 200)
    return {ok: false, reason: 'path-cap'};
  const p = state.paths[id] ?? (state.paths[id] = {label: '', uses: [], total: 0,
    paved: false, manual: false, dismissedAt: 0, pavedAtTotal: 0, steps: 3});
  p.label = cleanLabel(label) || id; p.manual = true; p.paved = true;
  p.pavedAtTotal = p.total;
  return {ok: true};
}
export function setRecording(state: PavedState, on: boolean): boolean {
  state.recording = on === true; return state.recording;
}
export function clearAll(state: PavedState): PavedState { state.paths = {}; return state; }
export function exportData(state: PavedState): string {
  return JSON.stringify({app: 'anf', kind: 'paved-paths', v: 1,
    exportedAt: new Date().toISOString(), state}, null, 2);
}
export function importData(state: PavedState, text: string):
    {ok: boolean; reason?: string; paths?: number} {
  let data: {kind?: string; state?: unknown};
  try { data = JSON.parse(String(text)); }
  catch { return {ok: false, reason: 'not-json'}; }
  if (!data || data.kind !== 'paved-paths' || !data.state)
    return {ok: false, reason: 'not-paved-paths'};
  const fresh = createPavedState(data.state);
  state.recording = fresh.recording; state.paths = fresh.paths;
  return {ok: true, paths: Object.keys(fresh.paths).length};
}
export function syntheticProof() {
  const now = 1767225600000, s = createPavedState(null);
  for (let i = 0; i < 4; i++) recordUse(s, 'open-reader', 'Open reader', now - i * DAY, 4);
  recordUse(s, 'delete-book', 'Delete book', now);
  recordUse(s, 'settings', 'Settings', now);
  const sug = suggestions(s, now).map((x) => x.id);
  pave(s, 'open-reader');
  recordUse(s, 'open-reader', 'Open reader', now, 4);
  recordUse(s, 'open-reader', 'Open reader', now, 4);
  return {suggestions: sug, paved: pavedList(s, now).map((x) => x.id),
    unsafeRecorded: !!s.paths['delete-book'],
    stepsSavedEstimate: pavedList(s, now)[0].stepsSavedEstimate};
}
