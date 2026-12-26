import {h} from '../views/dom';
import {
  applyCorrection, planIntent, planReceipt, runPlan, type LivePlan,
} from './live-loop';

// Live loop panel: say/type one intent, see typed steps before anything
// runs, correct it mid-flight, approve risky steps one by one. Safe
// steps save through the same capture path as quick capture (today's
// log). Nothing here sends mail or deletes anything — those steps park
// as paused and name the approval they still need.
export function createLiveLoopPanel(
  capture: (md: string) => Promise<unknown>,
  notify: (msg: string) => void,
) {
  let plan: LivePlan | null = null;
  let stop = false;
  const status = h('p', {class: 'hint', role: 'status',
    text: 'One intent, planned in the open. Safe steps run on your tap; send/delete always pause for approval.'});
  const context = h('input', {'aria-label': 'Current item this refers to',
    placeholder: 'What "this" means right now (e.g. the open note title)', maxlength: 200,
    style: 'width:100%'});
  const intent = h('textarea', {'aria-label': 'What do you want done?', rows: 2,
    maxlength: 500, style: 'width:100%',
    placeholder: 'e.g. Draft an email to Andrew and make the subject Skydive'});
  const correction = h('input', {'aria-label': 'Correction', maxlength: 200,
    placeholder: 'Correct it: "make the subject …" or "stop"', style: 'width:100%'});
  const stepsBox = h('div', {});

  function render() {
    stepsBox.replaceChildren();
    if (!plan) return;
    for (const s of plan.steps) {
      stepsBox.append(h('div', {class: 'row'},
        h('span', {text: `[${s.status}] ${s.label}`}),
        h('span', {class: 'hint', text: s.detail.split('\n')[0]}),
        s.needsApproval ? h('span', {class: 'hint', text: 'needs approval'}) : null));
    }
  }

  const planBtn = h('button', {text: 'Plan it', onclick: () => {
    stop = false;
    plan = planIntent(intent.value, {currentTitle: context.value || undefined});
    render();
    status.textContent = `${plan.steps.length} step(s) planned. Nothing has run yet.`;
  }});
  const correctBtn = h('button', {text: 'Apply correction', onclick: () => {
    if (!plan) { status.textContent = 'Plan something first.'; return; }
    status.textContent = applyCorrection(plan, correction.value);
    correction.value = '';
    render();
  }});
  const runBtn = h('button', {text: 'Run safe steps', onclick: async () => {
    if (!plan) { status.textContent = 'Plan something first.'; return; }
    stop = false;
    const save = async (detail: string) => { await capture(detail); };
    await runPlan(plan, {
      captureNote: save, draftMessage: save, moveTask: save, extractList: save,
    }, new Set(), () => stop);
    render();
    const paused = plan.steps.filter((s) => s.status === 'paused').length;
    status.textContent = paused
      ? `Safe steps done. ${paused} risky step(s) paused — approval is yours, in the owning app.`
      : 'Done. Receipt below can save to today\'s log.';
  }});
  const stopBtn = h('button', {text: 'Stop', onclick: () => {
    stop = true;
    if (plan) status.textContent = applyCorrection(plan, 'stop');
    render();
  }});
  const receiptBtn = h('button', {text: 'Save receipt to today\'s log', onclick: async () => {
    if (!plan) { status.textContent = 'Plan something first.'; return; }
    try { await capture(planReceipt(plan)); notify('Live loop receipt saved.'); }
    catch (e) { notify(String(e)); }
  }});

  return h('article', {class: 'workspace-panel live-loop-panel', 'aria-label': 'Live loop'},
    h('h3', {text: 'Live loop — say it, see the plan, correct it'}),
    status, context, intent,
    h('div', {class: 'row'}, planBtn, runBtn, stopBtn),
    stepsBox, correction,
    h('div', {class: 'row'}, correctBtn, receiptBtn));
}
