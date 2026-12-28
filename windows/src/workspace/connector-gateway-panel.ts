import {h} from '../views/dom';
import {
  CONNECTORS, ConnectorGateway, loadGrants, renderGatewayText, saveGrants,
  type Grant, type Risk, type Source,
} from '../../../shared/domain/connector-gateway';

// Connector gateway panel: per-connector grants the user can see and
// change with taps, plus a try-a-plan check that shows the real gate
// verdict. Voice alone never sends or deletes; private work is
// blocked from hosted connectors without a per-connector opt-in.
// Execution stays with each host connector; this panel only governs.
export function createConnectorGatewayPanel() {
  let grants: Grant[] = [];
  try { grants = loadGrants(localStorage); } catch { grants = []; }
  const gw = new ConnectorGateway(CONNECTORS, grants);
  const status = h('p', {class: 'hint connector-gateway-status', role: 'status'});
  const verdict = h('p', {class: 'hint connector-gateway-verdict', role: 'status'});
  const preview = h('pre', {class: 'connector-gateway-preview', hidden: true,
    style: 'white-space:pre-wrap;overflow-wrap:anywhere'});
  let pending: {planId: string; token: string} | null = null;

  const persist = () => {
    try {
      saveGrants(localStorage, CONNECTORS.map((c) => gw.grantFor(c.id)));
      status.textContent = 'Grants saved on this device. Default ceiling is read-only; ' +
        'voice alone never sends or deletes.';
    } catch {
      status.textContent = 'Could not save grants on this device (storage full or blocked).';
    }
  };

  const rows = h('div', {class: 'connector-gateway-rows'});
  for (const c of CONNECTORS) {
    const g = gw.grantFor(c.id);
    const ceiling = h('select', {'aria-label': `${c.name} grant ceiling`},
      h('option', {value: 'read', text: 'Read only'}),
      h('option', {value: 'write', text: 'Up to write'}),
      h('option', {value: 'send', text: 'Up to send'}),
      h('option', {value: 'delete', text: 'Up to delete'}));
    ceiling.value = g.revoked ? 'read' : g.maxRisk;
    ceiling.addEventListener('change', () => {
      gw.setGrant({...gw.grantFor(c.id), maxRisk: ceiling.value as Risk, revoked: false});
      persist();
    });
    const children: (Node | string)[] = [
      h('span', {text: `${c.name} — ${c.locality}`}), ceiling];
    if (c.locality === 'hosted') {
      const optIn = h('input', {type: 'checkbox',
        'aria-label': `Allow private data to ${c.name}`});
      optIn.checked = g.privateData;
      optIn.addEventListener('change', () => {
        gw.setGrant({...gw.grantFor(c.id), privateData: optIn.checked});
        persist();
      });
      children.push(h('label', {}, optIn, ' private data may go here'));
    }
    const revoke = h('button', {type: 'button', text: 'Revoke',
      'aria-label': `Revoke ${c.name} grant`});
    revoke.addEventListener('click', () => {
      gw.revoke(c.id);
      ceiling.value = 'read';
      persist();
      verdict.textContent = `${c.name} grant revoked. Nothing may run through it.`;
    });
    children.push(revoke);
    rows.append(h('div', {class: 'row', style: 'display:flex;flex-wrap:wrap;gap:8px;align-items:center'}, ...children));
  }

  // Try a plan against the real gate.
  const actionSelect = h('select', {'aria-label': 'Action to try'});
  for (const c of CONNECTORS) for (const a of c.actions)
    actionSelect.append(h('option', {value: `${c.id}:${a.id}`,
      text: `${c.name}: ${a.summary} (${a.risk})`}));
  actionSelect.value = 'mail:send';
  const sourceSelect = h('select', {'aria-label': 'Command source'},
    h('option', {value: 'voice', text: 'By voice'}),
    h('option', {value: 'typed', text: 'Typed'}));
  const confirmBtn = h('button', {type: 'button', text: 'Confirm with a tap', hidden: true});
  confirmBtn.addEventListener('click', () => {
    if (!pending) return;
    const res = gw.confirm(pending.planId, pending.token, 'tap');
    verdict.textContent = res.ok
      ? 'Confirmed by tap. The host connector may now execute; receipt written.'
      : `Not confirmed: ${res.reason}`;
    pending = null;
    confirmBtn.hidden = true;
  });
  const tryBtn = h('button', {type: 'button', text: 'Check this plan'});
  tryBtn.addEventListener('click', () => {
    const [connectorId, actionId] = actionSelect.value.split(':');
    const source = sourceSelect.value as Source;
    const plan = gw.plan({connectorId, actionId, source, earsConfidence: 0.95});
    verdict.textContent = `Verdict: ${plan.verdict} — ${plan.reason}`;
    if (plan.verdict === 'confirm' && plan.confirmToken) {
      pending = {planId: plan.id, token: plan.confirmToken};
      confirmBtn.hidden = false;
    } else {
      pending = null;
      confirmBtn.hidden = true;
    }
  });
  const showBtn = h('button', {type: 'button', text: 'Show my grants'});
  showBtn.addEventListener('click', () => {
    preview.textContent = renderGatewayText(gw);
    preview.hidden = false;
  });

  status.textContent = 'Grants live on this device. Default ceiling is read-only; ' +
    'voice alone never sends or deletes.';
  return h('details', {class: 'panel connector-gateway-panel'},
    h('summary', {text: 'Connector gateway — grants and gates'}),
    h('p', {class: 'hint', text: 'One door to every app, with a grant per connector. ' +
      'Private work stays on this device unless you opt a hosted connector in. ' +
      'Send and delete always need a tap; a spoken yes never confirms.'}),
    status, rows,
    h('div', {class: 'row', style: 'display:flex;flex-wrap:wrap;gap:8px'}, actionSelect, sourceSelect, tryBtn, confirmBtn),
    verdict,
    h('div', {class: 'row'}, showBtn),
    preview);
}
