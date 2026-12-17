// Desk contract: AnF side of the KevoRoom desk/pill/numbered contracts.
// Accessibility tree first, screenshot only as fallback. Dry-run is the
// default; nothing acts without explicit approval, and expiry is never
// consent. Password/editable/disabled controls are never numbered or invoked.

export type DeskMode = 'dry-run' | 'guide' | 'background' | 'drive';
export type DeskState = 'idle' | 'planned' | 'confirm' | 'acting' | 'done' | 'stopped';
export type InvokeKind = 'invoke' | 'click-centre' | 'screenshot';

export interface Bounds { x: number; y: number; w: number; h: number }
export interface DeskControl {
  id: string;
  name: string;
  role: string;
  bounds: Bounds;
  enabled?: boolean;
  editable?: boolean;
  password?: boolean;
  invokable?: boolean;
  windowId?: string;
}
export interface DeskStep {
  title: string;
  controlId?: string;
  kind: InvokeKind;
  approvalClass: boolean;
  startedAt?: number;
  finishedAt?: number;
  ok?: boolean;
}
export interface Badge { n: number; controlId: string; name: string; bounds: Bounds }

const APPROVAL = /\b(send|sending|sent|pay|paying|payment|delete|deleting|wipe|wiping|release|releasing|spend|spending|buy|buying|purchase|email|mail|message|transfer|submit|confirm order|place order)\b/i;

export function isApprovalClass(title: string): boolean {
  return APPROVAL.test(title);
}

export function eligible(c: DeskControl): boolean {
  return c.enabled !== false && !c.editable && !c.password
    && c.bounds.w > 0 && c.bounds.h > 0 && c.name.trim().length > 0;
}

/** Resolve a spoken/typed query: invokable match > click-centre > screenshot. */
export function resolveTarget(controls: DeskControl[], query: string):
  { kind: InvokeKind; control?: DeskControl; reason: string } {
  const q = query.trim().toLowerCase();
  if (!q) return { kind: 'screenshot', reason: 'empty query' };
  const matches = controls.filter((c) => eligible(c) && c.name.toLowerCase().includes(q));
  if (matches.length === 0) return { kind: 'screenshot', reason: 'no accessibility match' };
  const exact = matches.filter((c) => c.name.toLowerCase() === q);
  const pool = exact.length ? exact : matches;
  if (pool.length > 1 && exact.length !== 1) {
    return { kind: 'screenshot', reason: 'ambiguous match; show numbers' };
  }
  const control = pool[0];
  return control.invokable
    ? { kind: 'invoke', control, reason: 'accessibility invoke; pointer stays put' }
    : { kind: 'click-centre', control, reason: 'no invoke pattern; click centre after approval' };
}

