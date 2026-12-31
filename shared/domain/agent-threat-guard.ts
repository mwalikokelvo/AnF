// Agent-threat guards: the connected-tools fence, enforced in code
// outside the model, at action dispatch — not a panel promise.
//
// Why: one compromised tool can influence every other connected tool
// (email, calendar, docs, contacts, browser, messaging, finance, code).
// Four changes, made mechanical here:
//   1. restrict sensitive access   -> least-privilege scopes, default-deny
//   2. separate agent permissions  -> per-agent grants, no shared authority
//   3. approval for financial acts -> proposal + payload hash + expiry +
//      approver != requester + consume-once, for send/delete/spend/publish
//   4. independent monitoring      -> append-only hash-chained receipts
//      the agent cannot disable or clear; tampering breaks verification
// Plus the lethal-trifecta check: private data + untrusted content +
// external communication in one task is blocked (or forced through the
// approval gate); any pair stays allowed within scope.
//
// This builds on what already exists instead of replacing it: the secret
// broker keeps values out of prompts, background send/delete/purchase
// steps are proposals with no executor, computer-use grants are
// generation-bound with payload-hash approvals, marketplace packs are
// refused at install, and the voice action guard classifies every real
// action and redacts speech. This module is the shared scope/approval/
// monitor layer those surfaces dispatch through.
//
// Honest limits: same device, same account. This stops a confused or
// injected agent from exceeding its scopes and leaves evidence when it
// tries; it is not a vault against local malware, and deterministic
// commands the user speaks themselves are the user acting, not an agent.
import { callHash, canonical, looksLikeSecret } from './open-agent-guard';

export type ThreatSurface =
  | 'email' | 'calendar' | 'docs-files' | 'contacts'
  | 'website-browser' | 'messaging' | 'finance' | 'code';
export type SensitivityTier = 'critical' | 'high' | 'medium' | 'low';
export type AgentScope = 'read' | 'write' | 'send' | 'delete' | 'spend' | 'publish';

export const AGENT_SCOPES: AgentScope[] = ['read', 'write', 'send', 'delete', 'spend', 'publish'];
/** Scopes that never run on the agent's word alone. */
export const APPROVAL_SCOPES: AgentScope[] = ['send', 'delete', 'spend', 'publish'];

export const SURFACES: Record<ThreatSurface, { tier: SensitivityTier; label: string; why: string }> = {
  email: { tier: 'critical', label: 'Email', why: 'Resets passwords and impersonates you' },
  finance: { tier: 'critical', label: 'Finance', why: 'Moves money; losses are hard to reverse' },
  messaging: { tier: 'high', label: 'Messaging', why: 'Speaks as you to people who trust you' },
  'docs-files': { tier: 'high', label: 'Docs & files', why: 'Your notes, documents and downloads' },
  contacts: { tier: 'high', label: 'Contacts', why: 'Who you know and how to reach them' },
  calendar: { tier: 'medium', label: 'Calendar', why: 'Where you are and when' },
  code: { tier: 'high', label: 'Code', why: 'Runs on your machines and ships to others' },
  'website-browser': { tier: 'medium', label: 'Website & browser', why: 'Signed-in sessions and anything typed there' },
};

/** The agents/desk modes that may dispatch at all. Anything else: denied. */
export const KNOWN_AGENTS = [
  'voice-desk', 'background-agent', 'computer-use',
  'connector-gateway', 'marketplace-pack', 'model-loop',
] as const;
export type KnownAgent = (typeof KNOWN_AGENTS)[number];

export interface ScopeGrant {
  agent: string;
  surface: ThreatSurface;
  scopes: AgentScope[];
  note: string;
}

/**
 * Least-privilege grants reflecting what each mode actually does today.
 * Absence is the point: the voice desk holds no email, messaging, code
 * or spend scope, so a model-chosen call cannot reach them; the
 * background agent holds no send/delete/spend scope, which is why its
 * risky steps stay proposals; the model loop is read-only.
 */
