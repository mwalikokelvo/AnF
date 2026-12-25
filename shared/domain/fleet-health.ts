// Bot fleet health receipt: pure verdicts over a synthetic roster snapshot
// the user pastes in (name, model, routine, last run, brief ACK, skills,
// locked apps). No network, no secrets, no live fleet is contacted — the
// receipt only judges the snapshot it was handed, and says so. Patterns
// (roster + routine + ACK checks) studied from public agent-fleet tools;
// original code, nothing copied.

export interface BotRoutine { cron: string; tz: string; nextRun: string | null; paused: boolean }
export interface BotSnapshot {
  name: string;
  model: string;
  workspacePath: string;
  promptChars: number;
  skillsCount: number;
  briefAck: boolean;
  appsLocked: boolean;
  routine: BotRoutine | null;
  lastRunStatus: string; // completed | failed | running | never | unknown
  lastRunAt: string | null;
}
export interface FleetOptions {
  now: string;                    // ISO instant the receipt is judged at
  expectedTz?: string;            // default America/Chicago
  expectedModel?: string;         // default auto:mausbot
  expectedPathPrefix?: string;    // bots outside it read as stale-path
  maxPromptChars?: number;        // default MAX_PROMPT_CHARS
  maxSkills?: number;             // default MAX_SKILLS
}
export type FleetVerdict = 'healthy' | 'stale-path' | 'wrong-tz' | 'no-ACK'
  | 'oversized-prompt' | 'needs-attention';
export interface BotHealth {
  name: string; model: string; verdict: FleetVerdict; issues: string[];
  routine: BotRoutine | null; lastRunStatus: string; lastRunAt: string | null;
  briefAck: boolean; skillsCount: number; appsLocked: boolean; promptChars: number;
}
export interface FleetReceipt {
  generatedAt: string; expectedTz: string; expectedModel: string;
  total: number; healthy: number;
  counts: Record<FleetVerdict, number>;
  bots: BotHealth[];
  summary: string;
}

export const MAX_PROMPT_CHARS = 12000;
export const MAX_SKILLS = 20;
export const MAX_BOTS = 200;
const STALE_MARKERS = /(^|[/\\])(_archive|archive|old|tmp|temp|backup)([/\\]|$)|-copy([/\\]|$)| copy([/\\]|$)/i;

const str = (v: unknown, cap = 200): string =>
  typeof v === 'string' ? v.trim().slice(0, cap) : '';
const num = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;
const bool = (v: unknown): boolean => v === true;
const isoOrNull = (v: unknown): string | null => {
  const s = str(v, 64);
  return s && !Number.isNaN(Date.parse(s)) ? s : null;
};

/** Whitelist-parse roster JSON: unknown fields (tokens, keys, webhook
 *  URLs, anything else) are dropped, never carried into the receipt. */
export function parseFleetRoster(text: string): BotSnapshot[] {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new Error('Roster is not valid JSON.'); }
  const list = Array.isArray(raw) ? raw
    : (raw as { bots?: unknown })?.bots;
  if (!Array.isArray(list)) throw new Error('Roster must be a JSON array, or an object with a "bots" array.');
  if (list.length > MAX_BOTS) throw new Error(`Roster has ${list.length} bots; the cap is ${MAX_BOTS}.`);
  return list.map((entry, i) => {
    const b = (entry ?? {}) as Record<string, unknown>;
    const r = (b.routine ?? null) as Record<string, unknown> | null;
    const last = (b.lastRun ?? {}) as Record<string, unknown>;
    const name = str(b.name, 80);
    if (!name) throw new Error(`Bot #${i + 1} has no name.`);
    return {
      name,
      model: str(b.model, 80) || 'unknown',
      workspacePath: str(b.workspacePath ?? b.path, 300),
      promptChars: num(b.promptChars ?? b.briefChars),
      skillsCount: num(b.skillsCount ?? b.skills),
      briefAck: bool(b.briefAck ?? b.ack),
      appsLocked: bool(b.appsLocked),
      routine: r ? {
        cron: str(r.cron, 80), tz: str(r.tz ?? r.timezone, 64),
        nextRun: isoOrNull(r.nextRun), paused: bool(r.paused),
      } : null,
      lastRunStatus: (str(b.lastRunStatus ?? last.status, 32) || 'unknown').toLowerCase(),
      lastRunAt: isoOrNull(b.lastRunAt ?? last.at),
    };
  });
}

