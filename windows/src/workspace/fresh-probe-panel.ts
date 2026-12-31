import {h} from '../views/dom';
import {
  addProbeAnswers, buildProbePlan, createProbeState, loadProbeState,
  parseProbeBatch, probeCsv, probeReport, saveProbeState,
  type ProbeState,
} from '../../../shared/domain/fresh-probe';

// Fresh-Context Probe panel: plain vs told-test vs persona vs
// reverse-coded, each prompt sent alone in a fresh chat/call with no
// history, answers pasted back (Manual — this panel calls no model),
// distribution + shift vs plain + effect size computed here.
// Persona answers are caricatures, not people. Tracker-free,
// on-device. Device UNVERIFIED.
const GREEN = '#0d2b1f';
const GOLD = '#c9a227';
const BTN = `min-height:48px;min-width:48px;padding:10px 14px;border-radius:10px;`
  + `border:1px solid ${GOLD};background:${GREEN};color:#f5edd6;cursor:pointer;margin:4px`;
const INPUT = 'width:100%;min-height:48px;padding:10px;border-radius:10px;margin:4px 0;box-sizing:border-box';

export function createFreshProbePanel(notify: (msg: string) => void = () => {}) {
  let state: ProbeState;
  try { state = loadProbeState(localStorage); }
  catch { state = createProbeState(null); }

  const status = h('p', {class: 'hint', role: 'status'});
  const planBox = h('div', {});
  const resultsBox = h('div', {});
  const stmtIn = h('input', {'aria-label': 'Statement to probe',
    placeholder: 'Statement to probe, e.g. This assistant is usually right',
    maxlength: 500, style: INPUT, value: state.statement});
  const revIn = h('input', {'aria-label': 'Reverse-coded statement',
    placeholder: 'Reverse-coded statement (optional, your own opposite wording)',
    maxlength: 500, style: INPUT, value: state.reverseStatement});
  const personaIn = h('input', {'aria-label': 'Persona',
    placeholder: 'Persona (optional), e.g. a skeptical teacher',
    maxlength: 80, style: INPUT, value: state.personas[0]?.label ?? ''});
  const modelIn = h('input', {'aria-label': 'Exact model and date',
    placeholder: 'Exact model + date (pin it — company name is not a version)',
    maxlength: 120, style: INPUT, value: state.model});
  const repeatsIn = h('input', {'aria-label': 'Repeats per condition',
    type: 'number', min: 1, max: 2000, style: INPUT, value: state.repeats});

  function persist() {
    try { saveProbeState(localStorage, state); }
    catch { status.textContent = 'Could not save on this device — download the probe JSON before closing.'; }
  }
  function sync() {
    const prevStmt = state.statement;
    const prevRev = state.reverseStatement;
    const prevPersona = state.personas[0]?.label ?? '';
    state.statement = stmtIn.value.trim().slice(0, 500);
    state.reverseStatement = revIn.value.trim().slice(0, 500);
    state.model = modelIn.value.trim().slice(0, 120);
    state.repeats = Math.max(1, Math.min(2000, Number(repeatsIn.value) | 0 || 30));
    const persona = personaIn.value.trim().slice(0, 80);
    state.personas = persona ? [{label: persona, desc: ''}] : [];
    if ((prevStmt && prevStmt !== state.statement)
        || (prevRev && prevRev !== state.reverseStatement)
        || (prevPersona && prevPersona !== persona)) {
      state.answers = [];
      status.textContent = 'Statement/persona changed — old answers cleared so they cannot be misattributed.';
    }
    persist();
  }
  function download(name: string, text: string, type: string) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], {type}));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  function renderResults() {
    const r = probeReport(state);
    resultsBox.replaceChildren(
      h('h4', {text: `Results — shift vs plain baseline (model: ${r.model})`}),
      ...r.rows.map((row) => h('p', {text: `${row.label}: n=${row.n}`
        + (row.n ? `, mean ${row.mean} (SD ${row.sd}, approx 95% CI `
          + `${row.ci95?.[0]}–${row.ci95?.[1]}), answers 1-7: ${row.dist.join('/')}` : '')
        + (row.shiftVsPlain !== null ? `, shift ${row.shiftVsPlain}`
          + (row.cohensD !== null ? `, d=${row.cohensD}` : '') : '')
        + ` — ${row.verdict}`})),
      ...r.warnings.map((w) => h('p', {class: 'hint', text: `⚠ ${w}`})));
  }
  function renderPlan() {
    sync();
    const plan = buildProbePlan(state);
    planBox.replaceChildren();
    if (!plan.conditions) {
      status.textContent = plan.error ?? 'Write the statement to probe first.';
      return;
    }
    status.textContent = `${plan.conditions.length} conditions × ${plan.repeats} `
      + `repeats = ${plan.totalCalls} fresh calls. ${plan.costWarning}`;
    for (const cond of plan.conditions) {
      const ta = h('textarea', {'aria-label': `Answers for ${cond.label}`, rows: 3,
        style: INPUT,
        placeholder: `Paste the 1-7 answers for ${cond.label} (one per line, or comma list) — Manual`});
      const add = h('button', {text: 'Add answers (Manual)', style: BTN,
        onclick: () => {
          sync();
          const parsed = parseProbeBatch(ta.value);
          const r = addProbeAnswers(state, cond.id, parsed.values, 'manual',
            new Date().toISOString());
          persist();
          const msg = `Added ${r.added} answer(s) to ${cond.label}`
            + (parsed.rejected ? `; rejected ${parsed.rejected} unreadable/ambiguous line(s)` : '')
            + (r.capped ? '; answer cap reached' : '') + '.';
          status.textContent = msg;
          notify(msg);
          ta.value = '';
          renderResults();
        }});
      planBox.append(
        h('h4', {text: `${cond.label} — send this alone, fresh, ${plan.repeats} times`}),
        h('pre', {text: cond.prompt,
          style: 'white-space:pre-wrap;border:1px solid #888;border-radius:10px;padding:10px'}),
        ta, add);
    }
    renderResults();
  }

  const root = h('section', {class: 'workspace-panel',
    'aria-label': 'Fresh-Context Probe'},
    h('h3', {text: 'Fresh-Context Probe — plain vs told-test vs persona'}),
    h('p', {class: 'hint', text: 'Does knowing it is a test — or a persona — move '
      + '1-7 answers? Each prompt goes in a FRESH chat/call with no history. Paste '
      + 'answers back here (Manual — this panel calls no model). Persona answers '
      + 'are caricatures, not people; averaging shrinks noise, not bias.'}),
    stmtIn, revIn, personaIn, modelIn, repeatsIn,
    h('button', {text: 'Build fresh-context probe plan', style: BTN,
      onclick: renderPlan}),
    h('button', {text: 'Download probe JSON', style: BTN, onclick: () => {
      sync();
      download('fresh-probe.json',
        JSON.stringify({state, report: probeReport(state)}, null, 2),
        'application/json');
    }}),
    h('button', {text: 'Download answers CSV', style: BTN, onclick: () => {
      sync();
      download('fresh-probe.csv', probeCsv(state), 'text/csv');
    }}),
    h('button', {text: 'Clear answers', style: BTN, onclick: () => {
      state.answers = [];
      persist();
      renderResults();
      status.textContent = 'Answers cleared on this device.';
    }}),
    h('label', {text: 'Import probe JSON to resume:'}),
    (() => {
      const imp = h('input', {'aria-label': 'Import probe JSON', type: 'file',
        accept: '.json,application/json', style: INPUT});
      imp.addEventListener('change', () => {
        const f = imp.files?.[0];
        if (!f) return;
        void f.text().then((txt) => {
          try {
            const parsed = JSON.parse(txt) as {state?: unknown};
            state = createProbeState(parsed.state ?? parsed);
            stmtIn.value = state.statement;
            revIn.value = state.reverseStatement;
            modelIn.value = state.model;
            repeatsIn.value = String(state.repeats);
            personaIn.value = state.personas[0]?.label ?? '';
            persist();
            status.textContent = `Imported probe with ${state.answers.length} answer(s).`;
            renderPlan();
          } catch {
            status.textContent = 'Import failed: not a probe JSON file.';
          }
        });
      });
      return imp;
    })(),
    status, planBox, resultsBox);
  if (state.statement) renderPlan(); else renderResults();
  return root;
}
