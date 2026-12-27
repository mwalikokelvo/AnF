// Live loop — one spoken/typed intent, planned in the open, corrected
// mid-flight, paused before anything irreversible.
//
// Pattern adopted from studying real-time computer-use assistants
// (voice + screen context in one live loop, interrupt/correct while it
// works, pause before send/delete). Original code. This planner core
// runs typed actions only and never sends or deletes; user-granted
// computer use (repo rule 10) is a separate executor slice that must
// honour the same pauses, grants and receipts.
// Safe steps run through caller handlers; risky steps park until the
// user approves that exact step. "This/it" resolves only against a
// named context the caller supplies — no context, no guess: clarify.

export type StepKind =
  | 'capture-note' | 'draft-message' | 'move-task' | 'extract-list'
  | 'send-message' | 'delete-item' | 'clarify';

export interface LiveStep {
  id: number;
  kind: StepKind;
  label: string;
  detail: string;
  /** Risky steps never run without explicit per-step approval. */
  needsApproval: boolean;
  status: 'pending' | 'running' | 'done' | 'recorded' | 'failed' | 'paused' | 'skipped' | 'cancelled';
  /** Why a step failed, in plain words. Failed steps stay retryable. */
  error?: string;
}

export interface LiveContext {
  /** What "this/it" refers to right now, e.g. the open note's title. */
  currentTitle?: string;
  currentText?: string;
}

export interface LivePlan {
  intent: string;
  steps: LiveStep[];
  corrections: string[];
}

const RISKY: ReadonlySet<StepKind> = new Set(['send-message', 'delete-item']);

function step(id: number, kind: StepKind, label: string, detail: string): LiveStep {
  return {id, kind, label, detail, needsApproval: RISKY.has(kind), status: 'pending'};
}