export function checkFleetHealth(bots: BotSnapshot[], opts: FleetOptions): FleetReceipt {
  const expectedTz = opts.expectedTz ?? 'America/Chicago';
  const expectedModel = opts.expectedModel ?? 'auto:mausbot';
  const maxPrompt = opts.maxPromptChars ?? MAX_PROMPT_CHARS;
  const maxSkills = opts.maxSkills ?? MAX_SKILLS;
  const nowMs = Date.parse(opts.now);
  const counts: Record<FleetVerdict, number> = {
    healthy: 0, 'stale-path': 0, 'wrong-tz': 0, 'no-ACK': 0,
    'oversized-prompt': 0, 'needs-attention': 0,
  };
  const seen = new Set<string>();
  const checked = bots.map((b): BotHealth => {
    const issues: string[] = [];
    let verdict: FleetVerdict = 'healthy';
    const flag = (v: FleetVerdict, msg: string) => {
      issues.push(msg);
      const rank: FleetVerdict[] = ['stale-path', 'wrong-tz', 'no-ACK', 'oversized-prompt', 'needs-attention'];
      if (verdict === 'healthy' || rank.indexOf(v) < rank.indexOf(verdict)) verdict = v;
    };
    if (seen.has(b.name.toLowerCase())) flag('needs-attention', `duplicate bot name "${b.name}"`);
    seen.add(b.name.toLowerCase());
    if (!b.workspacePath) flag('stale-path', 'no workspace path recorded — cannot prove it points at live work');
    else if (STALE_MARKERS.test(b.workspacePath))
      flag('stale-path', `workspace path looks retired/archived: ${b.workspacePath}`);
    else if (opts.expectedPathPrefix && !b.workspacePath.startsWith(opts.expectedPathPrefix))
      flag('stale-path', `workspace path ${b.workspacePath} is outside the expected root ${opts.expectedPathPrefix}`);
    if (b.routine) {
      if (b.routine.tz !== expectedTz)
        flag('wrong-tz', `routine timezone "${b.routine.tz || 'unset'}" is not ${expectedTz} (cron ${b.routine.cron || 'unset'})`);
      if (!b.routine.paused && !b.routine.nextRun)
        flag('needs-attention', 'routine is not paused but has no next run');
      if (!b.routine.paused && b.routine.nextRun && !Number.isNaN(nowMs)
          && Date.parse(b.routine.nextRun) < nowMs)
        flag('needs-attention', `routine next run ${b.routine.nextRun} is already past — it may be stuck`);
      if (b.routine.paused) issues.push('routine paused (noted, not a failure)');
    }
    if (!b.briefAck) flag('no-ACK', 'brief not acknowledged yet — setup is unproven for this bot');
    if (b.promptChars > maxPrompt)
      flag('oversized-prompt', `prompt/brief is ${b.promptChars} chars, over the ${maxPrompt} cap — trim or split skills`);
    if (b.model !== expectedModel)
      flag('needs-attention', `model "${b.model}" is not the fleet chain "${expectedModel}"`);
    if (!b.appsLocked) flag('needs-attention', 'apps not locked — this bot can reach more than its job needs');
    if (b.skillsCount > maxSkills)
      flag('needs-attention', `${b.skillsCount} skills loaded, over the ${maxSkills} lean cap`);
    if (b.lastRunStatus === 'failed') flag('needs-attention', `last run failed${b.lastRunAt ? ` at ${b.lastRunAt}` : ''}`);
    else if (b.lastRunStatus === 'never') flag('needs-attention', 'has never run — duties unproven');
    counts[verdict]++;
    return { name: b.name, model: b.model, verdict, issues, routine: b.routine,
      lastRunStatus: b.lastRunStatus, lastRunAt: b.lastRunAt, briefAck: b.briefAck,
      skillsCount: b.skillsCount, appsLocked: b.appsLocked, promptChars: b.promptChars };
  });
  const healthy = counts.healthy;
  const summary = checked.length === 0
    ? 'No bots in the roster — nothing judged.'
    : `${healthy}/${checked.length} healthy` +
      (healthy === checked.length ? ' — fleet snapshot is clean.'
        : ` — ${checked.length - healthy} need attention (see verdicts).`);
  return { generatedAt: opts.now, expectedTz, expectedModel,
    total: checked.length, healthy, counts, bots: checked, summary };
}

