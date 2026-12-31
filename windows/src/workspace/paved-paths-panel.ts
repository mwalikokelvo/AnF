import {h} from '../views/dom';
import {
  addManual, clearAll, createPavedState, dismiss, exportData, importData,
  loadPavedState, pave, pavedList, recordUse, savePavedState, setRecording,
  suggestions, unpave, type PavedState,
} from '../../../shared/domain/paved-paths';

// Paved Paths panel: watch what you actually open, then pave it.
// Functioning, on this device: clicks inside named dashboard panels
// are counted locally (panel name only, never content); after 3
// visits in 14 days a dirt-path suggestion appears; paving pins a
// one-tap jump that scrolls to and focuses that panel. Manual paths
// are labelled Manual. Destructive/sending/paying destinations are
// never recorded. No network calls. Device UNVERIFIED.
const GREEN = '#0d2b1f';
const GOLD = '#c9a227';
const BTN = `min-height:48px;min-width:48px;padding:10px 14px;border-radius:10px;`
  + `border:1px solid ${GOLD};background:${GREEN};color:#f5edd6;cursor:pointer;margin:4px`;
const INPUT = 'min-height:48px;padding:10px;border-radius:10px;margin:4px;box-sizing:border-box';

function slug(name: string): string {
  return 'panel-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '').slice(0, 60);
}

export function createPavedPathsPanel(notify: (msg: string) => void = () => {}) {
  let state: PavedState;
  try { state = loadPavedState(localStorage); }
  catch { state = createPavedState(null); }
  const status = h('p', {class: 'hint', role: 'status'});
  const pavedBox = h('div', {});
  const sugBox = h('div', {});
  const ctrlBox = h('div', {});
  const root = h('section', {class: 'workspace-panel', 'aria-label': 'Paved Paths'},
    h('h3', {text: 'Paved Paths — your shortcuts, learned from use'}),
    h('p', {class: 'hint', text: 'Counting only which named panels you open, on '
      + 'this device. No content, no network, no trackers. After 3 visits in 14 '
      + 'days a dirt path appears — pave it for a one-tap jump. Destructive, '
      + 'sending and paying actions are never recorded or paved.'}),
    status, pavedBox, sugBox, ctrlBox);

  function persist() {
    try { savePavedState(localStorage, state); }
    catch { status.textContent = 'Could not save on this device (storage full or blocked) — export your paths before closing.'; }
  }
  function panelBySlug(id: string): HTMLElement | null {
    for (const p of Array.from(document.querySelectorAll<HTMLElement>(
        '.workspace-panel,.panel'))) {
      if (p === root) continue;
      const name = p.getAttribute('aria-label') || '';
      if (name && slug(name) === id) return p;
    }
    return null;
  }
  function jump(id: string, label: string) {
    const target = panelBySlug(id);
    if (!target) {
      status.textContent = `“${label}” is not on this screen right now, so `
        + 'nothing was faked. Open it once the long way, or unpave the path.';
      return;
    }
    target.scrollIntoView({block: 'center'});
    target.setAttribute('tabindex', '-1');
    target.focus();
    status.textContent = `One tap, straight to ${label}.`;
    notify(`Paved path: ${label}`);
  }
  function render(message?: string) {
    if (message) status.textContent = message;
    const now = Date.now();
    const paved = pavedList(state, now);
    pavedBox.replaceChildren(
      h('h4', {text: paved.length ? 'Paved — one tap'
        : 'Nothing paved yet. Walk your usual routes; dirt paths will show here.'}),
      ...paved.map((p) => h('div', {class: 'row'},
        h('button', {text: `${p.label}${p.manual ? ' · Manual' : ' · Paved from use'}`,
          style: BTN, onclick: () => jump(p.id, p.label)}),
        h('button', {text: 'Unpave', style: BTN, onclick: () => {
          unpave(state, p.id); persist();
          render('Unpaved. The counts stay unless you clear them.');
        }}),
        h('span', {class: 'hint', text: `used ${p.total}×`
          + (p.stale ? ' · grass growing back (unused 30+ days)' : '')
          + (p.stepsSavedEstimate ? ` · ≈${p.stepsSavedEstimate} steps saved (estimate)` : '')}))));
    sugBox.replaceChildren(...suggestions(state, now).map((s) =>
      h('div', {class: 'row'},
        h('p', {text: `Dirt path: “${s.label}” — ${s.recent} visits in 14 days `
          + `(${s.total} total). Pave it?`}),
        h('button', {text: 'Pave it', style: BTN, onclick: () => {
          pave(state, s.id); persist(); render('Paved. One tap from here now.');
        }}),
        h('button', {text: 'Not now', style: BTN, onclick: () => {
          dismiss(state, s.id); persist();
          render('Left as dirt. No asking again until use doubles.');
        }}))));
    const manualName = h('input', {'aria-label': 'Manual path panel name',
      placeholder: 'Manual: panel name exactly as shown', maxlength: 80, style: INPUT});
    const importIn = h('input', {type: 'file', accept: 'application/json',
      'aria-label': 'Import paved paths file', style: INPUT});
    importIn.addEventListener('change', () => {
      const f = importIn.files?.[0]; if (!f) return;
      void f.text().then((text) => {
        const r = importData(state, text);
        if (r.ok) { persist(); render(`Imported ${r.paths} paths.`); }
        else render(`That file was not imported (${r.reason}). Nothing changed.`);
      });
    });
    ctrlBox.replaceChildren(
      h('button', {text: state.recording ? 'Recording: on — tap to stop'
          : 'Recording: off — tap to resume', style: BTN, onclick: () => {
        setRecording(state, !state.recording); persist();
        render(state.recording ? 'Recording named panels again, on-device only.'
          : 'Recording stopped. Nothing new is counted.');
      }}),
      h('button', {text: 'Export my paths (download)', style: BTN, onclick: () => {
        const blob = new Blob([exportData(state)], {type: 'application/json'});
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'anf-paved-paths.json';
        document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        render('Download started — your counts, your file.');
      }}),
      importIn,
      h('button', {text: 'Clear all counts', style: BTN, onclick: () => {
        clearAll(state); persist();
        render('Cleared. Every count and paved path on this device is gone.');
      }}),
      manualName,
      h('button', {text: 'Add manual path', style: BTN, onclick: () => {
        const name = manualName.value.trim();
        const id = slug(name);
        if (!name || !panelBySlug(id)) {
          render('No panel with that exact name is on this screen, so no manual path was added.');
          return;
        }
        const r = addManual(state, id, name);
        if (r.ok) { persist(); render('Manual path added and labelled Manual.'); }
        else render(`Not added (${r.reason}). Unsafe destinations cannot be paved.`);
      }}));
  }
  // Count real walks: a click inside a named panel (not this one).
  document.addEventListener('click', (ev) => {
    if (!state.recording) return;
    const t = ev.target as HTMLElement | null;
    const panel = t?.closest?.('.workspace-panel,.panel') as HTMLElement | null;
    if (!panel || panel === root || root.contains(panel)) return;
    const name = panel.getAttribute('aria-label') || '';
    if (!name || name === 'Paved Paths') return;
    const before = suggestions(state, Date.now()).length;
    const r = recordUse(state, slug(name), name, Date.now());
    if (r.recorded) {
      persist();
      if (suggestions(state, Date.now()).length !== before) render();
    }
  }, true);
  render();
  return root;
}
