import {h} from '../views/dom';
import {
  completeStage, createDriftState, decisionList, exportLedger, injectOpinion,
  loadDriftState, requestDisableGates, requestEnableGates, saveDriftState,
  setPreset, startJob, syntheticProof,
  type DriftState, type GatePreset, type OpinionAction,
} from '../../../shared/domain/drift-gates';
import {BG_STORAGE_KEY} from '../../../shared/domain/background-agent';
import {loadRun, templateById} from '../../../shared/domain/workflow-studio';

// Drift gates panel: gate every stage, inject human opinion along the
// process, slow down to go faster. Functioning, on this device:
// - Jobs are created here, or imported from the real background-agent
//   queue / workflow-studio run already on this device (their steps
//   become gated stages; intent = the step's own words).
// - Reporting a stage's actual steps/output runs the drift meter for
//   real; a tripped gate opens an opinion slot and ONLY that job's
//   next stage waits — safe parallel jobs keep moving.
// - All waiting slots batch into ONE numbered decision list. No drip.
// - Accept / redo-stage / update-intent change the job's course and
//   are receipted with early-correction vs restart cost math.
// Honest scope: the meter is lexical (intent words vs actual words), a
// tripwire — your opinion in the slot is the judgement. This panel
// does not itself run agents or send anything; actuals are reported
// here. Gates are ON by default; turning them off or loosening the
// preset is owner-only (two taps to disable, like self-improvement).
const GREEN = '#0d2b1f';
const GOLD = '#c9a227';
const BTN = `min-height:48px;min-width:48px;padding:10px 14px;border-radius:10px;`
  + `border:1px solid ${GOLD};background:${GREEN};color:#f5edd6;cursor:pointer`;
const INPUT = 'width:100%;min-height:48px;padding:10px;border-radius:10px;box-sizing:border-box';

