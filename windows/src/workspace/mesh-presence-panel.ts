/**
 * Device mesh panel (dashboard): presence, telemetry, watcher alerts,
 * transport-health receipt. Heartbeats are recorded by hand — this
 * panel probes no radio, network, or device.
 */
import { h } from '../views/dom';
import {
  MESH_LIMITS, ackMessage, addNode, enqueueMessage, exportBundle, importBundle,
  markSent, meshReceipt, parseMeshState, recordHeartbeat,
  removeNode, type MeshState,
} from './mesh-presence';

const STORE_KEY = 'anf.mesh-presence.v1';
const load = (): MeshState => {
  try { return parseMeshState(localStorage.getItem(STORE_KEY)); } catch { return parseMeshState(null); }
};

const opt = (value: string, label: string) => h('option', { value, text: label });

export function createMeshPresencePanel(
  save: (md: string) => Promise<void>,
  notify: (t: string) => void,
) {
  let state: MeshState = load();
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

  const persist = () => { try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch { /* receipt still shows; storage full/blocked named in status on save */ } };
  const render = (note: string) => {
    persist();
    const selected = device.value;
    device.replaceChildren(...state.nodes.map((n) => opt(n.id, n.name)));
    if (state.nodes.some((n) => n.id === selected)) device.value = selected;
    const selectedTo = msgTo.value;
    msgTo.replaceChildren(opt('broadcast', 'Broadcast'), ...state.nodes.map((n) => opt(n.id, n.name)));
    if (selectedTo) msgTo.value = selectedTo;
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
  const msgTo = h('select', { class: 'review-input', 'aria-label': 'Message recipient' });
  const msgBody = h('textarea', { class: 'review-input', rows: 2, maxlength: 1000,
    'aria-label': 'Message to queue', placeholder: 'Message to store and forward — stays on this device until you carry a bundle' });
  const bundleBox = h('textarea', { class: 'review-input', rows: 4,
    'aria-label': 'Mesh bundle JSON', placeholder: 'Export fills this box; paste a received bundle here and import it' });
  const ackId = h('input', { type: 'text', class: 'review-input', 'aria-label': 'Message id to ack', placeholder: 'Message id to ack (from the queue list)' });
  const queueBtn = h('button', { text: 'Queue message (store, do not send)', type: 'button', onclick: () => {
    const r = enqueueMessage(state, { to: msgTo.value, body: msgBody.value }, Date.now());
    state = r.state; if (r.ok) msgBody.value = ''; render(r.reason);
  } });
  const exportBtn = h('button', { text: 'Export bundle to carry', type: 'button', onclick: () => {
    bundleBox.value = exportBundle(state, Date.now());
    const r = markSent(state, Date.now()); state = r.state;
    render('Bundle ready in the box — copy it to the other device however you like (file, QR, message). ' + r.reason);
  } });
  const importBtn = h('button', { text: 'Import bundle', type: 'button', onclick: () => {
    const r = importBundle(state, bundleBox.value, Date.now());
    state = r.state; render(r.reason);
  } });
  const ackBtn = h('button', { text: 'Record ack', type: 'button', onclick: () => {
    const r = ackMessage(state, ackId.value.trim(), Date.now());
    state = r.state; if (r.ok) ackId.value = ''; render(r.reason);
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
    h('h3', { text: 'Store-and-forward queue' }),
    h('p', { class: 'hint', text: 'Messages wait here, deduped by id, expiring on time, dropped past their hop limit. Export a bundle and carry it yourself; import dedupes. Handed over is not delivered — only a recorded ack proves delivery. Using a Meshtastic radio? Its Android companion package is com.geeksville.mesh; AnF does not talk to the radio itself.' }),
    h('label', { class: 'hint' }, 'To', msgTo),
    msgBody,
    h('div', { class: 'row' }, queueBtn, exportBtn, importBtn),
    bundleBox,
    ackId,
    h('div', { class: 'row' }, ackBtn),
    status, out);
}
