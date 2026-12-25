/**
 * Watch desk panel (dashboard). Full-access connector framework:
 * registry with read/change verbs in waves, watchers over adapter
 * records, capped morning digest, draft-in-voice, exact-action
 * approval, recurring jobs. Records here are synthetic until the user
 * connects a real account; data stays in this install.
 */
import { h } from '../views/dom';
import {
  CONNECTOR_REGISTRY, DEFAULT_RULES, WATCH_DESK_LIMITS, approveAction,
  connectorsByWave, detectForgotten, draftFollowUp, executeApproved,
  morningDigest, parseJobSpec, standingRulesLines, syntheticAdapter,
  syntheticRecords, watchDeskReceipt, type Finding, type WatchJob,
} from './watch-desk';

export function createWatchDeskPanel(
  save: (md: string) => Promise<void>,
  notify: (t: string) => void,
) {
  const now = new Date().toISOString();
  const records = syntheticRecords(now);
  let findings: Finding[] = [];
  const jobs: WatchJob[] = [];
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
  const jobBox = h('input', {
    type: 'text', class: 'review-input',
    'aria-label': 'Watcher job, e.g. Monday 08:00 unanswered list',
    placeholder: 'Job: Monday 08:00 unanswered list',
  });

  const render = (note: string) => {
    const digest = morningDigest(findings, 7, 3);
    out.textContent = watchDeskReceipt(findings, digest, jobs, now.slice(0, 10))
      + '\n\nStanding rules (editable memory):\n'
      + standingRulesLines(DEFAULT_RULES).map((l) => `- ${l}`).join('\n')
      + '\n\nConnectors by wave: '
      + [1, 2, 3, 4].map((w) => `wave ${w}: ${connectorsByWave(w).map((s) => s.label).join(', ')}`).join('\n');
    out.hidden = false;
    status.textContent = note;
  };

  const run = h('button', { text: 'Run watchers (synthetic records)', type: 'button', onclick: () => {
    findings = detectForgotten(records, now, undefined, DEFAULT_RULES.suppressions);
    const top = findings.find((f) => !f.schoolEmail) ?? findings[0];
    if (top) draftBox.value = draftFollowUp(top, DEFAULT_RULES.voice);
    render(`${findings.length} finding(s) across ${CONNECTOR_REGISTRY.length} registered connectors. `
      + 'Draft for the top item is below — edit it, then approve that exact text. Nothing sends without approval.');
  } });
  const approve = h('button', { text: 'Approve exact draft', type: 'button', onclick: () => {
    const top = findings.find((f) => !f.schoolEmail) ?? findings[0];
    if (!top) { render('Run the watchers first.'); return; }
    const action = {
      id: `draft-${top.recordId}`, recordId: top.recordId, connectorId: top.connectorId,
      verb: 'send message', to: top.party, text: draftBox.value, schoolEmail: top.schoolEmail,
    };
    const approved = approveAction(action, approvalBox.value, approvalBox.value.trim() === '👍' ? 'thumbs-up' : 'text');
    if (!approved.ok || !approved.action) { render(approved.reason); return; }
    void executeApproved(syntheticAdapter(top.connectorId, records), approved.action)
      .then((r) => render(`${r.reason}${r.receipt ? ` Receipt: ${r.receipt} (synthetic adapter).` : ''}`))
      .catch((e) => { status.textContent = String(e); });
  } });
  const addJob = h('button', { text: 'Add watcher job', type: 'button', onclick: () => {
    const job = parseJobSpec(jobBox.value);
    if (!job) { render('Could not read that job. Try "Monday 08:00 unanswered list" or "tell me when a deposit is late".'); return; }
    jobs.push(job);
    render(`Job added: ${job.name} (autonomy: ${job.autonomy}). It reports here; sends still need your approval.`);
  } });
  const saveBtn = h('button', { text: 'Save watch-desk receipt to today’s log', type: 'button', onclick: () => {
    if (out.hidden || !out.textContent) { render('Run the watchers first — receipt shown above.'); return; }
    void save('\n\n' + out.textContent).then(() => notify('Watch-desk receipt saved to today’s log.'))
      .catch((e) => { status.textContent = String(e); });
  } });

  return h('details', { class: 'dashboard-task-drawer review-panel watch-desk-panel' },
    h('summary', { text: 'Watch desk — connect everything, watchers, digest, approve drafts' }),
    h('p', { class: 'hint watch-desk-limits', text: WATCH_DESK_LIMITS }),
    h('div', { class: 'row' }, run, addJob, saveBtn),
    jobBox, draftBox, approvalBox,
    h('div', { class: 'row' }, approve),
    status, out);
}