/** Split one intent into typed steps. Deterministic; no model call. */
export function planIntent(raw: string, ctx: LiveContext = {}): LivePlan {
  const intent = raw.trim().replace(/\s+/g, ' ');
  const steps: LiveStep[] = [];
  let id = 0;
  if (!intent) {
    return {intent, corrections: [], steps: [
      step(id, 'clarify', 'Say or type what you want done', 'Empty intent — nothing planned.')]};
  }
  const contextName = ctx.currentTitle?.trim();

  // Chained clauses split only where the next clause starts another
  // supported action, so "note buy bread and milk" stays one capture.
  const ACTION = '(?:draft|write|compose|send|delete|remove|erase|trash|move|reschedule|push|note|capture|remember|make|list|extract|transcribe)';
  const clauses = intent
    .split(new RegExp(`\\s+(?:and then|then|and)\\s+(?=${ACTION}\\b)`, 'i'))
    .filter(Boolean);
  for (const clause of clauses) {
    const c = clause.toLowerCase();
    const refersToContext = /\b(this|it|that)\b/.test(c);
    const to = clause.match(/\b(?:to|for)\s+([A-Z][\w'-]*(?:\s+[A-Z][\w'-]*)?)/);
    const subject = clause.match(/\bsubject\s+(.+)$/i);
    if (/\b(send|email it|message)\b/.test(c) && /\bsend\b/.test(c)) {
      steps.push(step(id++, 'send-message', 'Send message',
        to ? `To ${to[1]} — pauses for your approval first.` : 'Pauses for your approval first.'));
    } else if (/\b(draft|write|compose)\b/.test(c) && /\b(email|message|mail)\b/.test(c)) {
      const body = clause.match(/\b(?:saying|that|:)\s+(.+)$/i);
      steps.push(step(id++, 'draft-message', 'Draft message',
        (to ? `To ${to[1]}. ` : '') +
        (body ? `Draft: ${body[1].trim()} ` : '') +
        'Draft only — sending is a separate, approved step.'));
    } else if (subject && steps.some((s) => s.kind === 'draft-message')) {
      const draft = steps.find((s) => s.kind === 'draft-message')!;
      draft.detail += ` Subject: ${subject[1].trim().replace(/\.$/, '')}.`;
    } else if (/\b(delete|remove|erase|trash)\b/.test(c)) {
      steps.push(step(id++, 'delete-item', 'Delete item',
        (contextName && refersToContext ? `"${contextName}" — ` : '') +
        'Pauses for your approval first; nothing is deleted by planning.'));
    } else if (/\b(move|reschedule|push)\b/.test(c) && /\b(tomorrow|today|next week|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/.test(c)) {
      const when = c.match(/\b(tomorrow|today|next week|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/)![1];
      if (refersToContext && !contextName) {
        steps.push(step(id++, 'clarify', 'Which item should move?',
          `"${clause}" points at something on screen, but no current item is named. Name it and re-plan — I will not guess.`));
      } else {
        steps.push(step(id++, 'move-task', `Move to ${when}`,
          contextName && refersToContext ? `"${contextName}" → ${when}.` : `${clause} → ${when}.`));
      }
    } else if (/\b(list|ingredients|extract|transcribe)\b/.test(c)) {
      const items = extractList(ctx.currentText ?? '');
      if (items.length) {
        steps.push(step(id++, 'extract-list', 'Make a list',
          items.map((i) => `- ${i}`).join('\n')));
      } else {
        steps.push(step(id++, 'clarify', 'No source text for a list yet',
          'Paste the source text in the panel, then re-plan. Nothing was extracted.'));
      }
    } else if (/\b(note|capture|remember|remind me)\b/.test(c)) {
      steps.push(step(id++, 'capture-note', 'Capture note',
        clause.replace(/^(note|capture|remember that|remind me to)\s+/i, '')));
    } else {
      steps.push(step(id++, 'clarify', 'Not a typed action I can run yet',
        `"${clause}" — I can capture it as a note, draft, move, list, or (with approval) send/delete. Rephrase, or capture it.`));
    }
  }
  return {intent, steps, corrections: []};
}

/** Lines that look like list items, from supplied text only. */
export function extractList(text: string): string[] {
  return text.split(/\r?\n/)
    .map((l) => l.trim().replace(/^[-*•]\s*/, ''))
    .filter((l) => l.length > 1 && l.length <= 120)
    .slice(0, 50);
}

/**
 * Mid-flight correction: mutates pending steps only. Done/paused steps
 * are history and never rewritten. Returns what changed, plainly.
 */
export function applyCorrection(plan: LivePlan, raw: string): string {
  const text = raw.trim().replace(/\s+/g, ' ');
  if (!text) return 'Empty correction — nothing changed.';
  const subject = text.match(/\bsubject\s+(.+)$/i);
  const draft = plan.steps.find((s) => s.kind === 'draft-message' && s.status === 'pending');
  if (subject && draft) {
    draft.detail = draft.detail.replace(/\s*Subject:.*$/, '') +
      ` Subject: ${subject[1].trim().replace(/\.$/, '')}.`;
    plan.corrections.push(text);
    return `Subject set on the pending draft. Nothing sent.`;
  }
  if (/\b(stop|cancel|never ?mind|forget it)\b/i.test(text)) {
    let n = 0;
    for (const s of plan.steps) if (s.status === 'pending') { s.status = 'cancelled'; n++; }
    plan.corrections.push(text);
    return `Stopped: ${n} pending step${n === 1 ? '' : 's'} cancelled. Done steps stay done.`;
  }
  if (/\b(faster|slower|go on|continue)\b/i.test(text)) {
    plan.corrections.push(text);
    return 'Noted. Speed here is your reading speed — steps run only when you approve them.';
  }
  plan.corrections.push(text);
  return `Correction recorded, not applied to any step: "${text}". Re-plan if it changes the job.`;
}

/**
 * Handler result is the proof, not a courtesy: resolve `true`/void only
 * when the action verifiably happened, `'recorded'` when only a
 * proposal/draft was saved (not executed), `false` when it did not
 * happen. Throwing also means it did not happen. Anything else would
 * let a receipt claim done for work nobody did.
 */
export type LiveHandlerResult = boolean | 'recorded' | void;
export interface LiveHandlers {
  captureNote?: (text: string) => Promise<LiveHandlerResult> | LiveHandlerResult;
  draftMessage?: (detail: string) => Promise<LiveHandlerResult> | LiveHandlerResult;
  moveTask?: (detail: string) => Promise<LiveHandlerResult> | LiveHandlerResult;
  extractList?: (detail: string) => Promise<LiveHandlerResult> | LiveHandlerResult;
}

/**
 * Run safe pending steps in order. Risky steps pause and stay paused
 * unless their id is in `approved` — approval is per exact step, and
 * a correction after approval does not carry approval to new text
 * (the caller re-approves). `cancelled()` is checked between steps:
 * interrupt wins over the plan.
 */
export async function runPlan(
  plan: LivePlan,
  handlers: LiveHandlers,
  approved: ReadonlySet<number> = new Set(),
  cancelled: () => boolean = () => false,
): Promise<LivePlan> {
  for (const s of plan.steps) {
    // Failed steps are retryable: a re-run tries them again.
    if (s.status !== 'pending' && s.status !== 'failed') continue;
    if (cancelled()) { s.status = 'cancelled'; continue; }
    if (s.needsApproval && !approved.has(s.id)) { s.status = 'paused'; continue; }
    if (s.kind === 'clarify') { s.status = 'skipped'; continue; }
    // Even approved, send/delete have no handler in this core by design:
    // the owning surface performs them after approval, never planning.
    if (s.kind === 'send-message' || s.kind === 'delete-item') { s.status = 'paused'; continue; }
    const handler = {
      'capture-note': handlers.captureNote,
      'draft-message': handlers.draftMessage,
      'move-task': handlers.moveTask,
      'extract-list': handlers.extractList,
    }[s.kind];
    if (!handler) { s.status = 'skipped'; continue; }
    s.status = 'running';
    try {
      const result = await handler(s.detail);
      if (result === false) {
        s.status = 'failed';
        s.error = 'The handler reported it did not happen. Nothing was saved.';
      } else {
        s.status = result === 'recorded' ? 'recorded' : 'done';
        delete s.error;
      }
    } catch (e) {
      s.status = 'failed';
      s.error = String(e).replace(/^Error:\s*/, '');
    }
  }
  return plan;
}

/** Receipt for today's log. States what did not happen, too. */
export function planReceipt(plan: LivePlan): string {
  const lines = plan.steps.map((s) =>
    `- [${s.status}] ${s.label}: ${s.detail.split('\n')[0]}` +
    (s.status === 'recorded' ? ' (proposal recorded — not executed)' : '') +
    (s.status === 'failed' && s.error ? ` (failed: ${s.error})` : '') +
    (s.needsApproval ? ' (needs your approval)' : ''));
  const corr = plan.corrections.length
    ? `\nCorrections: ${plan.corrections.join(' · ')}` : '';
  return `## Live loop\nIntent: ${plan.intent}\n${lines.join('\n')}${corr}\n` +
    'Planning sent nothing and deleted nothing; risky steps pause for approval.';
}