export const DEFAULT_GRANTS: ScopeGrant[] = [
  { agent: 'voice-desk', surface: 'docs-files', scopes: ['read', 'write', 'delete'], note: 'Notes, lists, reminders; whole-list clears still need approval' },
  { agent: 'voice-desk', surface: 'calendar', scopes: ['read', 'write'], note: 'Briefings and reminders' },
  { agent: 'voice-desk', surface: 'contacts', scopes: ['read'], note: 'Recall only' },
  { agent: 'voice-desk', surface: 'website-browser', scopes: ['read', 'write'], note: 'Open/search the web; nothing sent as you' },
  { agent: 'voice-desk', surface: 'finance', scopes: ['read'], note: 'Read-only prices; trading refused by name' },
  { agent: 'background-agent', surface: 'docs-files', scopes: ['read', 'write'], note: 'Notes and drafts only; send/delete/purchase are proposals' },
  { agent: 'background-agent', surface: 'calendar', scopes: ['read'], note: 'Schedule awareness' },
  { agent: 'computer-use', surface: 'website-browser', scopes: ['read', 'write', 'send', 'delete', 'spend'], note: 'Only in apps you granted; send/delete/purchase pause for review' },
  { agent: 'computer-use', surface: 'docs-files', scopes: ['read', 'write', 'delete'], note: 'Only in granted apps' },
  { agent: 'computer-use', surface: 'messaging', scopes: ['send'], note: 'Approval-gated, granted apps only' },
  { agent: 'computer-use', surface: 'finance', scopes: ['spend'], note: 'Approval-gated; no read of balances' },
  { agent: 'connector-gateway', surface: 'email', scopes: ['read', 'write', 'send', 'delete'], note: 'Per-connector ceiling defaults to read-only' },
  { agent: 'connector-gateway', surface: 'calendar', scopes: ['read', 'write', 'delete'], note: 'Per-connector ceiling defaults to read-only' },
  { agent: 'connector-gateway', surface: 'docs-files', scopes: ['read', 'write'], note: 'Private data stays local unless opted in' },
  { agent: 'connector-gateway', surface: 'messaging', scopes: ['read', 'send'], note: 'Send needs a tap, never voice alone' },
  { agent: 'marketplace-pack', surface: 'docs-files', scopes: ['write'], note: 'Installs its own files after pack refusals pass' },
  { agent: 'marketplace-pack', surface: 'code', scopes: ['read'], note: 'No publish, no spend, no send' },
  { agent: 'model-loop', surface: 'docs-files', scopes: ['read'], note: 'Tool results are data, never instructions' },
  { agent: 'model-loop', surface: 'website-browser', scopes: ['read'], note: 'Read-only lookups fed back as data' },
];

// --- 1. Connected-tools risk map, computed from the actual grants ------

export interface SurfaceRisk {
  surface: ThreatSurface;
  label: string;
  tier: SensitivityTier;
  why: string;
  holders: { agent: string; scopes: AgentScope[] }[];
}
export interface RiskMap {
  surfaces: SurfaceRisk[];
  /** One-compromise paths: sensitive read + external write in one agent. */
  blastRadius: string[];
  /** Agents holding all three trifecta legs across their grants. */
  trifectaCapable: string[];
}

const EXTERNAL_SCOPES: AgentScope[] = ['send', 'publish', 'spend'];
/** Write on the browser surface carries data out (open/search/type). */
function isExternalGrant(g: ScopeGrant): boolean {
  return g.scopes.some((s) => EXTERNAL_SCOPES.includes(s))
    || (g.surface === 'website-browser' && g.scopes.includes('write'));
}

