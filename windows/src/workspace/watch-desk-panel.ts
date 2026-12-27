/**
 * Watch desk panel (dashboard). By default the digest is computed from
 * the user's real local notes, sources and daily-log history passed in
 * by the dashboard — no synthetic records are shown as real. Example
 * records exist only behind an explicit toggle, under an example-data
 * banner. The connector registry is a not-connected catalogue with its
 * walls named; this panel claims nothing live and sends nothing, so an
 * approved draft is copy-paste until a real connection exists.
 */
import { h } from '../views/dom';
import {
  EXAMPLE_BANNER, localNotesSummary, scanLocalNotes, type LocalNotesLoad,
} from './local-notes';
import {
  DEFAULT_RULES, WATCH_DESK_LIMITS, approveAction, connectorRegistryLines,
  detectForgotten, draftFollowUp, evaluateJobs, exampleAdapter, exampleRecords,
  morningDigest, parseJobSpec, standingRulesLines, watchDeskReceipt,
  type Finding, type StandingRules, type WatchJob, type WatchRecord,
} from './watch-desk';

export function createWatchDeskPanel(
  save: (md: string) => Promise<void>,
  notify: (t: string) => void,
  loadLocalNotes: () => Promise<LocalNotesLoad> = async () => [],
) {
  let now = new Date().toISOString();
  let records: WatchRecord[] = [];
  let findings: Finding[] = [];
  let example = false;
  let runGeneration = 0;
  let savingReceipt = false;
  let activeRun = 0;
  let summary: string[] = [
    'No records scanned yet. Run the watchers to compute a digest from your local notes.',
  ];
  const jobs: WatchJob[] = [];
  const lastRuns: Record<string, string> = {};
  const rules: StandingRules = { voice: { ...DEFAULT_RULES.voice }, suppressions: [], sourcePrecedence: [] };
  const status = h('p', { role: 'status', class: 'hint' });
  const banner = h('p', { role: 'status', class: 'hint watch-desk-example-banner', hidden: true, text: EXAMPLE_BANNER });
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
  const exampleToggle = h('input', {
    type: 'checkbox', class: 'watch-desk-example-toggle',
    'aria-label': 'Show example data (not connected)',
  });

  const render = (note: string) => {
    // Zero connectors are connected in this panel; say so in the maths.
    const digest = morningDigest(findings, 7, 0);
    out.textContent = watchDeskReceipt(findings, digest, jobs, now.slice(0, 10), {
      example,
      sourceLabel: example
        ? 'example records (made up, behind the example toggle)'
        : 'your local notes and daily-log history in this install (source names counted, source text not scanned)',
    })
      + '\n\nWhat was scanned:\n' + summary.map((l) => `- ${l}`).join('\n')
      + '\n\nStanding rules (editable memory):\n'
      + standingRulesLines(rules).map((l) => `- ${l}`).join('\n')
      + '\n\nConnector registry (catalogue only — none connected, no live claim):\n'
      + connectorRegistryLines().join('\n');
    out.hidden = false;
    banner.hidden = !example;
    status.textContent = note;
  };

  // Local-note findings are partied to their note, not a person, so the
  // draft must not greet the note by name.
  const draftFor = (f: Finding) => f.connectorId === 'local-notes'
    ? `Following up on “${f.title}” (from your note “${f.party}”). ${f.why} Next step: [what you will do], by [when].${rules.voice.signOff ? ` ${rules.voice.signOff}` : ''}`
    : draftFollowUp(f, rules.voice);

  const showFindings = () => {
    pick.replaceChildren(...findings.map((f) => h('option', {
      value: f.recordId, text: `${f.kind}: ${f.title} (${f.party})${f.schoolEmail ? ' [copy-paste only]' : ''}`,
    })));
    const top = findings[0];
    pick.value = top?.recordId ?? '';
    draftBox.value = top ? draftFor(top) : '';
  };

  const runWatchers = async () => {
    now = new Date().toISOString();
    const generation = ++runGeneration;
    activeRun = generation;
    const mode = example;
    let coverageNote = '';
    if (mode) {
      records = exampleRecords(now);
      summary = ['Example records only — your notes were not scanned in example mode.'];
    } else {
      const loaded = await loadLocalNotes();
      // Mode toggled (or a newer run started) while loading: discard,
      // so real findings are never labelled example or vice versa.
      if (generation !== runGeneration || mode !== example) return;
      const notes = Array.isArray(loaded) ? loaded : loaded.notes;
      const totalNotes = Array.isArray(loaded) ? notes.length : loaded.totalNotes;
      const scan = scanLocalNotes(notes, now);
      records = scan.items;
      summary = localNotesSummary(notes, records);
      if (totalNotes > notes.length) {
        summary.push(`Coverage incomplete: only the first ${notes.length} of ${totalNotes} notes were passed in; the rest were not scanned.`);
        coverageNote = ` Coverage incomplete: ${notes.length} of ${totalNotes} notes scanned.`;
      }
      if (scan.truncated) {
        summary.push(`Coverage incomplete: ${scan.totalFound} records found, showing the ${records.length} most urgent; the rest are not in this digest.`);
        coverageNote += ` ${scan.totalFound} records found, ${records.length} shown.`;
      }
    }
    findings = detectForgotten(records, now, undefined, rules.suppressions);
    showFindings();
    const fired = evaluateJobs(jobs, findings, records, now, lastRuns);
    for (const x of fired) lastRuns[x.job.id] = x.handledIds ? JSON.stringify(x.handledIds) : now;
    if (fired.length) notify(fired.map((x) => x.report).join(' '));
    render(example
      ? `${findings.length} example finding(s). Example data — not connected, not yours. Turn the toggle off for your local notes.`
      : findings.length
        ? `${findings.length} finding(s) from your local notes.${coverageNote} Draft for the top item is below — edit it, then approve that exact text. Nothing sends from this panel.`
        : records.some((r) => r.ageKnown === false)
          ? `Nothing dated needs you in the local notes scanned, but ${records.filter((r) => r.ageKnown === false).length} record(s) from undated notes cannot be aged and are not cleared.${coverageNote} No example records are shown in their place.`
          : `Nothing needs you in the local notes scanned.${coverageNote} No example records are shown in their place.`);
  };

  const run = h('button', { text: 'Run watchers on my local notes', type: 'button', onclick: () => {
    const before = runGeneration;
    void runWatchers().catch((e) => {
      // A superseded/mode-changed run must not overwrite current state
      // with its error; stale findings are cleared on toggle already.
      if (activeRun > before && activeRun === runGeneration) {
        findings = []; records = []; showFindings();
        status.textContent = `Could not scan your local notes: ${String(e)} Nothing is shown in their place.`;
      }
    });
  } });
  exampleToggle.addEventListener('change', () => {
    runGeneration++; // invalidate any in-flight scan from the other mode
    example = exampleToggle.checked;
    records = [];
    findings = [];
    approvalBox.value = '';
    showFindings();
    summary = example
      ? ['Example mode on. Run the watchers to see labelled example records; your notes are not scanned.']
      : ['Example mode off. Run the watchers to compute a digest from your local notes.'];
    render(example
      ? 'Example data — not connected. Run the watchers to see the labelled example.'
      : 'Example data off. Nothing example remains on screen; run the watchers for your local notes.');
  });
  pick.addEventListener('change', () => {
    const f = findings.find((x) => x.recordId === pick.value);
    if (f) draftBox.value = draftFor(f);
  });
  const approve = h('button', { text: 'Approve exact draft', type: 'button', onclick: () => {
    const top = findings.find((f) => f.recordId === pick.value);
    if (!top) { render('Selected finding no longer exists (suppressed or stale) — run watchers and pick again. Nothing sent.'); return; }
    if (!draftBox.value.trim()) { render('Draft is empty — type the exact draft first. Nothing sent.'); return; }
    const action = {
      id: `draft-${top.recordId}`, recordId: top.recordId, connectorId: top.connectorId,
      verb: 'send message', to: top.party, text: draftBox.value, schoolEmail: top.schoolEmail,
    };
    const approved = approveAction(action, approvalBox.value, approvalBox.value.trim() === '👍' ? 'thumbs-up' : 'text');
    approvalBox.value = ''; // one approval, one exact draft; never reusable
    if (!approved.ok || !approved.action) { render(approved.reason); return; }
    if (example) {
      // Example mode proves the shape only; the adapter sends nothing.
      void exampleAdapter(top.connectorId, records).perform?.(approved.action)
        .then((r) => render(`Approved example draft. Receipt: ${r.receipt} (example adapter — nothing was sent, no account is connected).`))
        .catch((e) => { status.textContent = String(e); });
      return;
    }
    render('Approved. Not connected — nothing was sent. The draft stays in the box above; copy and paste it yourself where it belongs.');
  } });
  const addJob = h('button', { text: 'Add watcher job', type: 'button', onclick: () => {
    const job = parseJobSpec(jobBox.value);
    if (!job) { render('Could not read that job. Try "Monday 08:00 unanswered list" or "tell me when a deposit is late".'); return; }
    if (jobs.some((j) => j.id === job.id)) { render(`That job is already added for this session: ${job.name}. It was not added twice.`); return; }
    jobs.push(job);
    const firedAt = new Date().toISOString();
    const firedNow = evaluateJobs([job], findings, records, firedAt, lastRuns);
    if (firedNow.length) lastRuns[job.id] = firedNow[0].handledIds ? JSON.stringify(firedNow[0].handledIds) : firedAt;
    render(`Job added for this session only: ${job.name} (autonomy: ${job.autonomy}). It is checked only when you run the watchers in this panel — nothing runs on a schedule, it is not saved, and nothing is sent${firedNow.length ? ` — firing now: ${firedNow[0].report}` : ''}.`);
  } });
  const rulesBtn = h('button', { text: 'Use voice rules this session', type: 'button', onclick: () => {
    rules.voice.signOff = signOffBox.value.trim();
    rules.voice.avoidWords = avoidBox.value.split(',').map((w: string) => w.trim()).filter(Boolean);
    render(`Voice rules for this session only (not saved): sign-off ${rules.voice.signOff ? `"${rules.voice.signOff}"` : 'none — drafts add none'}${rules.voice.avoidWords.length ? `, avoid ${rules.voice.avoidWords.join(', ')}` : ''}. Next drafts here use them.`);
  } });
  const suppressBtn = h('button', { text: 'Stop bringing selected up', type: 'button', onclick: () => {
    if (!pick.value) { render('Run the watchers and select a finding first.'); return; }
    if (!rules.suppressions.includes(pick.value)) rules.suppressions.push(pick.value);
    const suppressedId = pick.value;
    findings = findings.filter((f) => f.recordId !== suppressedId);
    showFindings();
    render('Suppressed for this panel session only (not saved); watchers here skip it until you reload.');
  } });
  const saveBtn = h('button', { text: 'Save watch-desk receipt to today’s log', type: 'button', onclick: () => {
    if (example) { render('Example data — not connected. Example receipts are not saved to your log, so made-up records never become real notes.'); return; }
    if (savingReceipt) { status.textContent = 'Receipt is already saving — wait for it to settle.'; return; }
    if (out.hidden || !out.textContent) { render('Run the watchers first — receipt shown above.'); return; }
    savingReceipt = true;
    const receipt = out.textContent;
    void save('\n\n' + receipt).then(() => notify('Watch-desk receipt saved to today’s log.'))
      .catch((e) => { status.textContent = String(e); })
      .finally(() => { savingReceipt = false; });
  } });

  status.textContent = 'Empty until you run it: the digest comes from your local notes. Connectors: none connected.';
  return h('details', { class: 'dashboard-task-drawer review-panel watch-desk-panel' },
    h('summary', { text: 'Watch desk — digest from your local notes, approve drafts' }),
    h('p', { class: 'hint watch-desk-limits', text: WATCH_DESK_LIMITS }),
    banner,
    h('label', { class: 'hint' }, exampleToggle, ' Show example data — not connected (off by default)'),
    h('div', { class: 'row' }, run, addJob, rulesBtn, suppressBtn, saveBtn),
    jobBox, signOffBox, avoidBox, pick, draftBox, approvalBox,
    h('div', { class: 'row' }, approve),
    status, out);
}
