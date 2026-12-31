/**
 * Tracker-hardening panel (dashboard). Five manual steps, ticked by
 * the user after doing each one in the named app themselves. Ticks
 * persist in this install's local storage only; nothing is sent and
 * no account or phone setting is touched.
 */
import { h } from '../views/dom';
import {
  TRACKER_LIMITS, TRACKER_STEPS, evaluateLocalSignals, sanitizeTrackerState, setStepStatus,
  trackerProgress, trackerReceipt, type LocalSignals, type SignalFinding, type StepStatus, type TrackerState,
} from './tracker-hardening';
import { Bridge, IS_TAURI } from '../core/bridge';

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
  openUrl: (url: string) => Promise<void> = async (url) => {
    if (IS_TAURI) { await Bridge.openUrl(url); return; }
    window.open(url, '_blank', 'noopener');
  },
) {
  let state = loadState();
  let findings: SignalFinding[] = [];
  let checkedAt = '';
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
      (p.next ? ` · next: ${p.next.title}` : ' · all six done — re-check after app updates');
    out.textContent = trackerReceipt(state, localDate(), findings) + (checkedAt ? `\nLocal checks last run: ${checkedAt} (on-device only).` : '\nLocal checks not run yet — press “Run local checks”.');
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
    const actionBtns = step.actions.map((a) => h('button', {
      text: a.label, type: 'button', class: 'tracker-hardening-action',
      'aria-label': `${a.label} (opens in your browser; you flip the switch there)`,
      onclick: () => { void openUrl(a.url).then(() => render(`Opened ${a.url} in your browser. Flip the switch on that page yourself, then tick here — AnF changed nothing.`)).catch((e) => { status.textContent = `Could not open ${a.url}: ${String(e)}`; }); },
    }));
    const findingBox = h('div', { class: 'tracker-hardening-findings', 'data-step': step.id });
    return h('div', { class: 'tracker-hardening-step' },
      h('h3', {}, box, ` ${i + 1}. ${step.title}`),
      h('p', { class: 'hint', text: step.doIt }),
      h('p', { class: 'hint', text: `Limit: ${step.limit}` }),
      h('p', { class: 'hint tracker-hardening-verify', text: `Verify: ${step.verify} — ${step.verifyNote}` }),
      h('div', { class: 'row' }, ...actionBtns, skip),
      findingBox);
  });

  const runChecks = async () => {
    const nav = navigator as Navigator & { globalPrivacyControl?: boolean; brave?: { isBrave?: () => Promise<boolean> } };
    let firstParty: boolean | null = null;
    try {
      document.cookie = 'anf_tracker_test=1; SameSite=Lax; path=/';
      firstParty = document.cookie.split(';').some((c) => c.trim().startsWith('anf_tracker_test='));
      document.cookie = 'anf_tracker_test=; Max-Age=0; SameSite=Lax; path=/';
    } catch { firstParty = null; }
    let brave: boolean | null = null;
    try { brave = nav.brave?.isBrave ? await nav.brave.isBrave() : null; } catch { brave = null; }
    const sig: LocalSignals = {
      globalPrivacyControl: typeof nav.globalPrivacyControl === 'boolean' ? nav.globalPrivacyControl : null,
      doNotTrack: nav.doNotTrack ?? null,
      cookieEnabled: typeof nav.cookieEnabled === 'boolean' ? nav.cookieEnabled : null,
      firstPartyCookie: firstParty,
      brave,
    };
    findings = evaluateLocalSignals(sig);
    checkedAt = new Date().toLocaleString();
    for (const step of TRACKER_STEPS) {
      const boxEl = panel.querySelector(`.tracker-hardening-findings[data-step="${step.id}"]`);
      if (boxEl) boxEl.replaceChildren(...findings.filter((f) => f.stepId === step.id)
        .map((f) => h('p', { class: 'hint', text: `Local check [${f.state}] ${f.label}: ${f.detail}` })));
    }
    render(`Local checks done ${checkedAt}. Detected = read on this device; manual = only you can confirm on the service page. Nothing was sent.`);
  };
  const checkBtn = h('button', { text: 'Run local checks (on-device only)', type: 'button', class: 'tracker-hardening-check', onclick: () => { void runChecks(); } });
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
    h('summary', { text: 'Tracker hardening — six steps with settings buttons + local checks, harder to track (not stopped)' }),
    h('p', { class: 'hint tracker-hardening-limits', text: TRACKER_LIMITS }),
    progress,
    ...stepNodes,
    h('div', { class: 'row' }, checkBtn, saveBtn, reset),
    status, out);
  render('Press a settings button, flip the switch on that service’s own page, then tick here. Run local checks for what this device can detect.');
  return panel;
}
