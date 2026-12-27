import {h} from '../views/dom';
import {
  PILLARS, loadReadiness, planKit, renderKitText, saveReadiness, summarize,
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
  try { state = loadReadiness(localStorage); } catch { state = {pillars: {}}; }
  const today = () => new Date().toISOString().slice(0, 10);
  const status = h('p', {class: 'hint offline-readiness-status', role: 'status'});
  const planOut = h('p', {class: 'hint offline-readiness-plan'});
  const preview = h('pre', {class: 'offline-readiness-preview', hidden: true,
    style: 'white-space:pre-wrap;overflow-wrap:anywhere'});
  const freeInput = h('input', {type: 'number', min: '0', step: '1', value: '32',
    'aria-label': 'Free space on this device in gigabytes'});

  const refresh = () => {
    status.textContent = summarize(state, today()).headline +
      ' Marks stay on this device; AnF downloads nothing.';
    const plan = planKit(Number(freeInput.value));
    planOut.textContent = plan.tier
      ? `With ${plan.freeGb} GB free: ${plan.tier.label} (${plan.tier.gb} GB) + fixed kit ` +
        `${plan.fixedKitGb.toFixed(2)} GB = ${plan.totalGb.toFixed(2)} GB total, ` +
        `${plan.headroomGb.toFixed(1)} GB headroom kept. ${plan.note}`
      : plan.note;
  };
  const persist = () => {
    try { saveReadiness(localStorage, state); } catch {
      status.textContent = 'Could not save on this device (storage full or blocked). Marks are not saved.';
      return;
    }
    refresh();
  };
  freeInput.addEventListener('change', refresh);

  const rows = h('div', {class: 'offline-readiness-pillars'});
  for (const pillar of PILLARS) {
    const select = h('select', {'aria-label': `${pillar.title} status`},
      h('option', {value: 'unknown', text: 'Not checked'}),
      h('option', {value: 'ready', text: 'Ready — checked offline'}),
      h('option', {value: 'missing', text: 'Missing'}));
    select.value = state.pillars[pillar.id]?.status ?? 'unknown';
    select.addEventListener('change', () => {
      state.pillars[pillar.id] = {
        status: select.value as PillarStatus,
        checkedAt: select.value === 'ready' ? today() : (state.pillars[pillar.id]?.checkedAt ?? ''),
      };
      persist();
    });
    rows.append(h('div', {class: 'row'},
      h('span', {text: pillar.title}), select),
      h('p', {class: 'hint', text: pillar.why}));
  }

  const exportBtn = h('button', {type: 'button', text: 'Show my kit plan',
    onclick: () => {
      preview.textContent = renderKitText(state, Number(freeInput.value), today());
      preview.hidden = false;
    }});

  const presetSelect = h('select', {'aria-label': 'Free-host workload'},
    ...Object.entries(WORKLOAD_PRESETS).map(([id,w])=>h('option',{value:id,text:w.label})));
  const ramInput=h('input',{type:'number',min:'0',step:'0.25',value:'4','aria-label':'RAM needed GB'});
  const diskInput=h('input',{type:'number',min:'0',step:'1',value:'20','aria-label':'Disk needed GB'});
  const cardInput=h('input',{type:'checkbox','aria-label':'Card acceptable'});cardInput.checked=true;
  const hostOut = h('pre', {class: 'free-host-fit-preview',style: 'white-space:pre-wrap;overflow-wrap:anywhere'});
  const refreshHost = () => {
    const base=WORKLOAD_PRESETS[presetSelect.value]??WORKLOAD_PRESETS['mausbot-host'];
    hostOut.textContent = renderWorkloadText({...base,ramGb:Number(ramInput.value)||0,diskGb:Number(diskInput.value)||0,cardOk:cardInput.checked});
  };
  const syncPreset=()=>{const w=WORKLOAD_PRESETS[presetSelect.value];if(w){ramInput.value=String(w.ramGb);diskInput.value=String(w.diskGb);cardInput.checked=w.cardOk;}refreshHost();};
  presetSelect.addEventListener('change',syncPreset);
  for(const el of [ramInput,diskInput,cardInput])el.addEventListener('change',refreshHost);
  syncPreset();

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
      'Free-host fit: "free VPS" offers quote RAM and CPUs; the card gate, ' +
      'run cap, idle pause and CPU throttling decide if one can host ' +
      'anything always-on. Checked figures, re-check before signing up.'}),
    h('label', {}, 'Workload ', presetSelect),h('label',{},'RAM GB ',ramInput),h('label',{},'Disk GB ',diskInput),h('label',{},'Card acceptable ',cardInput),
    hostOut);
}
