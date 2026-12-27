import {h} from '../views/dom';
import {
  ambientStatus, continuityGreeting, loadHomeState, planScene, presetScenes,
  renderHomeText, saveHomeState, validateDevice,
  type DeviceKind, type HomeDevice, type HomeState,
} from '../../../shared/domain/jarvis-home';

// JARVIS home panel: local-only device registry, scenes with honest
// verdicts, ambient status, personality + continuity greeting.
// Wake word, hold-to-talk, routines and memory already live in the
// Kevo desk; this panel fills the home/ambient/personality gaps.
// A scene step with a local control URL is really attempted and
// receipted; without one it is a manual step and nothing is sent.
export function createJarvisHomePanel() {
  let state: HomeState;
  try { state = loadHomeState(localStorage); } catch {
    state = {devices: [], personality: {addressForm: '', verbosity: 'brief', tone: 'plain'}};
  }
  const status = h('p', {class: 'hint jarvis-home-status', role: 'status'});
  const ambient = h('p', {class: 'hint jarvis-home-ambient', role: 'status'});
  const greeting = h('p', {class: 'hint jarvis-home-greeting'});
  const deviceList = h('div', {class: 'jarvis-home-devices'});
  const sceneBox = h('div', {class: 'jarvis-home-scenes'});
  const preview = h('pre', {class: 'jarvis-home-preview', hidden: true,
    style: 'white-space:pre-wrap;overflow-wrap:anywhere'});

  const persist = () => {
    try { saveHomeState(localStorage, state); } catch {
      status.textContent = 'Could not save on this device (storage full or blocked).';
    }
  };
  const refresh = () => {
    const now = Date.now();
    greeting.textContent = continuityGreeting(state.personality,
      {hour: new Date().getHours(), lastSeenAt: state.lastSeenAt, now});
    ambient.textContent = 'Ambient: ' + ambientStatus({
      brain: 'unknown',
      devicesOn: state.devices.filter((d) => d.on).length,
      devicesTotal: state.devices.length,
    }).line + '. Entry: wake word on the PC, hold F9 to talk, or tap.';
    deviceList.replaceChildren(...state.devices.map((d) => {
      const remove = h('button', {type: 'button', text: 'Remove',
        'aria-label': `Remove ${d.name}`});
      remove.addEventListener('click', () => {
        state.devices = state.devices.filter((x) => x.id !== d.id);
        persist(); refresh();
        status.textContent = `${d.name} removed from the registry.`;
      });
      return h('div', {class: 'row'},
        h('span', {text: `${d.name} (${d.kind}${d.room ? `, ${d.room}` : ''}) — ${d.address}` +
          (d.controlUrl ? '' : ' · manual steps only')}),
        remove);
    }));
    if (!state.devices.length)
      deviceList.replaceChildren(h('p', {class: 'hint',
        text: 'No home devices yet. Add one by its local-network address; public addresses are refused.'}));
    sceneBox.replaceChildren(...presetScenes(state.devices).map((scene) => {
      const run = h('button', {type: 'button', text: `Run scene: ${scene.name}`});
      run.addEventListener('click', () => { void runScene(scene.id); });
      return run;
    }));
  };

  const runScene = async (sceneId: string) => {
    const scene = presetScenes(state.devices).find((s) => s.id === sceneId);
    if (!scene) return;
    const verdicts = planScene(scene, state.devices, 'tap');
    const lines: string[] = [];
    for (const v of verdicts) {
      if (v.verdict === 'run') {
        const device = state.devices.find((d) => d.id === v.step.deviceId)!;
        try {
          // redirect: 'error' — a LAN device must not bounce the
          // control POST to a public address off the home network.
          const res = await fetch(device.controlUrl!, {method: 'POST',
            headers: {'content-type': 'application/json'},
            body: JSON.stringify({action: v.step.action, value: v.step.value ?? null}),
            redirect: 'error',
            signal: AbortSignal.timeout(4000)});
          lines.push(`${v.deviceName}: device answered ${res.status}.`);
          if (res.ok && (v.step.action === 'on' || v.step.action === 'off'))
            device.on = v.step.action === 'on';
        } catch {
          lines.push(`${v.deviceName}: no answer from the local control URL — nothing claimed.`);
        }
      } else {
        lines.push(`${v.deviceName}: ${v.verdict} — ${v.reason}`);
      }
    }
    persist(); refresh();
    status.textContent = `${scene.name}: ${lines.join(' ')}`;
  };

  // Add-device form.
  const nameInput = h('input', {type: 'text', placeholder: 'Name, e.g. Desk lamp',
    'aria-label': 'Device name'});
  const kindSelect = h('select', {'aria-label': 'Device kind'},
    h('option', {value: 'light', text: 'Light'}),
    h('option', {value: 'plug', text: 'Plug'}),
    h('option', {value: 'lock', text: 'Lock'}),
    h('option', {value: 'thermostat', text: 'Thermostat'}),
    h('option', {value: 'speaker', text: 'Speaker'}),
    h('option', {value: 'other', text: 'Other'}));
  const roomInput = h('input', {type: 'text', placeholder: 'Room',
    'aria-label': 'Device room'});
  const addressInput = h('input', {type: 'text', placeholder: 'Local address, e.g. 192.168.1.40',
    'aria-label': 'Device local address'});
  const urlInput = h('input', {type: 'text', placeholder: 'Optional local control URL',
    'aria-label': 'Device local control URL'});
  const addBtn = h('button', {type: 'button', text: 'Add device'});
  addBtn.addEventListener('click', () => {
    const device: HomeDevice = {
      id: `dev-${Date.now().toString(36)}-${state.devices.length}`,
      name: nameInput.value.trim(), kind: kindSelect.value as DeviceKind,
      room: roomInput.value.trim(), address: addressInput.value.trim(),
      controlUrl: urlInput.value.trim() || undefined,
    };
    const error = validateDevice(device);
    if (error) { status.textContent = `Not added: ${error}.`; return; }
    state.devices.push(device);
    persist(); refresh();
    status.textContent = `${device.name} added. ` +
      (device.controlUrl ? 'Scene steps will really try its local URL.'
        : 'No control URL: scene steps stay manual and nothing is sent.');
    nameInput.value = ''; addressInput.value = ''; urlInput.value = ''; roomInput.value = '';
  });

  // Personality.
  const addressForm = h('input', {type: 'text', placeholder: 'How Kevo addresses you (optional)',
    'aria-label': 'How Kevo addresses you'});
  addressForm.value = state.personality.addressForm;
  const verbosity = h('select', {'aria-label': 'Reply length'},
    h('option', {value: 'brief', text: 'Brief'}),
    h('option', {value: 'normal', text: 'Normal'}),
    h('option', {value: 'detailed', text: 'Detailed'}));
  verbosity.value = state.personality.verbosity;
  const tone = h('select', {'aria-label': 'Tone'},
    h('option', {value: 'plain', text: 'Plain'}),
    h('option', {value: 'warm', text: 'Warm'}),
    h('option', {value: 'playful', text: 'Playful'}));
  tone.value = state.personality.tone;
  const savePersonality = () => {
    state.personality = {addressForm: addressForm.value.trim(),
      verbosity: verbosity.value as HomeState['personality']['verbosity'],
      tone: tone.value as HomeState['personality']['tone']};
    persist(); refresh();
    status.textContent = 'Personality saved on this device.';
  };
  addressForm.addEventListener('change', savePersonality);
  verbosity.addEventListener('change', savePersonality);
  tone.addEventListener('change', savePersonality);

  const showBtn = h('button', {type: 'button', text: 'Show home summary'});
  showBtn.addEventListener('click', () => {
    preview.textContent = renderHomeText(state);
    preview.hidden = false;
  });

  refresh();
  state.lastSeenAt = Date.now();
  persist();
  return h('details', {class: 'panel jarvis-home-panel'},
    h('summary', {text: 'Kevo home — devices, scenes, ambient'}),
    h('p', {class: 'hint', text: 'Home control stays on your local network. ' +
      'Voice never unlocks. A step without a local control URL is manual — AnF sends nothing.'}),
    greeting, ambient, status, deviceList,
    h('div', {class: 'row', style: 'display:flex;flex-wrap:wrap;gap:8px'}, nameInput, kindSelect, roomInput),
    h('div', {class: 'row', style: 'display:flex;flex-wrap:wrap;gap:8px'}, addressInput, urlInput, addBtn),
    sceneBox,
    h('div', {class: 'row', style: 'display:flex;flex-wrap:wrap;gap:8px'}, addressForm, verbosity, tone),
    h('div', {class: 'row'}, showBtn),
    preview);
}