/** Numbered badges: cap 48, duplicates and overlapping badges skipped. */
export function numberControls(controls: DeskControl[], cap = 48): { badges: Badge[]; skipped: string[] } {
  const badges: Badge[] = [];
  const skipped: string[] = [];
  const seen = new Map<string, number>();
  for (const c of controls) {
    if (!eligible(c)) { skipped.push(`${c.id}: ineligible`); continue; }
    const key = c.name.toLowerCase();
    seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  for (const c of controls) {
    if (badges.length >= cap) { skipped.push(`${c.id}: cap`); continue; }
    if (!eligible(c)) continue;
    if ((seen.get(c.name.toLowerCase()) ?? 0) > 1) { skipped.push(`${c.id}: duplicate name`); continue; }
    const overlap = badges.some((b) => Math.abs(b.bounds.x - c.bounds.x) < 24 && Math.abs(b.bounds.y - c.bounds.y) < 24);
    if (overlap) { skipped.push(`${c.id}: overlapping badge`); continue; }
    badges.push({ n: badges.length + 1, controlId: c.id, name: c.name, bounds: c.bounds });
  }
  return { badges, skipped };
}

export function drifted(before: Bounds, after: Bounds, tolerancePx = 24): boolean {
  return Math.abs(before.x - after.x) > tolerancePx || Math.abs(before.y - after.y) > tolerancePx
    || Math.abs(before.w - after.w) > tolerancePx || Math.abs(before.h - after.h) > tolerancePx;
}

export interface DeskSnapshot {
  mode: DeskMode; state: DeskState; acts: boolean; pointerMoves: boolean;
  steps: DeskStep[]; badges: Badge[]; expiresAt: number | null; note: string;
}

/**
 * One desk session. Mode switches only while idle; drive needs explicit
 * enable; approval-class steps park in confirm in every mode; a countdown
 * expiry stops and never auto-approves; kill resets to dry-run.
 */
export class DeskSession {
  mode: DeskMode = 'dry-run';
  state: DeskState = 'idle';
  steps: DeskStep[] = [];
  badges: Badge[] = [];
  private badgeExpiry = 0;
  private confirmExpiry: number | null = null;
  note = 'Dry-run: nothing will be clicked.';

  constructor(private now: () => number = () => Date.now()) {}

  setMode(mode: DeskMode, allowDrive = false): boolean {
    if (this.state !== 'idle' && this.state !== 'done' && this.state !== 'stopped') return false;
    if (mode === 'drive' && allowDrive !== true) return false;
    this.mode = mode;
    this.note = mode === 'dry-run' ? 'Dry-run: nothing will be clicked.'
      : mode === 'guide' ? 'Guide: highlights only, never acts.'
      : mode === 'background' ? 'Background: pointer stays put.'
      : 'Drive: real pointer, you can take over any time.';
    return true;
  }

  get acts(): boolean { return this.mode === 'background' || this.mode === 'drive'; }
  get pointerMoves(): boolean { return this.mode === 'drive'; }

  showNumbers(controls: DeskControl[]): Badge[] {
    this.badges = numberControls(controls).badges;
    this.badgeExpiry = this.now() + 20_000;
    return this.badges;
  }

  /** Plan one action. Returns the step; approval-class parks in confirm. */
  plan(title: string, controls: DeskControl[], query?: string): DeskStep {
    if (this.state === 'confirm') return this.steps[0]; // pending approval is never silently replaced
    const target = resolveTarget(controls, query ?? title);
    const step: DeskStep = {
      title, controlId: target.control?.id, kind: target.kind,
      approvalClass: isApprovalClass(title), startedAt: this.now(),
    };
    this.steps = [step];
    if (step.approvalClass || this.acts) {
      this.state = 'confirm';
      this.confirmExpiry = this.now() + 30_000;
      const targetName = target.control?.name ?? 'no matched control';
      this.note = `Approve: ${title} → ${targetName} (${step.kind})? Nothing happens until you approve.`;
    } else {
      this.state = 'planned';
      this.note = this.mode === 'guide' ? 'Highlighted only.' : 'Dry-run plan only.';
      step.finishedAt = this.now(); step.ok = true;
    }
    return step;
  }

  /** Explicit boolean approval only; anything else is a refusal. */
  confirm(approve: unknown): { acted: boolean; reason: string } {
    if (this.state !== 'confirm') return { acted: false, reason: 'nothing to confirm' };
    if (this.confirmExpiry !== null && this.now() > this.confirmExpiry) {
      this.stop('Approval expired. Nothing happened.');
      return { acted: false, reason: 'expired; expiry is never consent' };
    }
    if (approve !== true) {
      this.stop('Not approved. Nothing happened.');
      return { acted: false, reason: 'not approved' };
    }
    const step = this.steps[0];
    this.state = 'acting';
    step.finishedAt = this.now();
    step.ok = true;
    this.state = 'done';
    this.confirmExpiry = null;
    this.note = this.acts ? 'Done.' : 'Approved plan recorded; mode does not act.';
    return { acted: this.acts, reason: this.note };
  }

  selectBadge(n: number): Badge | null {
    if (this.now() > this.badgeExpiry) { this.badges = []; return null; }
    const badge = this.badges.find((b) => b.n === n) ?? null;
    if (badge) this.badges = []; // selecting consumes the list
    return badge;
  }

  stop(note = 'Stopped.'): void {
    this.state = 'stopped';
    this.badges = [];
    this.confirmExpiry = null;
    this.note = note;
  }

  kill(): void {
    this.stop('Stopped. Back to dry-run.');
    this.mode = 'dry-run';
    this.steps = [];
  }

  snapshot(): DeskSnapshot {
    return {
      mode: this.mode, state: this.state, acts: this.acts,
      pointerMoves: this.pointerMoves, steps: this.steps,
      badges: this.now() > this.badgeExpiry ? [] : this.badges,
      expiresAt: this.confirmExpiry, note: this.note,
    };
  }
}