export function createDriftGatesPanel(notify: (msg: string) => void = () => {}) {
  let state: DriftState;
  try { state = loadDriftState(localStorage); }
  catch { state = createDriftState(null); }
  let confirmingOff = false;

  const status = h('p', {class: 'hint', role: 'status'});
  const decisionsBox = h('div', {});
  const jobsBox = h('div', {});
  const ledgerBox = h('div', {});

  const titleIn = h('input', {'aria-label': 'Job title', placeholder: 'Job title — e.g. Parent email', maxlength: 200, style: INPUT});
  const intentIn = h('input', {'aria-label': 'Job intent', placeholder: 'Intent — the outcome in plain words', maxlength: 1000, style: INPUT});
  const stagesIn = h('textarea', {'aria-label': 'Stages, one per line',
    placeholder: 'Stages, one per line: title | intent | cost units | danger (optional)',
    rows: 4, style: INPUT});
  const presetSel = h('select', {'aria-label': 'Gate preset', style: INPUT},
    h('option', {value: 'every-stage', text: 'Gate every stage (slow down to go faster)'}),
    h('option', {value: 'threshold', text: 'Gate when drift passes threshold'}),
    h('option', {value: 'danger-only', text: 'Gate danger stages only'}));

  function persist() {
    try { saveDriftState(localStorage, state); }
    catch { status.textContent = 'Could not save on this device (storage full or blocked) — state is kept here in memory; export the ledger before closing.'; }
  }
  const now = () => new Date().toISOString();

  function render(message?: string) {
    const decisions = decisionList(state);
    status.textContent = message ?? (state.enabled
      ? `Drift gates ON (${state.preset}). ${decisions.length} opinion slot(s) waiting in one list below; `
        + 'safe jobs keep moving, only a drifted job\'s next stage waits. The meter compares intent words '
        + 'to actual words — a tripwire; your opinion is the judgement.'
      : 'Drift gates OFF, by your permission. Stages pass ungated until you turn them back on.');
    presetSel.value = state.preset;
    toggleBtn.textContent = state.enabled
      ? (confirmingOff ? 'Confirm: I give permission to turn gates off' : 'Turn gates off — needs your permission')
      : 'Turn drift gates back on';

    decisionsBox.replaceChildren(
      h('h4', {text: `Decision list — all waiting opinion slots, one batch (${decisions.length})`}),
      ...(decisions.length ? decisions.map((d) => {
        const note = h('input', {'aria-label': `Opinion note for decision ${d.n}`,
          placeholder: 'Your opinion / correction (or new intent for update-intent)', maxlength: 1000, style: INPUT});
        const act = (action: OpinionAction) => () => {
          const r = injectOpinion(state, {
            jobId: d.jobId, action, by: 'owner', at: now(),
            note: note.value, newIntent: note.value,
          });
          persist(); render(r.message); notify(r.message);
        };
        return h('div', {style: `border:1px solid ${GOLD};border-radius:12px;padding:12px;margin:8px 0;background:${GREEN};color:#f5edd6`},
          h('p', {text: `${d.n}. ${d.jobTitle} (${d.kind}) — stage ${d.stageIndex + 1}: ${d.stageTitle}`
            + `${d.danger ? ' [DANGER stage — paused plainly]' : ''}`}),
          h('p', {class: 'hint', text: `Intended: ${d.intent}`}),
          h('p', {class: 'hint', text: `Actual: ${d.actual || '(nothing reported)'}`}),
          h('p', {text: `Drift ${d.drift.score} (${d.drift.band})`
            + (d.drift.missing.length ? ` — missing: ${d.drift.missing.slice(0, 8).join(', ')}` : '')
            + (d.drift.extra.length ? ` — extra: ${d.drift.extra.slice(0, 8).join(', ')}` : '')}),
          h('p', {class: 'hint', text: d.cost.line}),
          note,
          h('div', {class: 'row'},
            h('button', {text: 'Accept actual', style: BTN, onclick: act('accept')}),
            h('button', {text: 'Redo stage with my correction', style: BTN, onclick: act('redo-stage')}),
            h('button', {text: 'Update intent to my words', style: BTN, onclick: act('update-intent')})));
      }) : [h('p', {class: 'hint', text: 'Nothing waiting. Safe work continues; slots appear here together, never as a drip.'})]));

    jobsBox.replaceChildren(
      h('h4', {text: `Gated jobs (${state.jobs.length})`}),
      ...(state.jobs.length ? state.jobs.slice(-10).reverse().map((job) => {
        const stage = job.stages[job.cursor];
        const actualIn = h('input', {'aria-label': `Actual output for ${job.title}`,
          placeholder: stage ? `Actual steps/output for stage ${job.cursor + 1}: ${stage.title}` : 'Done',
          maxlength: 1000, style: INPUT});
        const meter = job.stages.map((s, i) =>
          `${i + 1}. ${s.title} [${s.status}]${s.drift ? ` drift ${s.drift.score} ${s.drift.band}` : ''}`).join(' · ');
        return h('div', {style: 'border:1px solid #2c5f47;border-radius:12px;padding:12px;margin:8px 0'},
          h('p', {text: `${job.title} (${job.kind}) — ${job.status}`}),
          h('p', {class: 'hint', text: `Intent: ${job.intent}`}),
          h('p', {class: 'hint', text: meter}),
          ...(job.status === 'running' ? [actualIn,
            h('button', {text: 'Report stage actual — run drift meter', style: BTN, onclick: () => {
              const r = completeStage(state, job.id, actualIn.value, now());
              persist(); render(r.message); notify(r.message);
            }})] : []));
      }) : [h('p', {class: 'hint', text: 'No gated jobs yet. Create one below, or import the background-agent queue / workflow run on this device.'})]));

    ledgerBox.replaceChildren(
      h('h4', {text: `Opinion + gate ledger (${state.ledger.length} receipts, append-only)`}),
      ...state.ledger.slice(-8).reverse().map((r) => h('div', {class: 'row'},
        h('span', {text: `#${r.seq} ${r.event}`}),
        h('span', {class: 'hint', text: r.detail.slice(0, 180)}))));
  }

  const startBtn = h('button', {text: 'Start gated job', style: BTN, onclick: () => {
    const stages = stagesIn.value.split('\n').map((l) => l.trim()).filter(Boolean).map((line) => {
      const [t, i, c, d] = line.split('|').map((x) => x.trim());
      return {title: t ?? '', intent: i ?? t ?? '', costUnits: Number(c) || 1,
        danger: (d ?? '').toLowerCase() === 'danger'};
    });
    const r = startJob(state, {kind: 'manual', title: titleIn.value,
      intent: intentIn.value, stages, at: now()});
    persist(); render(r.error ?? `Gated job started: ${r.job!.title} (${r.job!.stages.length} stages).`);
  }});

  const importBtn = h('button', {text: 'Import background-agent + workflow jobs on this device', style: BTN, onclick: () => {
    let imported = 0;
    const notes: string[] = [];
    try {
      const raw = localStorage.getItem(BG_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      for (const task of (parsed?.tasks ?? []).filter((t: any) => t && t.status !== 'done').slice(0, 10)) {
        const r = startJob(state, {kind: 'background-agent', title: String(task.title ?? 'Background task'),
          intent: String(task.title ?? 'background task'),
          stages: (task.steps ?? []).map((s: any) => ({
            title: String(s.label ?? 'step'), intent: String(s.label ?? 'step'),
            costUnits: Math.max(1, Math.round((Number(s.tokensEst) || 100) / 100)),
            danger: ['send', 'delete', 'purchase'].includes(s.kind),
          })), at: now()});
        if (r.job) imported++; else notes.push(r.error ?? 'import refused');
      }
    } catch { notes.push('background-agent queue unreadable'); }
    try {
      const run = loadRun(localStorage);
      if (run) {
        const t = templateById(run.templateId);
        const r = startJob(state, {kind: 'workflow', title: `${t.label}: ${run.goal}`,
          intent: run.goal,
          stages: t.steps.map((s) => ({title: s.title, intent: `${s.title} ${s.detail}`,
            costUnits: 10, danger: s.gate.includes('approval')})),
          at: now()});
        if (r.job) imported++; else notes.push(r.error ?? 'import refused');
      }
    } catch { notes.push('workflow run unreadable'); }
    persist();
    render(imported
      ? `Imported ${imported} job(s) as gated stages.${notes.length ? ' Notes: ' + notes.join('; ') : ''}`
      : `Nothing imported — no open background tasks or workflow run found on this device.${notes.length ? ' ' + notes.join('; ') : ''}`);
  }});

  const proofBtn = h('button', {text: 'Run synthetic proof (drift caught at stage 2)', style: BTN, onclick: () => {
    const p = syntheticProof(now());
    render(`Synthetic proof: ${p.line} Fix now ${p.fixNowCost} units vs restart ${p.restartCost} — saved ${p.saved}. `
      + 'Throwaway state; nothing real was touched.');
    notify('Synthetic drift proof ran.');
  }});

  const presetBtn = h('button', {text: 'Apply preset (owner)', style: BTN, onclick: () => {
    const r = setPreset(state, presetSel.value as GatePreset, {by: 'owner', at: now()});
    persist(); render(r.message);
  }});

  const toggleBtn = h('button', {text: 'Turn gates off — needs your permission', style: BTN, onclick: () => {
    if (!state.enabled) {
      const r = requestEnableGates(state, {by: 'owner', at: now()});
      persist(); render(r.message); notify(r.message); return;
    }
    if (!confirmingOff) {
      confirmingOff = true;
      render('Only you can turn gates off — the agent cannot disable its own gates. Tap confirm to give permission, or tap elsewhere to keep them on.');
      return;
    }
    confirmingOff = false;
    const r = requestDisableGates(state, {by: 'owner', ownerPermission: true, at: now()});
    persist(); render(r.message); notify(r.message);
  }});

  const exportBtn = h('button', {text: 'Export ledger (JSON)', style: BTN, onclick: () => {
    const blob = new Blob([exportLedger(state)], {type: 'application/json'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'drift-gates-ledger.json';
    a.click();
    URL.revokeObjectURL(a.href);
    notify('Drift ledger exported.');
  }});

  const panel = h('article', {class: 'workspace-panel drift-gates-panel', 'aria-label': 'Drift gates'},
    h('h3', {text: 'Drift gates — your opinion along the process'}),
    status,
    decisionsBox,
    jobsBox,
    h('h4', {text: 'New gated job'}),
    titleIn, intentIn, stagesIn,
    h('div', {class: 'row'}, startBtn, importBtn),
    h('h4', {text: 'Gate preset (owner-only; agent cannot loosen)'}),
    presetSel,
    h('div', {class: 'row'}, presetBtn, toggleBtn),
    h('div', {class: 'row'}, proofBtn, exportBtn),
    ledgerBox);
  render();
  return panel;
}
