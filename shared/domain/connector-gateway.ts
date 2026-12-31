// Connector gateway — one door, many apps, honest gates (original).
//
// Lesson adopted: a single gateway with a few meta-tools (discover /
// plan / confirm / receipt) beats wiring every app into the assistant
// by hand. The rules that keep it ours, enforced here in code:
// - Per-connector grants: each connector has its own risk ceiling,
//   allowed sources, private-data opt-in, optional expiry, and revoke.
//   Default grant is read-only; raising it is a deliberate tap.
// - Voice never sends or deletes alone: send/delete (and write) need
//   a confirmation token, and a token can only be redeemed by a
//   non-voice tap. A spoken "yes" is rejected and receipted.
// - Private data never leaves the device silently: work is private
//   unless explicitly marked public, and a hosted connector needs a
//   per-connector private-data opt-in before private work may plan.
// - Every verdict and confirmation leaves a receipt.
// Pure core, no network, no accounts. Execution stays with the host
// connector; this module decides what may run.

export type Risk = 'read' | 'write' | 'send' | 'delete';
export type Locality = 'local' | 'hosted';
export type Source = 'voice' | 'typed' | 'tap' | 'schedule';
export type Verdict = 'run' | 'confirm' | 'blocked';

export const RISK_ORDER: Record<Risk, number> = { read: 0, write: 1, send: 2, delete: 3 };
export const CONFIRM_TTL_MS = 120_000;

export interface GatewayAction { id: string; risk: Risk; summary: string }
export interface ConnectorDef {
  id: string; name: string; locality: Locality; actions: GatewayAction[];
}
export interface Grant {
  connectorId: string;
  maxRisk: Risk;
  sources: Source[];
  /** Explicit per-connector opt-in: private data may go to this hosted connector. */
  privateData: boolean;
  expiresAt?: number;
  revoked?: boolean;
}
export interface PlanRequest {
  connectorId: string; actionId: string; source: Source;
  /** Default true. Only explicitly public work may skip the hosted gate. */
  private?: boolean;
  earsConfidence?: number;
  now?: number;
}
export interface Plan {
  id: string; connectorId: string; actionId: string; risk: Risk | null;
  source: Source; verdict: Verdict; reason: string;
  /** Private unless explicitly public; rechecked against grants later. */
  private?: boolean;
  confirmToken?: string; confirmExpiresAt?: number;
}
export interface Receipt {
  at: number; connectorId: string; actionId: string;
  event: 'planned' | 'confirmed' | 'confirm-rejected' | 'authorized' | 'denied';
  verdict: Verdict; detail: string;
}

export function defaultGrant(connectorId: string): Grant {
  return { connectorId, maxRisk: 'read', sources: ['voice', 'typed', 'tap'], privateData: false };
}

/** Built-in catalogue. Locality is declared, never guessed. */
export const CONNECTORS: ConnectorDef[] = [
  { id: 'notes', name: 'Notes (on this device)', locality: 'local', actions: [
    { id: 'search', risk: 'read', summary: 'search notes' },
    { id: 'create', risk: 'write', summary: 'create a note' },
    { id: 'delete', risk: 'delete', summary: 'delete a note' } ] },
  { id: 'files', name: 'Files (on this device)', locality: 'local', actions: [
    { id: 'search', risk: 'read', summary: 'search files' },
    { id: 'move', risk: 'write', summary: 'move a file' },
    { id: 'delete', risk: 'delete', summary: 'delete a file' } ] },
  { id: 'home', name: 'Home devices (local network)', locality: 'local', actions: [
    { id: 'status', risk: 'read', summary: 'home device status' },
    { id: 'switch', risk: 'write', summary: 'switch a home device' } ] },
  { id: 'mail', name: 'Mail (hosted provider)', locality: 'hosted', actions: [
    { id: 'search', risk: 'read', summary: 'search mail messages' },
    { id: 'draft', risk: 'write', summary: 'draft a mail message' },
    { id: 'send', risk: 'send', summary: 'send a mail message' },
    { id: 'delete', risk: 'delete', summary: 'delete a mail message' } ] },
  { id: 'calendar', name: 'Calendar (hosted provider)', locality: 'hosted', actions: [
    { id: 'list', risk: 'read', summary: 'list calendar events' },
    { id: 'create', risk: 'write', summary: 'create a calendar event' },
    { id: 'invite', risk: 'send', summary: 'send a calendar invite' } ] },
];

