import {h} from '../views/dom';
import {
  addWorker, awaitingReport, buildHandoffNote, chainSummary, clearReported,
  emptyChain, emptyHandoff, emptyQuota, issueDueClockBrief, issueNextBrief, queueBrief,
  parseHandoffNote, reportBack, reportUsage, resumeFromQuota, resumePlan,
  sanitizeChain, sanitizeHandoff, sanitizeQuota, validateHandoff,
  type ChainState, type HandoffFields, type QuotaState,
} from '../../../shared/domain/continuity';

// Continuity desk: session handoff note auto-written at close, quota-
// aware one-click resume, and a local manager/worker brief chain.
// Honest limits, stated in the panel: usage is reported by the user,
// not measured from a provider; briefs are dispatched and tracked
// locally only — sending them to outside agents is not wired here.
// Everything persists on this device only; nothing is sent anywhere.
export function createContinuityPanel(notify?: (text: string) => void) {
  const KEY = 'anf_continuity_v1';
  interface Stored {
    fields: HandoffFields; note: string; noteAt: string;
    quota: QuotaState; chain: ChainState;
  }
  let stored: Stored = {
    fields: emptyHandoff(), note: '', noteAt: '',
    quota: emptyQuota(), chain: emptyChain(),
  };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<Stored>;
      stored = {
        fields: sanitizeHandoff(p.fields),
        note: typeof p.note === 'string' ? p.note.slice(0, 20000) : '',
        noteAt: typeof p.noteAt === 'string' ? p.noteAt : '',
        quota: sanitizeQuota(p.quota),
        chain: sanitizeChain(p.chain),
      };
    }
  } catch { /* start empty; persist() will name storage failures */ }

  const status = h('p', {class: 'hint', role: 'status'});
  const persist = (): boolean => {
    try {
      // Bound the chain log to its most recent events, explicitly.
      if (stored.chain.log.length > 200)
        stored.chain = {...stored.chain, log: stored.chain.log.slice(-200)};
      const raw = JSON.stringify(stored);
      localStorage.setItem(KEY, raw);
      if (localStorage.getItem(KEY) !== raw) throw new Error('readback');
      return true;
    } catch {
      status.textContent = 'Save NOT confirmed on this device (storage full or blocked). ' +
        'What you see is still here; copy the note to keep it.';
      return false;
    }
  };
  const now = () => new Date().toISOString();
  // A failed save is never overwritten by a success message.
  const say = (message: string, saved: boolean) => {
    status.textContent = saved ? message
      : `${message} BUT save NOT confirmed on this device (storage full or blocked) — ` +
        'this exists only in memory; copy the note before closing.';
  };
  const lines = (v: string) => v.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);

  // --- Handoff fields ---------------------------------------------------
  const area = (label: string, value: string, placeholder: string) => {
    const input = h('textarea', {'aria-label': label, placeholder, rows: 3,
      style: 'width:100%;min-height:48px'});
    input.value = value;
    return {input, el: h('label', {}, `${label} (one per line) `, input)};
  };
  const f = stored.fields;
  const doneA = area('Done', f.done.join('\n'), 'Finished items');
  const halfA = area('Half done', f.halfDone.join('\n'), 'Started, not finished — the next session picks these up');
  const failedA = area('Failed and why', f.failed.map((x) => `${x.what} — ${x.why}`).join('\n'),
    'What failed — why it failed');
  const nextA = area('Next 3 steps', f.nextSteps.join('\n'), 'At most 3');
  const filesA = area('Files to read first', f.filesFirst.join('\n'), 'Paths the next session reads first');
  const questionsA = area('Open owner questions', f.ownerQuestions.join('\n'),
    'Only the owner answers these — resume asks, never guesses');

  const readFields = (): HandoffFields => sanitizeHandoff({
    done: lines(doneA.input.value),
    halfDone: lines(halfA.input.value),
    failed: lines(failedA.input.value).map((l) => {
      const m = l.split(/\s+—\s+|\s+--\s+/);
      return {what: m[0], why: m.slice(1).join(' — ')};
    }),
    nextSteps: lines(nextA.input.value),
    filesFirst: lines(filesA.input.value),
    ownerQuestions: lines(questionsA.input.value),
  });

  const noteView = h('pre', {'aria-label': 'Handoff note preview',
    style: 'white-space:pre-wrap;overflow-wrap:anywhere'});
  const planView = h('div', {'aria-label': 'Resume plan'});

  const writeNote = (reason: string): boolean => {
    stored.fields = readFields();
    stored.noteAt = now();
    stored.note = buildHandoffNote(stored.fields, stored.noteAt);
    const ok = persist();
    noteView.textContent = stored.note;
    const missing = validateHandoff(stored.fields);
    status.textContent = (ok
      ? `Handoff note written (${reason}) at ${stored.noteAt}. `
      : 'Handoff note built but NOT saved on this device. ') +
      (missing.length ? `Still thin: ${missing.join('; ')}.` : 'Note is complete.');
    return ok;
  };

  // Auto-write at close: leaving/hiding the app writes the note while
  // the failure reasons are still fresh. Only when fields have content,
  // so an untouched panel never overwrites a real note with emptiness.
  const autoWrite = () => {
    const fields = readFields();
    const hasContent = fields.done.length || fields.halfDone.length ||
      fields.failed.length || fields.nextSteps.length;
    if (!hasContent) return;
    stored.fields = fields;
    stored.noteAt = now();
    stored.note = buildHandoffNote(fields, stored.noteAt);
    try { localStorage.setItem(KEY, JSON.stringify(stored)); } catch { /* named on next open */ }
  };
  window.addEventListener('beforeunload', autoWrite);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') autoWrite();
  });
  for (const a of [doneA, halfA, failedA, nextA, filesA, questionsA])
    a.input.addEventListener('input', () => { stored.fields = readFields(); persist(); });

  const showPlan = () => {
    const plan = resumePlan(stored.fields);
    planView.replaceChildren(
      h('p', {class: 'hint', text: plan.summary}),
      ...(plan.readFirst.length
        ? [h('p', {class: 'hint', text: `Read first: ${plan.readFirst.join(' · ')}`})] : []),
      ...(plan.doNow.length
        ? [h('p', {class: 'hint', text: `Pick up: ${plan.doNow.join(' · ')}`})] : []),
      ...(plan.doNotRetry.length
        ? [h('p', {class: 'hint', text: 'Do not retry: ' +
            plan.doNotRetry.map((x) => `${x.what} (${x.why || 'why not recorded'})`).join(' · ')})] : []),
      ...(plan.stopsAtOwnerQuestions
        ? [h('p', {class: 'hint', text: 'Stops here — ask the owner: ' +
            plan.askOwner.join(' · ')})] : []),
    );
  };

  const btn = (label: string, fn: () => void) => {
    const b = h('button', {type: 'button', text: label,
      style: 'min-height:48px;min-width:48px'});
    b.addEventListener('click', fn);
    return b;
  };

  // --- Quota-aware resume ----------------------------------------------
  const usageInput = h('input', {type: 'number', min: 0, max: 100,
    'aria-label': 'Reported usage percent', style: 'min-height:48px;width:6em'});
  usageInput.value = String(stored.quota.usagePct);
  const thresholdInput = h('input', {type: 'number', min: 1, max: 100,
    'aria-label': 'Snapshot threshold percent', style: 'min-height:48px;width:6em'});
  thresholdInput.value = String(stored.quota.thresholdPct);
  const quotaView = h('p', {class: 'hint', 'aria-label': 'Quota state'});
  const refreshQuota = () => {
    const q = stored.quota;
    quotaView.textContent = q.paused && q.snapshot
      ? `Paused at ${q.snapshot.usagePct}% (threshold ${q.thresholdPct}%). ` +
        `Summary+progress snapshot written ${q.snapshot.atIso} before stopping. ` +
        'Resume is one click, same place, no re-explaining.'
      : `Reported usage ${q.usagePct}% · snapshot threshold ${q.thresholdPct}%. ` +
        'Crossing it writes the snapshot first, then pauses.';
  };

  // --- Manager / worker chain -------------------------------------------
  const workerName = h('input', {type: 'text', 'aria-label': 'Worker name',
    placeholder: 'Worker name', style: 'min-height:48px'});
  const workerRole = h('input', {type: 'text', 'aria-label': 'Worker role',
    placeholder: 'Role (clipper, coder, tester…)', style: 'min-height:48px'});
  const briefTitle = h('input', {type: 'text', 'aria-label': 'Brief title',
    placeholder: 'Brief title', style: 'min-height:48px;width:100%'});
  const briefDetail = h('textarea', {'aria-label': 'Brief detail', rows: 2,
    placeholder: 'What the worker must do, and what done looks like',
    style: 'width:100%;min-height:48px'});
  const briefDue = h('input', {type: 'datetime-local', 'aria-label': 'Brief due time',
    style: 'min-height:48px'});
  const workerSelect = h('select', {'aria-label': 'Brief worker', style: 'min-height:48px'});
  const reportInput = h('textarea', {'aria-label': 'Report back', rows: 2,
    placeholder: 'Report back: what was done, proof, what is next',
    style: 'width:100%;min-height:48px'});
  const chainView = h('div', {'aria-label': 'Brief chain'});
  let dueTimer: ReturnType<typeof setTimeout> | undefined;

  const refreshChain = () => {
    const s = stored.chain;
    const selectedWorker = workerSelect.value;
    workerSelect.replaceChildren(...s.workers.map((w) =>
      h('option', {value: w.id, text: w.role ? `${w.name} (${w.role})` : w.name})));
    if (s.workers.some((w) => w.id === selectedWorker))
      workerSelect.value = selectedWorker;
    const waiting = awaitingReport(s);
    chainView.replaceChildren(
      h('p', {class: 'hint', text: chainSummary(s)}),
      ...(waiting ? [h('p', {class: 'hint', text:
        `Awaiting report: "${waiting.title}" — the next brief waits for it.`})] : []),
      ...s.briefs.map((b) => {
        const w = s.workers.find((x) => x.id === b.workerId);
        return h('p', {class: 'hint', text:
          `[${b.status}] ${b.title} → ${w?.name ?? 'worker'}` +
          (b.dueAt ? ` · due ${b.dueAt}` : '') +
          (b.detail ? ` · brief: ${b.detail}` : '') +
          (b.report ? ` · report: ${b.report}` : '')});
      }),
      ...(s.log.length
        ? [h('p', {class: 'hint', text: `Chain log: ${s.log.slice(-8).join(' | ')}`})] : []),
    );
    // Overdue clock briefs dispatch as soon as the chain is unblocked
    // (after a report-back, or on reopen past their due time).
    const dueNow = issueDueClockBrief(stored.chain, now());
    if (dueNow.issued) {
      stored.chain = dueNow.state;
      const saved = persist();
      say(`Clock brief issued: "${dueNow.issued.title}". Report-back required before the next brief.`, saved);
      notify?.(status.textContent);
      refreshChain();
      return;
    }
    // Clock: one timer to the next due brief while the panel lives.
    if (dueTimer) clearTimeout(dueTimer);
    const nextDue = s.briefs
      .filter((b) => b.status === 'queued' && b.dueAt)
      .map((b) => Date.parse(b.dueAt as string))
      .filter((t) => t > Date.now())
      .sort((a, b) => a - b)[0];
    if (nextDue) {
      dueTimer = setTimeout(() => { refreshChain(); }, Math.min(nextDue - Date.now(), 2_147_483_647));
    }
  };

  const panel = h('details', {class: 'continuity-panel'},
    h('summary', {text: 'Continuity desk — handoff note, quota resume, brief chain'}),
    h('p', {class: 'hint', text:
      'Local only, on this device. The handoff note is auto-written when ' +
      'the app closes or hides, and on demand below. Usage is what you ' +
      'report, not a provider meter. Briefs are dispatched and tracked ' +
      'here; sending them to outside agents is not wired in this panel.'}),
    h('h4', {text: 'Session handoff note'}),
    doneA.el, halfA.el, failedA.el, nextA.el, filesA.el, questionsA.el,
    h('div', {class: 'row'},
      btn('Close session: write handoff note', () => { writeNote('close'); }),
      btn('Resume from note (one click)', () => {
        if (!stored.note) writeNote('resume');
        // Plan comes from the saved note itself, not the current draft.
        stored.fields = parseHandoffNote(stored.note);
        const sf = stored.fields;
        doneA.input.value = sf.done.join('\n');
        halfA.input.value = sf.halfDone.join('\n');
        failedA.input.value = sf.failed.map((x) => `${x.what} — ${x.why}`).join('\n');
        nextA.input.value = sf.nextSteps.join('\n');
        filesA.input.value = sf.filesFirst.join('\n');
        questionsA.input.value = sf.ownerQuestions.join('\n');
        const saved = persist();
        showPlan();
        say('Resumed from the handoff note. Owner questions stop the work — ask, do not guess.', saved);
      }),
      btn('Copy note', () => {
        if (!stored.note) writeNote('copy');
        if (!navigator.clipboard?.writeText) {
          status.textContent = 'Copy unavailable here — select the note text below and copy it.';
          return;
        }
        void navigator.clipboard.writeText(stored.note)
          .then(() => { status.textContent = 'Handoff note copied.'; })
          .catch(() => { status.textContent = 'Copy failed — select the note text below and copy it.'; });
      })),
    noteView, planView,
    h('h4', {text: 'Quota-aware resume'}),
    h('label', {}, 'Reported usage % ', usageInput),
    h('label', {}, ' Snapshot at % ', thresholdInput),
    h('div', {class: 'row'},
      btn('Report usage', () => {
        if (!usageInput.value.trim() || Number.isNaN(Number(usageInput.value))) {
          status.textContent = 'Enter the reported usage percent first — empty is not 0%.';
          return;
        }
        stored.fields = readFields();
        stored.quota = {...stored.quota,
          thresholdPct: Math.min(100, Math.max(1, Number(thresholdInput.value) || 90))};
        const r = reportUsage(stored.quota, Number(usageInput.value), stored.fields, now());
        stored.quota = r.state;
        if (r.action === 'snapshot-written' && r.state.snapshot) {
          stored.note = r.state.snapshot.note;
          stored.noteAt = r.state.snapshot.atIso;
          noteView.textContent = stored.note;
        }
        const saved = persist(); refreshQuota();
        say(r.action === 'snapshot-written'
          ? 'Threshold crossed: summary+progress snapshot written before stopping. Paused — resume is one click.'
          : r.action === 'already-paused'
            ? 'Already paused; the first snapshot is kept, not overwritten.'
            : 'Usage recorded, under threshold.', saved);
      }),
      btn('Resume (one click)', () => {
        const r = resumeFromQuota(stored.quota);
        if (r.error || !r.plan) { status.textContent = r.error ?? 'Nothing to resume.'; return; }
        stored.quota = r.state;
        stored.fields = stored.quota.snapshot?.fields ?? stored.fields;
        const sf = stored.fields;
        doneA.input.value = sf.done.join('\n');
        halfA.input.value = sf.halfDone.join('\n');
        failedA.input.value = sf.failed.map((x) => `${x.what} — ${x.why}`).join('\n');
        nextA.input.value = sf.nextSteps.join('\n');
        filesA.input.value = sf.filesFirst.join('\n');
        questionsA.input.value = sf.ownerQuestions.join('\n');
        const saved = persist(); refreshQuota(); showPlan();
        say('Resumed from the quota snapshot — same place, no re-explaining.', saved);
      })),
    quotaView,
    h('h4', {text: 'Manager / worker brief chain (local)'}),
    h('div', {class: 'row'}, workerName, workerRole,
      btn('Add worker', () => {
        const r = addWorker(stored.chain, workerName.value, workerRole.value, now());
        if (r.error) { status.textContent = r.error; return; }
        stored.chain = r.state; workerName.value = ''; workerRole.value = '';
        const saved = persist(); refreshChain();
        say('Worker added to the local roster.', saved);
      })),
    briefTitle, briefDetail,
    h('label', {}, 'Worker ', workerSelect),
    h('label', {}, ' Due (optional clock) ', briefDue),
    h('div', {class: 'row'},
      btn('Queue brief', () => {
        const due = briefDue.value ? new Date(briefDue.value).toISOString() : null;
        const r = queueBrief(stored.chain, workerSelect.value,
          briefTitle.value, briefDetail.value, due, now());
        if (r.error) { status.textContent = r.error; return; }
        stored.chain = r.state; briefTitle.value = ''; briefDetail.value = '';
        const saved = persist(); refreshChain();
        say(due
          ? 'Brief queued for its clock time; it issues here when due.'
          : 'Brief queued.', saved);
      }),
      btn('Issue next brief', () => {
        const r = issueNextBrief(stored.chain, now());
        if (r.error || !r.issued) { status.textContent = r.error ?? 'Nothing issued.'; return; }
        stored.chain = r.state;
        const saved = persist(); refreshChain();
        say(`Brief issued: "${r.issued.title}". The next brief waits for its report-back.`, saved);
      })),
    reportInput,
    btn('Report back (closes issued brief)', () => {
      const waiting = awaitingReport(stored.chain);
      if (!waiting) { status.textContent = 'No brief is awaiting a report.'; return; }
      const r = reportBack(stored.chain, waiting.id, reportInput.value, now());
      if (r.error) { status.textContent = r.error; return; }
      stored.chain = r.state; reportInput.value = '';
      const saved = persist(); refreshChain();
      say('Report recorded. The next brief can now be issued.', saved);
    }),
    btn('Clear reported briefs', () => {
      const before = stored.chain.briefs.length;
      stored.chain = clearReported(stored.chain, now());
      const saved = persist(); refreshChain();
      say(stored.chain.briefs.length < before
        ? 'Reported briefs cleared at your request; queued and issued briefs kept.'
        : 'No reported briefs to clear.', saved);
    }),
    chainView,
    status,
  );

  if (stored.note) noteView.textContent = stored.note;
  refreshQuota();
  refreshChain();
  if (stored.noteAt)
    status.textContent = `Handoff note on this device from ${stored.noteAt}. Resume is one click.`;
  return panel;
}
