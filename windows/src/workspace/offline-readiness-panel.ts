import {h} from '../views/dom';
import {
  PILLARS, describeKitPlan, isStale, loadReadiness, planKit, renderKitText, saveReadiness, summarize,
  type PillarStatus, type ReadinessState,
} from '../../../shared/domain/offline-readiness';

// Offline readiness kit panel: plan the five offline pillars (knowledge,
// on-device AI, maps, translate, mesh messaging) plus power against the
// free space on this device, and track what the user has actually
// checked in airplane mode. Local only: AnF downloads nothing and a
// pillar counts as ready only when the user marks it checked.
export function createOfflineReadinessPanel() {
  let state: ReadinessState;
  let readable = true;
  try { state = loadReadiness(localStorage); } catch { state = {pillars: {}}; readable = false; }
  const readError = 'Could not read the saved checklist. Marks are unavailable and editing is disabled; reopen the workspace to retry. Existing data was not changed.';
  let saveError = false;
  const today = () => new Date().toISOString().slice(0, 10);
  const status = h('p', {class: 'hint offline-readiness-status', role: 'status'});
  const planOut = h('p', {class: 'hint offline-readiness-plan'});
  const preview = h('pre', {class: 'offline-readiness-preview', hidden: true,
    style: 'white-space:pre-wrap;overflow-wrap:anywhere'});
  const freeInput = h('input', {type: 'number', min: '0', step: 'any', placeholder: 'Enter free GB',
    'aria-label': 'Free space on this device in gigabytes'});

  const refreshPreview = () => {
    preview.textContent = readable
      ? renderKitText(state, freeInput.valueAsNumber, today())
      : readError + '\n\n' + describeKitPlan(planKit(freeInput.valueAsNumber));
  };
  const refresh = () => {
    status.textContent = readable
      ? (saveError ? 'Could not save on this device. Previous marks retained. ' : '') +
        summarize(state, today()).headline + ' Marks stay on this device; AnF downloads nothing.'
      : readError;
    planOut.textContent = describeKitPlan(planKit(freeInput.valueAsNumber));
    if (!preview.hidden) refreshPreview();
  };
  freeInput.addEventListener('input', refresh);
  freeInput.addEventListener('change', refresh);

  const rows = h('div', {class: 'offline-readiness-pillars'});
  for (const pillar of PILLARS) {
    const select = h('select', {'aria-label': `${pillar.title} status`, disabled: !readable},
      h('option', {value: 'unknown', text: 'Not checked'}),
      h('option', {value: 'ready', text: 'Ready — self-reported offline check'}),
      h('option', {value: 'stale', text: 'Previous ready mark — re-check', disabled: true}),
      h('option', {value: 'missing', text: 'Missing'}));
    const refreshSelect = () => {
      const entry = state.pillars[pillar.id];
      select.value = entry?.status === 'ready' && isStale(entry.checkedAt, today())
        ? 'stale' : entry?.status ?? 'unknown';
    };
    refreshSelect();
    select.addEventListener('change', () => {
      if (!readable) { refreshSelect(); return; }
      const value = select.value;
      if (value !== 'ready' && value !== 'missing' && value !== 'unknown') {
        refreshSelect(); return;
      }
      const candidate: ReadinessState = {pillars: {...state.pillars, [pillar.id]: {
        status: value as PillarStatus,
        checkedAt: value === 'ready' ? today() : '',
      }}};
      try {
        saveReadiness(localStorage, candidate);
        state = candidate;
        saveError = false;
      } catch { saveError = true; }
      refreshSelect();
      refresh();
    });
    rows.append(h('div', {class: 'row'},
      h('span', {text: pillar.title}), select),
      h('p', {class: 'hint', text: pillar.why}));
  }

  const exportBtn = h('button', {type: 'button', text: 'Show my kit plan',
    onclick: () => {
      refreshPreview();
      preview.hidden = false;
    }});

  refresh();
  return h('details', {class: 'offline-readiness-panel'},
    h('summary', {text: 'OFFLINE READINESS KIT — if the internet goes down tomorrow'}),
    h('p', {class: 'hint', text:
      'Five things to have on the device before an outage: offline knowledge, ' +
      'an on-device AI, offline maps, offline translate, and Bluetooth mesh ' +
      'messaging — plus power. Enter your free space for a sized plan, install ' +
      'each piece yourself, then prove it in airplane mode and mark it ready.'}),
    h('label', {}, 'Free space on this device (GB) ', freeInput),
    planOut,
    status,
    rows,
    h('div', {class: 'row'}, exportBtn),
    preview);
}
