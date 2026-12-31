import {h} from '../views/dom';
import {createOfflineJourneysPanel} from './offline-journeys-panel';
import {
  PILLARS, describeKitPlan, isStale, loadReadiness, planHouseLibrary, planKit,
  renderHouseLibraryText, renderKitText, saveReadiness, summarize,
  type PillarStatus, type ReadinessState,
} from '../../../shared/domain/offline-readiness';
import {WORKLOAD_PRESETS, renderWorkloadText} from '../../../shared/domain/free-host-fit';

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

  const presetSelect = h('select', {'aria-label': 'Free-host workload'},
    ...Object.entries(WORKLOAD_PRESETS).map(([id,w])=>h('option',{value:id,text:w.label})));
  const hostRamInput=h('input',{type:'number',min:'0',step:'0.25',value:'4','aria-label':'RAM needed GB'});
  const diskInput=h('input',{type:'number',min:'0',step:'1',value:'20','aria-label':'Disk needed GB'});
  const cardInput=h('input',{type:'checkbox','aria-label':'Card acceptable'});cardInput.checked=true;
  const hostOut = h('pre', {class: 'free-host-fit-preview',style: 'white-space:pre-wrap;overflow-wrap:anywhere'});
  const refreshHost = () => {
    const base=WORKLOAD_PRESETS[presetSelect.value]??WORKLOAD_PRESETS['mausbot-host'];
    hostOut.textContent = renderWorkloadText({...base,ramGb:Number(hostRamInput.value)||0,diskGb:Number(diskInput.value)||0,cardOk:cardInput.checked});
  };
  const syncPreset=()=>{const w=WORKLOAD_PRESETS[presetSelect.value];if(w){hostRamInput.value=String(w.ramGb);diskInput.value=String(w.diskGb);cardInput.checked=w.cardOk;}refreshHost();};
  presetSelect.addEventListener('change',syncPreset);
  for(const el of [hostRamInput,diskInput,cardInput])el.addEventListener('change',refreshHost);
  syncPreset();
  // House library: size a separate home Wi-Fi serving Wikipedia, books,
  // movies and a local AI against the drive and RAM actually owned.
  const driveInput = h('input', {type: 'number', min: '0', step: 'any', placeholder: 'Enter available GB',
    'aria-label': 'Available library drive space in gigabytes'});
  const ramInput = h('input', {type: 'number', min: '0', step: 'any', placeholder: 'Enter RAM GB',
    'aria-label': 'Always-on computer RAM in gigabytes'});
  const routerInput = h('input', {type: 'checkbox',
    'aria-label': 'Spare router for a separate house-library Wi-Fi'});
  const houseOut = h('p', {class: 'hint offline-house-library-plan', role: 'status'});
  const houseInput = () => ({driveGb: driveInput.valueAsNumber,
    ramGb: ramInput.valueAsNumber, separateRouter: routerInput.checked});
  const refreshHouse = () => {
    houseOut.textContent = planHouseLibrary(houseInput()).headline;
    if (!housePreview.hidden) housePreview.textContent = renderHouseLibraryText(houseInput());
  };
  for (const el of [driveInput, ramInput, routerInput]) {
    el.addEventListener('input', refreshHouse);
    el.addEventListener('change', refreshHouse);
  }
  const housePreview = h('pre', {class: 'offline-house-library-preview', hidden: true,
    style: 'white-space:pre-wrap;overflow-wrap:anywhere'});
  const houseBtn = h('button', {type: 'button', text: 'Show house library plan',
    onclick: () => {
      housePreview.textContent = renderHouseLibraryText(houseInput());
      housePreview.hidden = false;
    }});
  refreshHouse();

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
    preview,
    h('p', {class: 'hint', text:
      'House library: a separate home Wi-Fi serving Wikipedia, books, ' +
      'movies and a local AI from one always-on computer — a local ' +
      'library, not an internet. Size it against your drive and RAM; ' +
      'the plan names the traps (default passwords, power, one drive) ' +
      'and ends with an unplug test. Enter measured available storage and total RAM; ' +
      'the result is an estimate, not an installed or tested stack.'}),
    h('label', {}, 'Available library storage (GB) ', driveInput),
    h('label', {}, 'Computer RAM (GB) ', ramInput),
    h('label', {}, 'Spare router for its own Wi-Fi ', routerInput),
    houseOut,
    h('div', {class: 'row'}, houseBtn),
    housePreview,
    createOfflineJourneysPanel(),
    preview,
    h('p', {class: 'hint', text:
      'Free-host fit: "free VPS" offers quote RAM and CPUs; the card gate, ' +
      'run cap, idle pause and CPU throttling decide if one can host ' +
      'anything always-on. Checked figures, re-check before signing up.'}),
    h('label', {}, 'Workload ', presetSelect),h('label',{},'RAM GB ',hostRamInput),h('label',{},'Disk GB ',diskInput),h('label',{},'Card acceptable ',cardInput),
    hostOut);
}