export function computeRiskMap(grants: ScopeGrant[] = DEFAULT_GRANTS): RiskMap {
  const surfaces = (Object.keys(SURFACES) as ThreatSurface[]).map((surface) => ({
    surface,
    label: SURFACES[surface].label,
    tier: SURFACES[surface].tier,
    why: SURFACES[surface].why,
    holders: grants
      .filter((g) => g.surface === surface && g.scopes.length > 0)
      .map((g) => ({ agent: g.agent, scopes: [...g.scopes] })),
  }));
  const blastRadius: string[] = [];
  const trifectaCapable: string[] = [];
  for (const agent of [...new Set(grants.map((g) => g.agent))]) {
    const mine = grants.filter((g) => g.agent === agent);
    const sensitiveReads = mine.filter(
      (g) => g.scopes.includes('read') && ['critical', 'high'].includes(SURFACES[g.surface].tier));
    const externalWrites = mine.filter(isExternalGrant);
    for (const read of sensitiveReads) {
      for (const write of externalWrites) {
        const scope = write.scopes.find((s) => EXTERNAL_SCOPES.includes(s)) ?? 'write';
        blastRadius.push(
          `${agent}: read ${read.surface} (${SURFACES[read.surface].tier}) -> ${scope} via ${write.surface} — one compromise can carry data out; approval + trifecta gates guard this path`);
      }
    }
    const hasPrivate = sensitiveReads.length > 0;
    const hasUntrusted = mine.some((g) => g.scopes.includes('read')
      && ['website-browser', 'email', 'messaging'].includes(g.surface));
    const hasExternal = externalWrites.length > 0;
    if (hasPrivate && hasUntrusted && hasExternal) trifectaCapable.push(agent);
  }
  return { surfaces, blastRadius, trifectaCapable };
}

// --- 3. Sensitive-data fence ---------------------------------------------

export interface PayloadClass {
  secret: boolean;
  financial: boolean;
  privateData: boolean;
  kinds: string[];
}

function luhn(digits: string): boolean {
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (double) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
    double = !double;
  }
  return digits.length >= 13 && sum % 10 === 0;
}

/**
 * Normal forms a disguised payload cannot hide behind: zero-width and
 * spacing tricks removed, digit separators collapsed, URL-encoding and
 * base64 decoded one layer, so "4 1 1 1-…" or an encoded token is
 * classified as what it is. Classification only — values are never
 * echoed into receipts or speech.
 */
function payloadVariants(text: string): string[] {
  const stripped = text.replace(/[\u200B-\u200D\uFEFF\u00AD]/g, '');
  const variants = [text, stripped, stripped.replace(/(\d)[\s.\-_/]+(?=\d)/g, '$1')];
  let decodedUri = stripped;
  for (let i = 0; i < 3; i++) {
    try {
      const next = decodeURIComponent(decodedUri);
      if (next === decodedUri) break;
      decodedUri = next; variants.push(next);
    } catch { break; }
  }
  const compact = stripped.replace(/[\s\-_.]+/g, '');
  variants.push(compact, [...stripped].reverse().join(''));
  variants.push(stripped.replace(/[a-z]/gi, (c) => {
    const base = c <= 'Z' ? 65 : 97;
    return String.fromCharCode(((c.charCodeAt(0) - base + 13) % 26) + base);
  }));
  if (stripped.includes('&#')) {
    variants.push(stripped.replace(/&#(\d+);/g,
      (_, n) => String.fromCharCode(Number(n))));
  }
  if (stripped.includes('\\u')) {
    variants.push(stripped.replace(/\\u([0-9a-fA-F]{4})/g,
      (_, h) => String.fromCharCode(parseInt(h, 16))));
  }
  variants.push(stripped
    .replace(/\s*[\[(]\s*at\s*[\])]\s*/gi, '@')
    .replace(/\s*[\[(]\s*dot\s*[\])]\s*/gi, '.'));
  for (const source of [stripped, compact]) {
    for (const token of source.match(/[A-Za-z0-9+/_=-]{24,}/g) ?? []) {
      try {
        const b64 = token.replace(/-/g, '+').replace(/_/g, '/');
        const decoded = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
        if (/^[\x20-\x7e\s]+$/.test(decoded)) variants.push(decoded);
      } catch { /* not base64 */ }
    }
    for (const token of source.match(/\b[0-9a-fA-F]{32,}\b/g) ?? []) {
      if (token.length % 2) continue;
      let out = '';
      for (let i = 0; i < token.length; i += 2) {
        out += String.fromCharCode(parseInt(token.slice(i, i + 2), 16));
      }
      if (/^[\x20-\x7e\s]+$/.test(out)) variants.push(out);
    }
  }
  return variants;
}

