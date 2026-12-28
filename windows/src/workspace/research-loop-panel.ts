/**
 * Research loop panel (dashboard). Off by default; turning it on needs
 * an iteration cap and a budget cap. The user writes a hypothesis and
 * an experiment plan, runs anything themselves outside AnF, then
 * records score and cost by hand. "Evolve next" drafts the next
 * hypothesis from the recorded scores. This panel executes nothing
 * and calls no cloud service.
 */
import { h } from '../views/dom';
import { looksLikeCredential } from './security/secret-scanner';
import {
  RESEARCH_LOOP_LIMITS, enableLoop, evolveNext, initialLoop,
  recordIteration, stopLoop, traceReceipt, type LoopState,
} from './research-loop';

export function createResearchLoopPanel(
  save: (md: string) => Promise<void>,
  notify: (t: string) => void,
) {
  let state: LoopState = initialLoop();
  let savingReceipt = false;
  const status = h('p', { role: 'status', class: 'hint' });
  const out = h('pre', { class: 'review-output research-loop-output', hidden: true });

  const maxIter = h('input', {
    type: 'number', min: 1, max: 20, class: 'review-input', placeholder: 'you set it',
    'aria-label': 'Iteration cap (1 to 20)',
  });
  const budget = h('input', {
    type: 'number', min: 1, max: 100000, class: 'review-input', placeholder: 'you set it',
    'aria-label': 'Budget cap in units',
  });
  const hypothesis = h('input', {
    type: 'text', class: 'review-input', 'aria-label': 'Hypothesis',
    placeholder: 'Hypothesis — what you expect, and why',
  });
  const experiment = h('input', {
    type: 'text', class: 'review-input', 'aria-label': 'Experiment plan (you run it yourself, outside AnF)',
    placeholder: 'Experiment plan — you run it yourself, outside AnF',
  });
  const score = h('input', {
    type: 'number', min: 0, max: 100, step: 'any', class: 'review-input', placeholder: 'measured by you',
    'aria-label': 'Score you measured (0 to 100)',
  });
  const cost = h('input', {
    type: 'number', min: 1, max: 100000, class: 'review-input', placeholder: 'what it cost you',
    'aria-label': 'Reported cost in budget units',
  });

  const render = (note: string) => {
    out.textContent = traceReceipt(state, new Date().toISOString().slice(0, 10));
    out.hidden = false;
    status.textContent = note;
  };

  const turnOn = h('button', { text: 'Turn on with these caps', type: 'button', onclick: () => {
    const r = enableLoop(state, maxIter.valueAsNumber, budget.valueAsNumber);
    state = r.state;
    render(r.reason);
  } });
  const turnOff = h('button', { text: 'Stop loop', type: 'button', onclick: () => {
    state = stopLoop(state);
    render('Stopped by you. Trace kept; nothing was running.');
  } });
  const record = h('button', { text: 'Record iteration (I ran it myself)', type: 'button', onclick: () => {
    if (score.value.trim() === '' || cost.value.trim() === '') {
      render('Type the score you measured and the cost yourself — neither is prefilled, so no invented result is recorded.');
      return;
    }
    const r = recordIteration(state, {
      hypothesis: hypothesis.value, experiment: experiment.value,
      score: score.valueAsNumber, costUnits: cost.valueAsNumber,
    });
    state = r.state;
    if (looksLikeCredential(hypothesis.value)) hypothesis.value = '';
    if (looksLikeCredential(experiment.value)) experiment.value = '';
    if (r.ok) { score.value = ''; cost.value = ''; }
    render(r.reason);
  } });
  const evolve = h('button', { text: 'Evolve next (draft only)', type: 'button', onclick: () => {
    const s = evolveNext(state);
    if (s.draft) hypothesis.value = s.draft;
    render(`Evolve next (${s.kind}): ${s.why}${s.draft ? ' Draft placed in the hypothesis box — edit it before recording.' : ''}`);
  } });
  const saveBtn = h('button', { text: 'Save trace receipt to today’s log', type: 'button', onclick: () => {
    if (savingReceipt) { status.textContent = 'Receipt is already saving — wait for it to settle.'; return; }
    if (out.hidden || !out.textContent) { render('Turn it on or record an iteration first — receipt shown above.'); return; }
    savingReceipt = true;
    const receipt = out.textContent;
    void save('\n\n' + receipt).then(() => notify('Research loop trace saved to today’s log.'))
      .catch((e) => { status.textContent = String(e); })
      .finally(() => { savingReceipt = false; });
  } });

  status.textContent = 'Not connected and empty: no iterations are recorded until you record one you ran yourself. Caps below are limits you set, not counts of anything done.';
  return h('details', { class: 'dashboard-task-drawer review-panel research-loop-panel' },
    h('summary', { text: 'Research loop — hypothesis → experiment → score → evolve, off by default' }),
    h('p', { class: 'hint research-loop-limits', text: RESEARCH_LOOP_LIMITS }),
    h('p', { class: 'hint', text: 'Real local data only: every iteration, score and cost here is one you typed after running it yourself. No example iterations are shown.' }),
    h('h3', { text: 'Caps (required before anything records)' }),
    h('label', { class: 'hint' }, 'Iteration cap', maxIter),
    h('label', { class: 'hint' }, 'Budget cap (units)', budget),
    h('div', { class: 'row' }, turnOn, turnOff),
    h('h3', { text: 'Iteration (run by hand, outside AnF)' }),
    hypothesis, experiment,
    h('label', { class: 'hint' }, 'Score you measured (0–100)', score),
    h('label', { class: 'hint' }, 'Reported cost (budget units)', cost),
    h('div', { class: 'row' }, record, evolve, saveBtn),
    status, out);
}
