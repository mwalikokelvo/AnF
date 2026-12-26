/**
 * Watch desk panel (dashboard). Full-access connector framework:
 * registry with read/change verbs in waves, watchers over adapter
 * records, capped morning digest, draft-in-voice, exact-action
 * approval, recurring jobs. Records here are synthetic until the user
 * connects a real account; data stays in this install.
 */
import { h } from '../views/dom';
import {
  CONNECTOR_REGISTRY, DEFAULT_RULES, WATCH_DESK_LIMITS, advanceLead, approveAction,
  followUpVerb, connectorsByWave, detectForgotten, draftFollowUp, evaluateJobs, executeApproved,
  morningDigest, parseJobSpec, standingRulesLines, syntheticAdapter,
  syntheticRecords, watchDeskReceipt, type Finding, type LeadStage, type StandingRules, type WatchJob,
} from './watch-desk';

export function createWatchDeskPanel(
  save: (md: string) => Promise<void>,
  notify: (t: string) => void,
) {
  let now = new Date().toISOString();
  let records = syntheticRecords(now);
  let findings: Finding[] = [];
  const jobs: WatchJob[] = [];
  const lastRuns: Record<string, string> = {};
  let leadStage: LeadStage = 'inquiry';
  const rules: StandingRules = { voice: { ...DEFAULT_RULES.voice }, suppressions: [], sourcePrecedence: [] };
  const status = h('p', { role: 'status', class: 'hint' });
  const out = h('pre', { class: 'review-output watch-desk-output', hidden: true });
  const draftBox = h('textarea', {
    class: 'review-input', rows: 6, 'aria-label': 'Draft follow-up (edit before approving)',
  });
  const approvalBox = h('input', {
    type: 'text', class: 'review-input',
    'aria-label': 'Approval: thumbs-up, yes, or voice-note transcript',
    placeholder: 'Approve with 👍, "yes", or a voice-note transcript',
  });
  const pick = h('select', { class: 'review-input', 'aria-label': 'Finding to draft for' });
  const signOffBox = h('input', { type: 'text', class: 'review-input', value: rules.voice.signOff,
    'aria-label': 'Draft sign-off (voice teaching)', placeholder: 'Sign-off, e.g. With thanks' });
  const avoidBox = h('input', { type: 'text', class: 'review-input',
    'aria-label': 'Words to avoid in drafts, comma separated', placeholder: 'Avoid words, comma separated' });
  const jobBox = h('input', {
    type: 'text', class: 'review-input',
    'aria-label': 'Watcher job, e.g. Monday 08:00 unanswered list',
    placeholder: 'Job: Monday 08:00 unanswered list',
  });

  let generation = 0;
  let pending = false;
  let approvedDraft: { recordId: string; text: string } | null = null;
  let approvalContext: { recordId: string; text: string } | null = null;
  const invalidate = () => { generation++; approvalBox.value = ''; approvalContext = null; approvedDraft = null; };
  approvalBox.addEventListener('input', () => {
    approvalContext = { recordId: pick.value, text: draftBox.value };
  });
  draftBox.addEventListener('input', invalidate);
  const render = (note: string) => {
    const digest = morningDigest(findings, 7, 3);
    out.textContent = watchDeskReceipt(findings, digest, jobs, now.slice(0, 10))
      + '\n\nStanding rules (editable memory):\n'
      + standingRulesLines(rules).map((l) => `- ${l}`).join('\n')
      + '\n\nConnectors by wave: '
      + [1, 2, 3, 4].map((w) => `wave ${w}: ${connectorsByWave(w).map((s) => s.label).join(', ')}`).join('\n');
    out.hidden = false;
    status.textContent = note;
  };

  const run = h('button', { text: 'Run watchers (synthetic records)', type: 'button', onclick: () => {
    invalidate();
    now = new Date().toISOString();
    records = syntheticRecords(now);
    findings = detectForgotten(records, now, undefined, rules.suppressions);
    pick.replaceChildren(...findings.map((f) => h('option', {
      value: f.recordId, text: `${f.kind}: ${f.title} (${f.party})${f.schoolEmail ? ' [copy-paste only]' : ''}`,
    })));
    const top = findings[0];
    pick.value = top?.recordId ?? ''; draftBox.value = top ? draftFollowUp(top, rules.voice) : '';
    const firedAt = now;
    const fired = evaluateJobs(jobs, findings, records, firedAt, lastRuns);
    for (const x of fired) lastRuns[x.job.id] = x.handledIds ? x.handledIds.join(',') : firedAt;
    if (fired.length) notify(fired.map((x) => x.report).join(' '));
    render(`${findings.length} finding(s) across ${CONNECTOR_REGISTRY.length} registered connectors. `
      + 'Draft for the top item is below — edit it, then approve that exact text. Nothing sends without approval.');
  } });
  pick.addEventListener('change', () => {
    invalidate();
    const f = findings.find((x) => x.recordId === pick.value);
    if (f) draftBox.value = draftFollowUp(f, rules.voice);
  });
  const approve = h('button', { text: 'Approve exact draft', type: 'button', onclick: () => {
    // Detached/closed panels cannot consume a visible approval signal.
    if (!draftBox.isConnected || !draftBox.getClientRects().length || draftBox.closest('[hidden],[inert],[aria-hidden=true]')) return;
    const top = findings.find((f) => f.recordId === pick.value);
    if (!top) { approvalBox.value = ''; render('Selected finding no longer exists (suppressed or stale) — run watchers and pick again. Nothing sent.'); return; }
    if (pending || (approvedDraft?.recordId === top.recordId && approvedDraft.text === draftBox.value)) {
      render('This draft already has an approval attempt. Edit or select a fresh draft before approving again.'); return;
    }
    if (!approvalContext || approvalContext.recordId !== top.recordId || approvalContext.text !== draftBox.value) {
      approvalBox.value = ''; approvalContext = null;
      render('Draft or recipient changed — enter a new approval for the current draft. Nothing sent.'); return;
    }
    const verb = followUpVerb(top.connectorId);
    if (!verb) { approvalBox.value = ''; approvalContext = null; render('This finding has no supported action route. Nothing sent.'); return; }
    const action = {
      id: `draft-${top.recordId}`, recordId: top.recordId, connectorId: top.connectorId,
      verb, to: top.party, text: draftBox.value, schoolEmail: top.schoolEmail,
    };
    const approved = approveAction(action, approvalBox.value, approvalBox.value.trim() === '👍' ? 'thumbs-up' : 'text');
    approvalBox.value = ''; approvalContext = null;
    if (!approved.ok || !approved.action) { render(approved.reason); return; }
    pending = true;
    approvedDraft = { recordId: top.recordId, text: action.text };
    const owner = generation;
    void executeApproved(syntheticAdapter(top.connectorId, records), approved.action)
      .then((r) => {
        if (owner !== generation || !draftBox.isConnected) return;
        if (r.copyPaste !== undefined) draftBox.value = r.copyPaste;
        render(r.ok && r.copyPaste === undefined
          ? `Synthetic action recorded — nothing was sent. Receipt: ${r.receipt ?? 'unavailable'} (synthetic adapter).`
          : `${r.reason}${r.copyPaste !== undefined ? ' Draft is in the box above — copy and paste it yourself.' : ''}`);
      })
      .catch((e) => { if (owner === generation && draftBox.isConnected) status.textContent = String(e); })
      .finally(() => { pending = false; });
  } });
  const addJob = h('button', { text: 'Add watcher job', type: 'button', onclick: () => {
    const job = parseJobSpec(jobBox.value);
    if (!job) { render('Could not read that job. Try "Monday 08:00 unanswered list" or "tell me when a deposit is late".'); return; }
    jobs.push(job);
    if (!findings.length) {
      now = new Date().toISOString();
      records = syntheticRecords(now);
      findings = detectForgotten(records, now, undefined, rules.suppressions);
    }
    const firedAt = new Date().toISOString(); const firedNow = evaluateJobs([job], findings, records, firedAt, lastRuns); if (firedNow.length) lastRuns[job.id] = firedNow[0].handledIds ? firedNow[0].handledIds.join(',') : firedAt; render(`Job added: ${job.name} (autonomy: ${job.autonomy}). Jobs are evaluated whenever watchers run in this panel${firedNow.length ? ` — firing now: ${firedNow[0].report}` : ''}; sends still need your approval.`);
  } });
  const rulesBtn = h('button', { text: 'Save voice rules', type: 'button', onclick: () => {
    rules.voice.signOff = signOffBox.value.trim() || rules.voice.signOff;
    rules.voice.avoidWords = avoidBox.value.split(',').map((w: string) => w.trim()).filter(Boolean);
    render(`Voice rules saved: sign-off "${rules.voice.signOff}"${rules.voice.avoidWords.length ? `, avoid ${rules.voice.avoidWords.join(', ')}` : ''}. Next drafts use them.`);
  } });
  const suppressBtn = h('button', { text: 'Stop bringing selected up', type: 'button', onclick: () => {
    invalidate();
    if (!pick.value) { render('Run the watchers and select a finding first.'); return; }
    if (!rules.suppressions.includes(pick.value)) rules.suppressions.push(pick.value);
    const suppressedId = pick.value;
    findings = findings.filter((f) => f.recordId !== suppressedId);
    pick.replaceChildren(...findings.map((f) => h('option', {
      value: f.recordId, text: `${f.kind}: ${f.title} (${f.party})${f.schoolEmail ? ' [copy-paste only]' : ''}`,
    })));
    const next = findings[0];
    pick.value = next?.recordId ?? '';
    draftBox.value = next ? draftFollowUp(next, rules.voice) : '';
    render(`Suppressed ${suppressedId}; watchers will skip it from now on.`);
  } });
  const leadBtn = h('button', { text: 'Advance lead pipeline', type: 'button', onclick: () => {
    const order: LeadStage[] = ['inquiry', 'quoted', 'proposal', 'contract', 'won'];
    const next = order[order.indexOf(leadStage) + 1];
    if (!next) { render(`Lead pipeline: ${leadStage} (final).`); return; }
    const r = advanceLead(leadStage, next);
    leadStage = r.stage;
    render(`Lead pipeline: ${r.reason} Stage now ${leadStage}. Quote/contract drafts still need your approval before sending.`);
  } });
  const saveBtn = h('button', { text: 'Save watch-desk receipt to today’s log', type: 'button', onclick: () => {
    if (out.hidden || !out.textContent) { render('Run the watchers first — receipt shown above.'); return; }
    void save('\n\n' + out.textContent).then(() => notify('Watch-desk receipt saved to today’s log.'))
      .catch((e) => { status.textContent = String(e); });
  } });

  return h('details', { class: 'dashboard-task-drawer review-panel watch-desk-panel' },
    h('summary', { text: 'Watch desk — connect everything, watchers, digest, approve drafts' }),
    h('p', { class: 'hint watch-desk-limits', text: WATCH_DESK_LIMITS }),
    h('div', { class: 'row' }, run, addJob, leadBtn, rulesBtn, suppressBtn, saveBtn),
    jobBox, signOffBox, avoidBox, pick, draftBox, approvalBox,
    h('div', { class: 'row' }, approve),
    status, out);
}