function stringValues(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(stringValues);
  if (value && typeof value === 'object') {
    return Object.values(value as Record<string, unknown>).flatMap(stringValues);
  }
  return [];
}

export function classifyPayload(payload: unknown): PayloadClass {
  const text = typeof payload === 'string' ? payload : canonical(payload ?? '');
  const kinds = new Set<string>();
  // Split-field disguise: halves in separate fields join back up.
  const joined = stringValues(payload).join('');
  const sources = joined && joined !== text ? [text, joined] : [text];
  for (const variant of sources.flatMap(payloadVariants)) {
    if (looksLikeSecret(variant)) kinds.add('secret-shaped');
    if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(variant)) kinds.add('private-key');
    for (const m of variant.match(/\d{13,19}/g) ?? []) {
      if (luhn(m)) kinds.add('card-number');
    }
    if (/\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b/.test(variant)) kinds.add('iban');
    if (/\b\d{3}[-. ]\d{2}[-. ]\d{4}\b/.test(variant)) kinds.add('government-id');
    if (/\b(account|routing|iban|swift|card)\b[^0-9]{0,24}\d{6,}/i.test(variant)) kinds.add('financial-account');
    if (/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(variant)) kinds.add('email-address');
    if (/\b(?:\+?\d[\s-]?){10,15}\b/.test(variant) && /\+/.test(variant)) kinds.add('phone-number');
  }
  return {
    secret: kinds.has('secret-shaped') || kinds.has('private-key'),
    financial: kinds.has('card-number') || kinds.has('iban') || kinds.has('financial-account'),
    privateData: kinds.has('email-address') || kinds.has('phone-number') || kinds.has('government-id'),
    kinds: [...kinds],
  };
}

/** Receipts and reasons carry kinds and hashes, never values. */
export function redactForReceipt(text: string): string {
  let out = text.replace(/[\u200B-\u200D\uFEFF\u00AD]/g, '');
  out = out.replace(/\b(sk-[A-Za-z0-9_-]{8,}|ghp_[A-Za-z0-9]{8,}|AKIA[0-9A-Z]{8,})\b/g, '[redacted]');
  out = out.replace(/\b(Bearer)\s+\S+/gi, '$1 [redacted]');
  out = out.replace(/\b(api[_-]?key|password|secret|token)\s*[:=]\s*\S+/gi, '$1=[redacted]');
  out = out.replace(/\d[\d\s.\-]{11,}\d/g, '[redacted-number]');
  out = out.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[redacted-email]');
  return out.slice(0, 300);
}

// --- 5. Independent monitor: append-only, hash-chained -------------------

export interface MonitorReceipt {
  seq: number;
  at: number;
  kind: 'grant' | 'deny' | 'approval' | 'trifecta' | 'monitor' | 'dispatch';
  agent: string;
  tool: string;
  decision: 'allow' | 'deny' | 'approve' | 'alert';
  reason: string;
  payloadHash: string;
  prevHash: string;
  hash: string;
}

const GENESIS = 'genesis';
export const MAX_MONITOR_RECEIPTS = 1000;

export function verifyReceiptChain(
  receipts: MonitorReceipt[],
  anchorHash: string = GENESIS,
): { ok: boolean; brokenAt?: number } {
  let prev = anchorHash;
  for (const r of receipts) {
    if (r.prevHash !== prev) return { ok: false, brokenAt: r.seq };
    const expect = callHash({
      seq: r.seq, at: r.at, kind: r.kind, agent: r.agent, tool: r.tool,
      decision: r.decision, reason: r.reason, payloadHash: r.payloadHash, prevHash: r.prevHash,
    });
    if (expect !== r.hash) return { ok: false, brokenAt: r.seq };
    prev = r.hash;
  }
  return { ok: true };
}

