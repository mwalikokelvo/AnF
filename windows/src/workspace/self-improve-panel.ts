import {h} from '../views/dom';
// Plain ESM core, shared with node tests; typed in self-improve.d.ts.
import {
  createLoopState, exportLedger, redactSecrets, requestDisable, requestEnable, rollback, runCycle,
} from '../../../shared/domain/self-improve-loop.mjs';
// Existing eval gate, reused not duplicated.
import {digestCases, evaluatePromotion} from '../../../shared/domain/self-improvement.mjs';

// Self-improvement, granted by default in the buildup. This panel is the
// visible control, and it does the real work on this device:
// - ON by default: opening the dashboard runs a cycle. No opt-in.
// - The system cannot opt itself out. Turning it off needs the owner's
//   explicit permission (two taps below, owner-only); any agent request
//   to disable is refused, ledgered, and queued awaiting the owner.
// - Safe in-app settings fixes auto-apply after hostile review + proof,
//   with a rollback snapshot. Code fixes are queued as a reviewed
//   proposal — NOT auto-applied on this device. Both are labelled.
// - Fences in code: no spending, posting/sending, secrets, or release.
//   Danger-anticipated actions pause and ask in plain language.
// State + ledger persist on this device only (localStorage), exportable.
const STATE_KEY = 'anf.selfImprove.v1';
const SETTINGS_KEY = 'anf.selfImprove.settings.v1';

function load(key: string, fallback: unknown) {
  try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
  catch { return fallback; }
}
function save(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full: ledger export still works from memory */ }
}

export function createSelfImprovePanel(notify: (msg: string) => void = () => {}) {
  const state = createLoopState(load(STATE_KEY, null));
  let settings: Record<string, unknown> = load(SETTINGS_KEY, {}) as Record<string, unknown>;
  let confirmingOff = false;
  let inCycle = false;
  const seenErrors = new Set<string>();

  const status = h('p', {class: 'hint', role: 'status'});
  const ledgerBox = h('div', {});
  const queueBox = h('div', {});
  const settingsBox = h('p', {class: 'hint'});

  function persist() { save(STATE_KEY, state); save(SETTINGS_KEY, settings); }

  function render(message?: string) {
    status.textContent = message ?? (state.enabled
      ? 'Self-improvement is ON by default. Safe fixes to this loop\'s own on-device settings/content store apply automatically after review + proof; code fixes queue as a reviewed proposal, never auto-applied here. It cannot turn itself off — that needs your permission.'
      : 'Self-improvement is OFF, by your permission. Nothing is observed or proposed while off.');
    ledgerBox.replaceChildren(h('h4', {text: `Improvement ledger (${state.ledger.length} receipts, append-only)`}),
      ...state.ledger.slice(-8).reverse().map((r: any) => h('div', {class: 'row'},
        h('span', {text: `#${r.seq} ${r.stage} → ${r.outcome ?? ''}`}),
        h('span', {class: 'hint', text: String(r.proof ?? r.fix ?? '').slice(0, 140)}))));
    queueBox.replaceChildren(
      ...(state.queue.length
        ? [h('h4', {text: 'Awaiting you / queued proposals'}),
           ...state.queue.slice(-5).map((q: any) => h('div', {class: 'row'},
             h('span', {text: `${q.kind}: ${q.status}`}),
             h('span', {class: 'hint', text: String(q.label ?? q.risk ?? '').slice(0, 140)})))]
        : []));
    settingsBox.textContent = `On-device settings store: ${redactSecrets(JSON.stringify(settings))}`;
    toggleBtn.textContent = state.enabled
      ? (confirmingOff ? 'Confirm: I give permission to turn it off' : 'Turn off — needs your permission')
      : 'Turn self-improvement back on';
  }

  function cycle(signal: {kind: string; detail: string}) {
    if (inCycle) return {status: 'busy', settings, message: 'Cycle already running.'};
    inCycle = true;
    try {
    const result = runCycle(state, {
      at: new Date().toISOString(), signal, settings,
      proposerId: 'loop-proposer', reviewerId: 'loop-hostile-reviewer',
      evaluatePromotion, digestCases,
    });
    settings = result.settings;
    persist();
    render(result.message);
    return result;
    } finally { inCycle = false; }
  }

  const runBtn = h('button', {text: 'Run improvement cycle now', onclick: () => {
    cycle({kind: 'manual-cycle', detail: 'owner tapped run; checking safe settings for weaknesses'});
  }});
  const toggleBtn = h('button', {text: 'Turn off — needs your permission', onclick: () => {
    if (!state.enabled) {
      const r = requestEnable(state, {by: 'owner', at: new Date().toISOString()});
      persist(); render(r.message); notify(r.message); return;
    }
    if (!confirmingOff) {
      confirmingOff = true;
      render('Only you can turn this off — the system cannot opt itself out. Tap confirm to give your permission, or tap Run to keep it on.');
      return;
    }
    confirmingOff = false;
    const r = requestDisable(state, {by: 'owner', ownerPermission: true, at: new Date().toISOString()});
    persist(); render(r.message); notify(r.message);
  }});
  const rollbackBtn = h('button', {text: 'Roll back last applied fix', onclick: () => {
    const last = [...state.ledger].reverse().find((r: any) => r.outcome === 'applied' && r.snapshot);
    if (!last) { render('No applied fix with a rollback snapshot yet.'); return; }
    // Owner tap: rollback is owner-only in the core (a snapshot could
    // re-weaken a setting), so this call names the owner explicitly.
    const r = rollback(state, last.seq, {at: new Date().toISOString(), by: 'owner'});
    if (r.ok) settings = r.settings;
    persist(); render(r.ok ? `Rolled back ledger #${last.seq} from its snapshot.` : r.message);
  }});
  const exportBtn = h('button', {text: 'Export ledger (JSON)', onclick: () => {
    const blob = new Blob([exportLedger(state)], {type: 'application/json'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'self-improvement-ledger.json';
    a.click();
    URL.revokeObjectURL(a.href);
    notify('Ledger exported.');
  }});

  // Observe real app errors as signals (redacted in the core, on-device).
  // The listener is removed when the panel leaves the document, so a
  // recreated dashboard never stacks duplicate error listeners.
  const onError = (e: ErrorEvent) => {
    const detail = String(e.message ?? 'unknown error').slice(0, 200);
    if (!state.enabled || seenErrors.has(detail)) return; // once per distinct error, no spam loop
    seenErrors.add(detail);
    cycle({kind: 'app-error', detail});
  };
  window.addEventListener('error', onError);

  const panel = h('article', {class: 'workspace-panel self-improve-panel', 'aria-label': 'Self-improvement'},
    h('h3', {text: 'Self-improvement — on by default'}),
    status,
    h('div', {class: 'row'}, runBtn, toggleBtn),
    h('div', {class: 'row'}, rollbackBtn, exportBtn),
    settingsBox, queueBox, ledgerBox);

  if (typeof MutationObserver !== 'undefined' && document.body) {
    let wasConnected = false;
    const observer = new MutationObserver(() => {
      if (panel.isConnected) { wasConnected = true; return; }
      if (wasConnected) {
        window.removeEventListener('error', onError);
        observer.disconnect();
      }
    });
    observer.observe(document.body, {childList: true, subtree: true});
  }

  // Default-on in the buildup: a cycle runs when the dashboard opens,
  // unless the owner has explicitly turned it off.
  if (state.enabled) {
    cycle({kind: 'startup-check', detail: 'default-on cycle on dashboard open'});
  } else {
    render();
  }
  return panel;
}