let planSeq = 0;

export class ConnectorGateway {
  private connectors = new Map<string, ConnectorDef>();
  private grants = new Map<string, Grant>();
  private pending = new Map<string, Plan>();
  private issued = new Map<string, Plan>();
  private confirmedIds = new Set<string>();
  readonly receipts: Receipt[] = [];

  constructor(connectors: ConnectorDef[] = CONNECTORS, grants: Grant[] = []) {
    for (const c of connectors) this.register(c);
    for (const g of grants) this.grants.set(g.connectorId, { ...g, sources: [...g.sources] });
  }

  register(c: ConnectorDef): void {
    if (this.connectors.has(c.id)) throw new Error(`duplicate connector ${c.id}`);
    this.connectors.set(c.id, c);
    if (!this.grants.has(c.id)) this.grants.set(c.id, defaultGrant(c.id));
  }

  grantFor(connectorId: string): Grant {
    const g = this.grants.get(connectorId) ?? defaultGrant(connectorId);
    return { ...g, sources: [...g.sources] };
  }

  /** Why the CURRENT grant no longer allows this issued plan, or null. */
  private grantBlock(p: Plan, now: number): string | null {
    const c = this.connectors.get(p.connectorId);
    if (!c || p.risk === null) return 'unknown connector or action';
    const g = this.grantFor(p.connectorId);
    if (g.revoked) return `${c.name} grant was revoked after this plan was issued`;
    if (g.expiresAt !== undefined && now > g.expiresAt)
      return `${c.name} grant expired after this plan was issued`;
    if (!g.sources.includes(p.source))
      return `${p.source} is no longer an allowed source for ${c.name}`;
    if (RISK_ORDER[p.risk] > RISK_ORDER[g.maxRisk])
      return `${p.risk} is now above the ${g.maxRisk} ceiling granted to ${c.name}`;
    if (p.private !== false && c.locality === 'hosted' && !g.privateData)
      return `private-data opt-in for ${c.name} was withdrawn after this plan was issued`;
    return null;
  }

  // A grant replacement is a new authority epoch, even if it restores the
  // previous values. Outstanding plans and taps belong to the old epoch.
  private forgetPlan(id: string): void {
    this.issued.delete(id);
    this.pending.delete(id);
    this.confirmedIds.delete(id);
  }

  private invalidatePlans(connectorId: string): void {
    for (const [id, plan] of this.issued) {
      if (plan.connectorId === connectorId) this.forgetPlan(id);
    }
  }

  setGrant(grant: Grant): void {
    this.invalidatePlans(grant.connectorId);
    this.grants.set(grant.connectorId, { ...grant, sources: [...grant.sources] });
  }

  revoke(connectorId: string): void {
    const g = this.grantFor(connectorId);
    this.setGrant({ ...g, revoked: true, maxRisk: 'read', privateData: false });
  }

  /** Meta-tool 1: discover. Actions above the grant ceiling show locked. */
  discover(query: string): { connectorId: string; actionId: string; risk: Risk; summary: string; locked: boolean }[] {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const hits: { score: number; connectorId: string; actionId: string; risk: Risk; summary: string; locked: boolean }[] = [];
    for (const c of this.connectors.values()) {
      const g = this.grantFor(c.id);
      if (g.revoked) continue;
      for (const a of c.actions) {
        const hay = `${c.name} ${a.id} ${a.summary}`.toLowerCase();
        const score = words.filter((w) => hay.includes(w)).length;
        if (score) hits.push({ score, connectorId: c.id, actionId: a.id, risk: a.risk,
          summary: a.summary, locked: RISK_ORDER[a.risk] > RISK_ORDER[g.maxRisk] });
      }
    }
    hits.sort((x, y) => y.score - x.score || x.connectorId.localeCompare(y.connectorId));
    return hits.map(({ score: _score, ...rest }) => rest);
  }