const mdCell = (t: string) => t.replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ');

/** Exportable receipt. Snapshot-only honesty line leads; whitelisted
 *  fields only, so no secret from the paste can ride along. */
export function fleetReceiptToMarkdown(r: FleetReceipt): string {
  const lines = [
    '# Bot fleet health receipt',
    '',
    `Judged ${r.generatedAt} from a pasted roster snapshot only — no live fleet, network, or account was contacted. Unknown stays unknown.`,
    '',
    `**${r.summary}** Expected timezone ${r.expectedTz}, model chain ${r.expectedModel}.`,
    '',
    '| Bot | Verdict | Model | Routine (cron · tz · next) | Last run | ACK | Skills | Apps locked | Prompt chars |',
    '|---|---|---|---|---|---|---|---|---|',
    ...r.bots.map((b) => `| ${mdCell(b.name)} | ${b.verdict} | ${mdCell(b.model)} | ` +
      `${b.routine ? `${mdCell(b.routine.cron || '—')} · ${mdCell(b.routine.tz || 'unset')} · ${b.routine.paused ? 'paused' : (b.routine.nextRun ?? 'none')}` : 'none'} | ` +
      `${mdCell(b.lastRunStatus)}${b.lastRunAt ? ` ${b.lastRunAt}` : ''} | ${b.briefAck ? 'yes' : 'NO'} | ` +
      `${b.skillsCount} | ${b.appsLocked ? 'yes' : 'NO'} | ${b.promptChars} |`),
    '',
    '## Issues',
    ...(r.bots.some((b) => b.issues.length)
      ? r.bots.filter((b) => b.issues.length)
          .map((b) => `- **${mdCell(b.name)}** (${b.verdict}): ${b.issues.map(mdCell).join('; ')}`)
      : ['- None.']),
    '',
  ];
  return lines.join('\n');
}

export function fleetReceiptToJson(r: FleetReceipt): string {
  return JSON.stringify(r, null, 2);
}

/** Synthetic 14-bot roster for the panel demo and tests: mostly healthy,
 *  one of each named failure. Invented names/paths, no real fleet data. */
export function syntheticFleetRoster(nowIso: string): BotSnapshot[] {
  const next = new Date(Date.parse(nowIso) + 3600_000).toISOString();
  const base = (name: string): BotSnapshot => ({
    name, model: 'auto:mausbot', workspacePath: `bots/${name.toLowerCase()}`,
    promptChars: 4200, skillsCount: 4, briefAck: true, appsLocked: true,
    routine: { cron: '48 6 * * *', tz: 'America/Chicago', nextRun: next, paused: false },
    lastRunStatus: 'completed', lastRunAt: nowIso,
  });
  const names = ['Master', 'Intake', 'Medic', 'Fixer', 'Builder', 'Reviewer',
    'Scout', 'Dissector', 'TestWriter', 'Docs', 'Release', 'Watch'];
  const bots = names.map(base);
  bots[0].skillsCount = 0; // coordinator stays lean
  const stale = base('Archivist'); stale.workspacePath = 'bots/_archive/archivist-copy';
  const wrongTz = base('Scheduler');
  wrongTz.routine = { cron: '0 8 * * *', tz: 'America/New_York', nextRun: next, paused: false };
  const noAck = base('Newcomer'); noAck.briefAck = false; noAck.lastRunStatus = 'never'; noAck.lastRunAt = null;
  const big = base('Omnibus'); big.promptChars = 28400; big.skillsCount = 31;
  return [...bots.slice(0, 10), stale, wrongTz, noAck, big];
}
