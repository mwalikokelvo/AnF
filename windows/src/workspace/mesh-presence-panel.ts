/**
 * Device mesh panel (dashboard): presence, telemetry, watcher alerts,
 * transport-health receipt. Heartbeats are recorded by hand — this
 * panel probes no radio, network, or device.
 */
import { h } from '../views/dom';
import {
  MESH_LIMITS, addNode, initialMesh, meshReceipt, recordHeartbeat,
  removeNode, type MeshState,
} from './mesh-presence';

const opt = (value: string, label: string) => h('option', { value, text: label });

export function createMeshPresencePanel(
  save: (md: string) => Promise<void>,
  notify: (t: string) => void,
) {
  let state: MeshState = initialMesh();
  const status = h('p', { role: 'status', class: 'hint' });
  const out = h('pre', { class: 'review-output mesh-presence-output', hidden: true });

  const name = h('input', {
    type: 'text', class: 'review-input', 'aria-label': 'Device name',
    placeholder: 'Device name — e.g. Phone, Laptop, Partner desk',
  });
  const kind = h('select', { class: 'review-input', 'aria-label': 'Device kind' },
    opt('phone', 'Phone'), opt('laptop', 'Laptop'), opt('tablet', 'Tablet'),
    opt('partner', 'Partner'), opt('relay', 'Relay'), opt('other', 'Other'));
  const transport = h('select', { class: 'review-input', 'aria-label': 'Transport' },
    opt('manual', 'Manual check-in'), opt('loopback', 'Loopback (same device)'),
    opt('lan', 'Local network'), opt('relay', 'Relay'), opt('tunnel', 'Tunnel'),
    opt('bluetooth', 'Bluetooth'));
  const device = h('select', { class: 'review-input', 'aria-label': 'Device for heartbeat' });
  const battery = h('input', {
    type: 'number', min: 0, max: 100, class: 'review-input',
    'aria-label': 'Battery percent (optional)', placeholder: 'Battery % (optional)',
  });
  const signal = h('input', {
    type: 'number', min: -140, max: 0, class: 'review-input',
    'aria-label': 'Signal dBm (optional)', placeholder: 'Signal dBm (optional)',
  });
  const hops = h('input', {
    type: 'number', min: 0, max: 16, class: 'review-input',
    'aria-label': 'Hops travelled (optional)', placeholder: 'Hops (optional)',
  });

  const render = (note: string) => {
    const selected = device.value;
    device.replaceChildren(...state.nodes.map((n) => opt(n.id, n.name)));
    if (state.nodes.some((n) => n.id === selected)) device.value = selected;
    out.textContent = meshReceipt(state, Date.now());
    out.hidden = false;
    status.textContent = note;
  };

  const num = (el: HTMLInputElement) => (el.value.trim() === '' ? undefined : Number(el.value));

  const add = h('button', { text: 'Add device', type: 'button', onclick: () => {
    const r = addNode(state, { name: name.value, kind: kind.value, transport: transport.value }, Date.now());
    state = r.state;
    if (r.ok) name.value = '';
    render(r.reason);
  } });
  const heartbeat = h('button', { text: 'Record heartbeat now', type: 'button', onclick: () => {
    const r = recordHeartbeat(state, device.value, Date.now(), {
      batteryPct: num(battery), signalDbm: num(signal), hops: num(hops),
    });
    state = r.state;
    render(r.reason);
  } });
  const check = h('button', { text: 'Run watcher check', type: 'button', onclick: () => {
    render('Watcher check done over recorded heartbeats only — nothing was probed.');
  } });
  const remove = h('button', { text: 'Remove selected device', type: 'button', onclick: () => {
    const r = removeNode(state, device.value);
    state = r.state;
    render(r.reason);
  } });
  const saveBtn = h('button', { text: 'Save health receipt to today’s log', type: 'button', onclick: () => {
    render('Receipt refreshed.');
    void save('\n\n' + out.textContent).then(() => notify('Device mesh health receipt saved to today’s log.'))
      .catch((e) => { status.textContent = String(e); });
  } });

  return h('details', { class: 'dashboard-task-drawer review-panel mesh-presence-panel' },
    h('summary', { text: 'Device mesh — presence, telemetry & transport health' }),
    h('p', { class: 'hint mesh-presence-limits', text: MESH_LIMITS }),
    h('h3', { text: 'Known devices' }),
    name,
    h('label', { class: 'hint' }, 'Kind', kind),
    h('label', { class: 'hint' }, 'Transport', transport),
    h('div', { class: 'row' }, add),
    h('h3', { text: 'Heartbeat (recorded by hand)' }),
    h('label', { class: 'hint' }, 'Device', device),
    battery, signal, hops,
    h('div', { class: 'row' }, heartbeat, check, remove, saveBtn),
    status, out);
}