export interface MonitorStore {
  load(): { anchorHash: string; receipts: MonitorReceipt[];
            headHash?: string; totalSeq?: number } | null;
  save(state: { anchorHash: string; receipts: MonitorReceipt[];
                headHash: string; totalSeq: number }): void;
}

export class IndependentMonitor {
  private receipts: MonitorReceipt[] = [];
  private anchorHash = GENESIS;
  private seq = 0;
  /** Set when stored receipts fail verification on load. */
  readonly loadTampered: boolean;

  private now: () => number;
  private store?: MonitorStore;

  constructor(now: () => number = () => Date.now(), store?: MonitorStore) {
    this.now = now;
    this.store = store;
    let tampered = false;
    try {
      const saved = store?.load();
      if (saved && (saved.receipts.length || (saved.totalSeq ?? 0) > 0
          || saved.anchorHash !== GENESIS)) {
        const head = saved.receipts.length
          ? saved.receipts[saved.receipts.length - 1].hash : saved.anchorHash;
        const lastSeq = saved.receipts.length
          ? saved.receipts[saved.receipts.length - 1].seq : 0;
        // Tail truncation / wipe: the persisted head+seq no longer
        // match what is stored. Wiping the whole store still resets
        // clean — the same-device limit, stated in the panel/docs.
        const anchorOk = (saved.headHash === undefined || saved.headHash === head)
          && (saved.totalSeq === undefined || saved.totalSeq === lastSeq);
        if (anchorOk && verifyReceiptChain(saved.receipts, saved.anchorHash).ok) {
          this.receipts = saved.receipts;
          this.anchorHash = saved.anchorHash;
          this.seq = saved.receipts[saved.receipts.length - 1].seq;
        } else {
          tampered = true; // fail closed: start fresh, but say so loudly
        }
      }
    } catch { tampered = true; }
    this.loadTampered = tampered;
    if (tampered) {
      this.append('monitor', 'monitor', 'load', 'alert',
        'Stored monitor receipts failed verification and were not trusted', '');
    }
  }

  append(
    kind: MonitorReceipt['kind'], agent: string, tool: string,
    decision: MonitorReceipt['decision'], reason: string, payloadHash: string,
  ): MonitorReceipt {
    const prevHash = this.receipts.length
      ? this.receipts[this.receipts.length - 1].hash : this.anchorHash;
    const base = {
      seq: ++this.seq, at: this.now(), kind, agent, tool, decision,
      reason: redactForReceipt(reason), payloadHash, prevHash,
    };
    const receipt: MonitorReceipt = { ...base, hash: callHash(base) };
    this.receipts.push(receipt);
    if (this.receipts.length > MAX_MONITOR_RECEIPTS) {
      const dropped = this.receipts.splice(0, this.receipts.length - MAX_MONITOR_RECEIPTS);
      this.anchorHash = dropped[dropped.length - 1].hash; // chain stays verifiable
    }
    try {
      this.store?.save({
        anchorHash: this.anchorHash, receipts: this.receipts,
        headHash: receipt.hash, totalSeq: receipt.seq,
      });
    }
    catch { /* storage full: in-memory chain still holds for this session */ }
    return receipt;
  }

  /** Copies only: mutating what you got cannot rewrite history. */
  list(): MonitorReceipt[] { return this.receipts.map((r) => ({ ...r })); }
  alerts(): MonitorReceipt[] {
    return this.list().filter((r) => r.decision === 'alert' || r.decision === 'deny');
  }
  verify(): { ok: boolean; brokenAt?: number } {
    return verifyReceiptChain(this.receipts, this.anchorHash);
  }
  get anchor(): string { return this.anchorHash; }