  /** Meta-tool 2: plan — the gate. */
  plan(req: PlanRequest): Plan {
    const now = req.now ?? Date.now();
    const id = `plan-${++planSeq}`;
    const done = (verdict: Verdict, reason: string, risk: Risk | null, extra: Partial<Plan> = {}): Plan => {
      const p: Plan = { id, connectorId: req.connectorId, actionId: req.actionId, risk,
        source: req.source, verdict, reason, private: req.private !== false, ...extra };
      // Private copies: caller edits to the returned plan (token,
      // expiry, verdict) must never change what confirm/authorize see.
      this.issued.set(id, {...p});
      if (verdict === 'confirm') this.pending.set(id, {...p});
      this.receipts.push({ at: now, connectorId: req.connectorId, actionId: req.actionId,
        event: 'planned', verdict, detail: reason });
      return p;
    };
    const c = this.connectors.get(req.connectorId);
    if (!c) return done('blocked', 'unknown connector', null);
    const action = c.actions.find((a) => a.id === req.actionId);
    if (!action) return done('blocked', 'unknown action', null);
    const g = this.grantFor(c.id);
    if (g.revoked) return done('blocked', `${c.name} grant is revoked`, action.risk);
    if (g.expiresAt !== undefined && now > g.expiresAt)
      return done('blocked', `${c.name} grant expired — renew it with a tap`, action.risk);
    if (!g.sources.includes(req.source))
      return done('blocked', `${req.source} is not an allowed source for ${c.name}`, action.risk);
    if (RISK_ORDER[action.risk] > RISK_ORDER[g.maxRisk])
      return done('blocked',
        `${action.risk} is above the ${g.maxRisk} ceiling granted to ${c.name} — raise the grant deliberately, not by voice`,
        action.risk);
    const isPrivate = req.private !== false; // private unless explicitly public
    if (isPrivate && c.locality === 'hosted' && !g.privateData)
      return done('blocked',
        `private work stays on this device; ${c.name} is hosted and has no private-data opt-in`,
        action.risk);
    if (req.source === 'voice' && (req.earsConfidence === undefined || !Number.isFinite(req.earsConfidence) || req.earsConfidence < 0.7))
      return done('confirm', 'ears are not sure what was said — confirm on screen', action.risk,
        this.token(now));
    if (action.risk !== 'read')
      return done('confirm',
        req.source === 'voice'
          ? `voice alone never ${action.risk === 'send' ? 'sends' : action.risk === 'delete' ? 'deletes' : 'writes'} — confirm with a tap`
          : `${action.risk} needs a tap to confirm`,
        action.risk, this.token(now));
    return done('run', 'read-only within grant, safe to run', action.risk);
  }

  private token(now: number): Partial<Plan> {
    const rand = globalThis.crypto?.randomUUID?.() ?? `${++planSeq}-${now.toString(36)}-${Math.random().toString(36).slice(2)}`;
    return { confirmToken: `ct-${rand}`, confirmExpiresAt: now + CONFIRM_TTL_MS };
  }

  /**
   * Meta-tool 3: confirm. Only a non-voice tap redeems a token,
   * once, before it expires, for the exact plan it was issued to.
   */
  confirm(planId: string, token: string, source: Source, now = Date.now()): { ok: boolean; reason: string } {
    const p = this.pending.get(planId);
    const reject = (reason: string) => {
      this.receipts.push({ at: now, connectorId: p?.connectorId ?? '?', actionId: p?.actionId ?? '?',
        event: 'confirm-rejected', verdict: 'blocked', detail: reason });
      return { ok: false, reason };
    };
    if (!p) return reject('no such pending plan (already confirmed, expired, or never planned)');
    if (source === 'voice') return reject('a spoken yes never confirms — tap to confirm');
    if (source !== 'tap') return reject(`confirmation must be a tap, not ${source}`);
    if (token !== p.confirmToken) return reject('confirmation token does not match this plan');
    if (!Number.isFinite(now) || p.confirmExpiresAt === undefined || !Number.isFinite(p.confirmExpiresAt) || now > p.confirmExpiresAt) {
      this.forgetPlan(planId);
      return reject('confirmation expired — plan it again');
    }
    const block = this.grantBlock(p, now);
    if (block) {
      this.forgetPlan(planId);
      return reject(`${block} — plan it again under the current grant`);
    }
    this.pending.delete(planId); // single use
    this.confirmedIds.add(planId);
    this.receipts.push({ at: now, connectorId: p.connectorId, actionId: p.actionId,
      event: 'confirmed', verdict: 'run', detail: `confirmed by tap (${p.risk})` });
    return { ok: true, reason: 'confirmed by tap' };
  }

