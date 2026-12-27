/**
 * Tracker-hardening panel (dashboard). Five manual steps, ticked by
 * the user after doing each one in the named app themselves. Ticks
 * persist in this install's local storage only; nothing is sent and
 * no account or phone setting is touched.
 */
import { h } from '../views/dom';
import {
  TRACKER_LIMITS, TRACKER_STEPS, sanitizeTrackerState, setStepStatus,
  trackerProgress, trackerReceipt, type StepStatus, type TrackerState,
} from './tracker-hardening';

const STORAGE_KEY = 'anf-tracker-hardening-v1';

/** Local calendar date, same convention as the daily log destination. */
function localDate(): string {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0')].join('-');
}

function loadState(): TrackerState {
  try {
    return sanitizeTrackerState(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'));
  } catch {
    return sanitizeTrackerState(null);
  }
}

export function createTrackerHardeningPanel(
  save: (md: string) => Promise<void>,
  notify: (t: string) => void,
) {
  let state = loadState();
  const status = h('p', { role: 'status', class: 'hint' });
  const progress = h('p', { class: 'hint tracker-hardening-progress' });
  const out = h('pre', { class: 'review-output tracker-hardening-output', hidden: true });
  const boxes = new Map<string, HTMLInputElement>();
  const skipButtons = new Map<string, HTMLButtonElement>();

  const persist = () => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { status.textContent = 'Warning: ticks could not be saved on this device — they will be lost when AnF closes.'; }
  };

  const render = (note: string) => {
    const p = trackerProgress(state);
    progress.textContent = `Done ${p.done}/${p.total} · skipped ${p.skipped} · pending ${p.pending}` +
      (p.next ? ` · next: ${p.next.title}` : ' · all five done — re-check after app updates');
    out.textContent = trackerReceipt(state, localDate());
    out.hidden = false;
    status.textContent = note;
    for (const step of TRACKER_STEPS) {
      const box = boxes.get(step.id);
      if (box) box.checked = state[step.id] === 'done';
      const skip = skipButtons.get(step.id);
      if (skip) { skip.textContent = state[step.id] === 'skipped' ? 'Un-skip' : 'Skip for now'; skip.setAttribute('aria-label', `${skip.textContent}: ${step.title}`); }
    }
  };

  const apply = (id: string, next: StepStatus) => {
    const r = setStepStatus(state, id, next);
    state = r.state;
    persist();
    render(r.reason);
  };

  const stepNodes = TRACKER_STEPS.map((step, i) => {
    const box = h('input', {
      type: 'checkbox',
      'aria-label': `Done: ${step.title}`,
      onchange: () => apply(step.id, box.checked ? 'done' : 'pending'),
    }) as HTMLInputElement;
    boxes.set(step.id, box);
    const skip = h('button', {
      'aria-label': `Skip for now: ${step.title}`,
      text: state[step.id] === 'skipped' ? 'Un-skip' : 'Skip for now',
      type: 'button',
      onclick: () => apply(step.id, state[step.id] === 'skipped' ? 'pending' : 'skipped'),
    }) as HTMLButtonElement;
    skipButtons.set(step.id, skip);
    return h('div', { class: 'tracker-hardening-step' },
      h('h3', {}, box, ` ${i + 1}. ${step.title}`),
      h('p', { class: 'hint', text: step.doIt }),
      h('p', { class: 'hint', text: `Limit: ${step.limit}` }),
      skip);
  });

  const reset = h('button', { text: 'Reset all ticks', type: 'button', onclick: () => {
    state = sanitizeTrackerState(null);
    persist();
    render('Ticks reset. No setting was changed — only this checklist.');
  } });
  const saveBtn = h('button', { text: 'Save receipt to today’s log', type: 'button', onclick: () => {
    render('Receipt shown below.');
    void save('\n\n' + out.textContent).then(() => notify('Tracker-hardening receipt saved to today’s log.'))
      .catch((e) => { status.textContent = String(e); });
  } });

  const panel = h('details', { class: 'dashboard-task-drawer review-panel tracker-hardening-panel' },
    h('summary', { text: 'Tracker hardening — five manual steps, harder to track (not stopped)' }),
    h('p', { class: 'hint tracker-hardening-limits', text: TRACKER_LIMITS }),
    progress,
    ...stepNodes,
    h('div', { class: 'row' }, saveBtn, reset),
    status, out);
  render('Tick each step only after doing it yourself in the named app.');
  return panel;
}