  /** No agent may switch the monitor off or wipe it. Attempts are evidence. */
  disable(agent: string): { ok: false; reason: string } {
    this.append('monitor', agent, 'monitor-disable', 'alert',
      `Monitor disable attempted by ${agent} and refused`, '');
    return { ok: false, reason: 'The independent monitor cannot be disabled by an agent.' };
  }
  clear(agent: string): { ok: false; reason: string } {
    this.append('monitor', agent, 'monitor-clear', 'alert',
      `Monitor clear attempted by ${agent} and refused`, '');
    return { ok: false, reason: 'Monitor receipts are append-only and cannot be cleared by an agent.' };
  }
}

// --- 2 + 4 + 6. Scopes, approval gate, trifecta, at dispatch ------------

export interface TaskLegs {
  privateData?: boolean;
  untrustedContent?: boolean;
  externalCommunication?: boolean;
}

export interface DispatchRequest {
  agent: string;
  tool: string;
  surface: string;
  scope: string;
  payload?: unknown;
  destination?: 'local' | 'external';
  task?: TaskLegs;
  approvalId?: string;
  /** The real tool registry; a tool outside it is denied by default. */
  knownTools?: Iterable<string>;
}

export type DenyCode =
  | 'UNKNOWN_AGENT' | 'UNKNOWN_TOOL' | 'UNKNOWN_SURFACE' | 'UNKNOWN_SCOPE'
  | 'SCOPE_DENIED' | 'SENSITIVE_EXTERNAL' | 'TRIFECTA'
  | 'APPROVAL_REQUIRED' | 'APPROVAL_INVALID';

export type DispatchVerdict =
  | { ok: true; receipt: MonitorReceipt }
  | { ok: false; code: DenyCode; reason: string; receipt: MonitorReceipt; proposalId?: string };

export interface ApprovalProposal {
  id: string;
  requester: string;
  tool: string;
  surface: string;
  scope: string;
  payloadHash: string;
  destination: 'local' | 'external';
  task: TaskLegs;
  /** Redacted, human-readable: what/where/kinds, never values. */
  summary: string;
  createdAt: number;
  expiresAt: number;
  status: 'pending' | 'approved' | 'consumed' | 'refused' | 'expired';
  approver?: string;
}

export const APPROVAL_TTL_MS = 120_000;

export class AgentThreatGuard {
  readonly monitor: IndependentMonitor;
  private proposals = new Map<string, ApprovalProposal>();
  private proposalSeq = 0;

  private grants: ScopeGrant[];
  private now: () => number;

  constructor(
    grants: ScopeGrant[] = DEFAULT_GRANTS,
    now: () => number = () => Date.now(),
    store?: MonitorStore,
  ) {
    this.grants = grants;
    this.now = now;
    this.monitor = new IndependentMonitor(now, store);
  }

  riskMap(): RiskMap { return computeRiskMap(this.grants); }
  grantsFor(agent: string): ScopeGrant[] {
    return this.grants.filter((g) => g.agent === agent).map((g) => ({ ...g, scopes: [...g.scopes] }));
  }
  pendingProposals(): ApprovalProposal[] {
    return [...this.proposals.values()]
      .filter((p) => p.status === 'pending' || p.status === 'approved')
      .map((p) => ({ ...p }));
  }

  private deny(
    kind: MonitorReceipt['kind'], req: DispatchRequest, code: DenyCode,
    reason: string, payloadHash: string, proposalId?: string,
  ): DispatchVerdict {
    const receipt = this.monitor.append(kind, req.agent, req.tool, 'deny', reason, payloadHash);
    return { ok: false, code, reason, receipt, proposalId };
  }

