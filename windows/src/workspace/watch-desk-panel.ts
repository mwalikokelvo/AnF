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
  connectorById, connectorsByWave, detectForgotten, draftFollowUp, evaluateJobs, executeApproved,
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
    now = new Date().toISOString();
    records = syntheticRecords(now);
    findings = detectForgotten(records, now, undefined, rules.suppressions);
    pick.replaceChildren(...findings.map((f) => h('option', {
      value: f.recordId, text: `${f.kind}: ${f.title} (${f.party})${f.schoolEmail ? ' [copy-paste only]' : ''}`,
    })));
    const top = findings[0];
    if (top) { pick.value = top.recordId; draftBox.value = draftFollowUp(top, rules.voice); }
    const firedAt = now;
    const fired = evaluateJobs(jobs, findings, records, firedAt, lastRuns);
    for (const x of fired) lastRuns[x.job.id] = x.handledIds ? x.handledIds.join(',') : firedAt;
    if (fired.length) notify(fired.map((x) => x.report).join(' '));
    render(`${findings.length} finding(s) across ${CONNECTOR_REGISTRY.length} registered connectors. `
      + 'Draft for the top item is below — edit it, then approve that exact text. Nothing sends without approval.');
  } });
  pick.addEventListener('change', () => {
    const f = findings.find((x) => x.recordId === pick.value);
    if (f) draftBox.value = draftFollowUp(f, rules.voice);
  });
  const approve = h('button', { text: 'Approve exact draft', type: 'button', onclick: () => {
    const top = findings.find((f) => f.recordId === pick.value);
    if (!top) { render('Selected finding no longer exists (suppressed or stale) — run watchers and pick again. Nothing sent.'); return; }
    const spec = connectorById(top.connectorId);
    const verb = top.kind === 'unanswered-review' ? 'post'
      : spec?.change.some((v) => v.toLowerCase().includes('send')) ? 'send message'
      : (spec?.change[0] ?? 'send message');
    const action = {
      id: `draft-${top.recordId}`, recordId: top.recordId, connectorId: top.connectorId,
      verb, to: top.party, text: draftBox.value, schoolEmail: top.schoolEmail,
    };
    const approved = approveAction(action, approvalBox.value, approvalBox.value.trim() === '👍' ? 'thumbs-up' : 'text');
    if (!approved.ok || !approved.action) { render(approved.reason); return; }
    void executeApproved(syntheticAdapter(top.connectorId, records), approved.action)
      .then((r) => {
        if (r.copyPaste) draftBox.value = r.copyPaste;
        render(`${r.reason}${r.receipt ? ` Receipt: ${r.receipt} (synthetic adapter).` : ''}${r.copyPaste ? ' Draft is in the box above — copy and paste it yourself.' : ''}`);
      })
      .catch((e) => { status.textContent = String(e); });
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