  /** Final gate before the host executes: run, or confirmed. Nothing else. */
  authorize(plan: Plan, _confirmed = false, now = Date.now()): boolean {
    // A caller-supplied boolean or a forged/mutated plan never authorizes:
    // only a plan this gateway issued, unchanged, and (for confirm
    // verdicts) redeemed by a tap through confirm() may run, once.
    const issued = this.issued.get(plan.id);
    const unchanged = !!issued && issued.connectorId === plan.connectorId &&
      issued.actionId === plan.actionId && issued.risk === plan.risk &&
      issued.verdict === plan.verdict && issued.source === plan.source && issued.private === plan.private;
    // Grants are rechecked at the final gate too: a revoke, opt-out,
    // ceiling cut, or expiry after planning/confirmation stops the run.
    const stillGranted = !!issued && Number.isFinite(now) && this.grantBlock(issued, now) === null;
    const withinDeadline = !!issued && (issued.verdict !== 'confirm' ||
      (issued.confirmExpiresAt !== undefined && Number.isFinite(issued.confirmExpiresAt) &&
        now <= issued.confirmExpiresAt));
    const ok = unchanged && stillGranted && withinDeadline && (plan.verdict === 'run' ||
      (plan.verdict === 'confirm' && this.confirmedIds.has(plan.id)));
    if (ok || (issued && (!stillGranted || !withinDeadline))) this.forgetPlan(plan.id);
    this.receipts.push({ at: now, connectorId: plan.connectorId, actionId: plan.actionId,
      event: ok ? 'authorized' : 'denied', verdict: plan.verdict,
      detail: ok ? 'host may execute' : 'host must not execute' });
    return ok;
  }
}

// --- Grant persistence (device-local only) ---
export interface GrantStore {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}
const GRANTS_KEY = 'anf.connector-gateway.grants.v1';
const RISKS: Risk[] = ['read', 'write', 'send', 'delete'];
const SOURCES: Source[] = ['voice', 'typed', 'tap', 'schedule'];

export function normalizeGrants(raw: unknown): Grant[] {
  if (!Array.isArray(raw)) return [];
  const out: Grant[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const g = item as Record<string, unknown>;
    if (typeof g.connectorId !== 'string' || !g.connectorId) continue;
    out.push({
      connectorId: g.connectorId,
      maxRisk: RISKS.includes(g.maxRisk as Risk) ? (g.maxRisk as Risk) : 'read',
      sources: Array.isArray(g.sources)
        ? (g.sources.filter((s) => SOURCES.includes(s as Source)) as Source[])
        : ['voice', 'typed', 'tap'],
      privateData: g.privateData === true,
      expiresAt: typeof g.expiresAt === 'number' && Number.isFinite(g.expiresAt) ? g.expiresAt : undefined,
      revoked: g.revoked === true,
    });
  }
  return out;
}

export function loadGrants(store: GrantStore): Grant[] {
  try { return normalizeGrants(JSON.parse(store.getItem(GRANTS_KEY) ?? '[]')); }
  catch { return []; }
}

export function saveGrants(store: GrantStore, grants: Grant[]): void {
  store.setItem(GRANTS_KEY, JSON.stringify(grants));
}

export function renderGatewayText(gw: ConnectorGateway): string {
  const lines = ['Connector gateway — grants on this device'];
  for (const c of CONNECTORS) {
    const g = gw.grantFor(c.id);
    lines.push(`- ${c.name}: ceiling ${g.revoked ? 'revoked' : g.maxRisk}, sources ${g.sources.join('/')}, ` +
      `private data ${c.locality === 'local' ? 'stays local' : g.privateData ? 'opted in' : 'blocked'}`);
  }
  lines.push('Voice alone never sends or deletes; confirmation is a tap.');
  lines.push('Private work is blocked from hosted connectors without a per-connector opt-in.');
  return lines.join('\n');
}