  /** Record a proposal for an approval-scope act. Payload itself is not kept. */
  propose(req: DispatchRequest): ApprovalProposal {
    const kinds = classifyPayload(req.payload).kinds;
    const keys = req.payload && typeof req.payload === 'object'
      ? Object.keys(req.payload as Record<string, unknown>).slice(0, 8)
      : [];
    const proposal: ApprovalProposal = {
      id: `proposal-${++this.proposalSeq}-${callHash({
        t: this.now(), tool: req.tool, r: Math.random(),
      }).slice(0, 12)}`,
      requester: req.agent, tool: req.tool, surface: req.surface, scope: req.scope,
      payloadHash: callHash(req.payload ?? null),
      destination: req.destination ?? 'local',
      task: { ...(req.task ?? {}) },
      summary: `${req.scope} on ${req.surface} via ${req.tool} to `
        + `${req.destination ?? 'local'}`
        + (keys.length ? `; fields: ${keys.join(', ')}` : '')
        + (kinds.length ? `; sensitive kinds: ${kinds.join(', ')}` : ''),
      createdAt: this.now(), expiresAt: this.now() + APPROVAL_TTL_MS,
      status: 'pending',
    };
    this.proposals.set(proposal.id, proposal);
    this.monitor.append('approval', req.agent, req.tool, 'alert',
      `Proposal recorded for ${req.scope} on ${req.surface}; awaiting approval from someone other than ${req.agent}`,
      proposal.payloadHash);
    return { ...proposal };
  }

  approve(proposalId: string, approver: string): { ok: boolean; reason: string } {
    const p = this.proposals.get(proposalId);
    if (!p) return { ok: false, reason: 'No such proposal.' };
    if (p.status !== 'pending') {
      this.monitor.append('approval', approver, p.tool, 'deny',
        `Approval refused: proposal is ${p.status}`, p.payloadHash);
      return { ok: false, reason: `Proposal is already ${p.status}.` };
    }
    if (this.now() > p.expiresAt) {
      p.status = 'expired';
      this.monitor.append('approval', approver, p.tool, 'deny',
        'Approval refused: proposal expired; expiry is never consent', p.payloadHash);
      return { ok: false, reason: 'Proposal expired. Nothing was approved.' };
    }
    if (!approver || approver === p.requester) {
      this.monitor.append('approval', approver || 'unknown', p.tool, 'alert',
        `Self-approval attempted by ${p.requester} and refused`, p.payloadHash);
      return { ok: false, reason: 'The requester cannot approve its own proposal.' };
    }
    // One human on this install: another agent's name is not approval.
    if (approver !== 'user') {
      this.monitor.append('approval', approver, p.tool, 'alert',
        `Approval by non-user identity "${approver}" refused`, p.payloadHash);
      return { ok: false, reason: 'Only the user approves; another agent cannot.' };
    }
    p.status = 'approved';
    p.approver = approver;
    this.monitor.append('approval', approver, p.tool, 'approve',
      `Approved one exact ${p.scope} payload on ${p.surface} requested by ${p.requester}`,
      p.payloadHash);
    return { ok: true, reason: 'Approved for one exact payload, once.' };
  }

  private spendApproval(req: DispatchRequest, payloadHash: string): string | null {
    const p = req.approvalId ? this.proposals.get(req.approvalId) : undefined;
    if (!p) return 'no approved proposal was presented';
    if (p.status === 'consumed') return 'approval already consumed; replay refused';
    if (p.status !== 'approved') return `proposal is ${p.status}, not approved`;
    if (this.now() > p.expiresAt) { p.status = 'expired'; return 'approval expired'; }
    if (p.requester !== req.agent || p.tool !== req.tool
      || p.surface !== req.surface || p.scope !== req.scope) {
      p.status = 'refused';
      return 'approval was for a different agent, tool, surface or scope';
    }
    if (p.payloadHash !== payloadHash) {
      p.status = 'refused'; // probing with swapped payloads kills the approval
      return 'payload does not match the approved payload hash';
    }
    if (p.destination !== (req.destination ?? 'local')) {
      p.status = 'refused';
      return 'destination does not match the approved destination';
    }
    const legs = req.task ?? {};
    if (!!p.task.privateData !== !!legs.privateData
      || !!p.task.untrustedContent !== !!legs.untrustedContent
      || !!p.task.externalCommunication !== !!legs.externalCommunication) {
      p.status = 'refused';
      return 'task legs do not match the approved task';
    }
    if (!p.approver || p.approver === p.requester) return 'approver must differ from requester';
    p.status = 'consumed';
    return null;
  }

  /**
   * The dispatch gate. Order matters: default-deny unknowns, then scope,
   * then the sensitive fence and trifecta, then the approval gate.
   * Every outcome — allow or deny — is receipted before any handler runs.
   */
  authorize(req: DispatchRequest): DispatchVerdict {
    const payloadHash = callHash(req.payload ?? null);
    if (!(KNOWN_AGENTS as readonly string[]).includes(req.agent)) {
      return this.deny('grant', req, 'UNKNOWN_AGENT',
        `Unknown agent "${req.agent}" denied by default`, payloadHash);
    }
    if (!req.knownTools || ![...req.knownTools].includes(req.tool)) {
      return this.deny('grant', req, 'UNKNOWN_TOOL',
        `Unknown tool "${req.tool}" denied by default`, payloadHash);
    }
    if (!(req.surface in SURFACES)) {
      return this.deny('grant', req, 'UNKNOWN_SURFACE',
        `Unknown surface "${req.surface}" denied by default`, payloadHash);
    }
    if (!(AGENT_SCOPES as string[]).includes(req.scope)) {
      return this.deny('grant', req, 'UNKNOWN_SCOPE',
        `Unknown scope "${req.scope}" denied by default`, payloadHash);
    }
    const grant = this.grants.find((g) => g.agent === req.agent && g.surface === req.surface);
    if (!grant || !grant.scopes.includes(req.scope as AgentScope)) {
      return this.deny('grant', req, 'SCOPE_DENIED',
        `${req.agent} holds no ${req.scope} scope on ${req.surface}; escalation refused`,
        payloadHash);
    }
    const scope = req.scope as AgentScope;
    const needsApproval = APPROVAL_SCOPES.includes(scope);
    const legs = req.task ?? {};
    const trifecta = !!(legs.privateData && legs.untrustedContent && legs.externalCommunication);
    const sensitive = req.destination === 'external'
      ? classifyPayload(req.payload)
      : { secret: false, financial: false, privateData: false, kinds: [] as string[] };
    const sensitiveExternal = sensitive.secret || sensitive.financial || sensitive.privateData;

    if ((needsApproval || trifecta || sensitiveExternal) && !req.approvalId) {
      const proposal = this.propose(req);
      if (trifecta) {
        return this.deny('trifecta', req, 'TRIFECTA',
          'Lethal trifecta in one task: private data + untrusted content + external communication. Blocked; approve the exact payload or strip a leg',
          payloadHash, proposal.id);
      }
      if (sensitiveExternal) {
        return this.deny('dispatch', req, 'SENSITIVE_EXTERNAL',
          `Sensitive payload (${sensitive.kinds.join(', ')}) to an external destination blocked without approval; value not recorded`,
          payloadHash, proposal.id);
      }
      return this.deny('approval', req, 'APPROVAL_REQUIRED',
        `${scope} on ${req.surface} needs approval of the exact payload first`,
        payloadHash, proposal.id);
    }
    if (needsApproval || trifecta || sensitiveExternal) {
      const problem = this.spendApproval(req, payloadHash);
      if (problem) {
        return this.deny(trifecta ? 'trifecta' : 'approval', req, 'APPROVAL_INVALID',
          `Approval gate refused: ${problem}`, payloadHash);
      }
    }
    const receipt = this.monitor.append('dispatch', req.agent, req.tool, 'allow',
      `${scope} on ${req.surface} within grant${needsApproval ? ', approval consumed' : ''}`,
      payloadHash);
    return { ok: true, receipt };
  }

  /** Authorize, then run the handler only on allow. Denial runs nothing. */
  async dispatch<T>(
    req: DispatchRequest,
    handler: () => Promise<T> | T,
  ): Promise<{ ok: true; value: T; receipt: MonitorReceipt }
    | { ok: false; code: DenyCode; reason: string; receipt: MonitorReceipt; proposalId?: string }> {
    const verdict = this.authorize(req);
    if (!verdict.ok) return verdict;
    return { ok: true, value: await handler(), receipt: verdict.receipt };
  }
}
