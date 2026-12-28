import { h } from '../views/dom';
import { agentThreatGuard } from './agent-threat-runtime';

// Agent threat guards panel. Everything here reads or drives the same
// guard instance action dispatch enforces through: the risk map is
// computed from the real grants, proposals are the real pending ones,
// receipts are the monitor's hash chain, and the test buttons run real
// dispatch checks that leave real receipts. Nothing is a mock-up.
//
// Honest scope, in the panel itself: deterministic commands you speak
// yourself are you acting, not an agent. Model-chosen actions, the
// background agent, computer-use and connectors are the agents fenced
// here and by their existing gates.
export function createAgentThreatPanel() {
  const guard = agentThreatGuard;
  const verdict = h('p', { class: 'hint agent-threat-verdict', role: 'status' });
  const dynamic = h('div', { class: 'agent-threat-dynamic' });

  const renderDynamic = () => {
    const proposals = guard.pendingProposals();
    const receipts = guard.monitor.list().slice(-12).reverse();
    const alerts = guard.monitor.alerts().length;
    dynamic.replaceChildren(
      h('h4', { text: `Pending proposals (${proposals.length})` }),
      ...(proposals.length
        ? proposals.map((p) => {
          const approve = h('button', {
            type: 'button', text: p.status === 'approved' ? 'Approved — awaiting exact payload' : 'Approve exact payload',
            'aria-label': `Approve ${p.tool} requested by ${p.requester}`,
          });
          approve.disabled = p.status === 'approved';
          approve.addEventListener('click', () => {
            const res = guard.approve(p.id, 'user');
            verdict.textContent = res.ok
              ? `Approved one exact ${p.scope} payload from ${p.requester}. It runs only if that agent re-presents the identical payload before expiry, once.`
              : `Not approved: ${res.reason}`;
            renderDynamic();
          });
          return h('div', {
            class: 'row',
            style: 'display:flex;flex-wrap:wrap;gap:8px;align-items:center',
          },
          h('span', {
            text: `${p.requester} wants ${p.summary} · payload #${p.payloadHash.slice(0, 8)} · expires ${new Date(p.expiresAt).toLocaleTimeString()}`,
          }), approve);
        })
        : [h('p', { class: 'hint', text: 'None. Send, delete, spend and publish acts land here first.' })]),
      h('h4', { text: `Independent monitor (${guard.monitor.list().length} receipts, ${alerts} denials/alerts)` }),
      h('p', {
        class: 'hint',
        text: guard.monitor.loadTampered
          ? 'Stored receipts failed verification on load and were not trusted. The chain below started fresh and says so.'
          : 'Append-only and hash-chained. Agents cannot disable or clear it; attempts are receipted as alerts.',
      }),
      ...(receipts.length
        ? receipts.map((r) => h('p', {
          class: 'hint',
          style: 'overflow-wrap:anywhere',
          text: `#${r.seq} ${r.decision.toUpperCase()} ${r.agent} · ${r.tool} — ${r.reason} [${r.hash.slice(0, 8)}]`,
        }))
        : [h('p', { class: 'hint', text: 'No dispatch receipts yet this install.' })]),
    );
  };

  const map = guard.riskMap();
  const surfaceRows = map.surfaces.map((s) => h('div', {
    class: 'row',
    style: 'display:flex;flex-wrap:wrap;gap:6px;align-items:baseline',
  },
  h('strong', { text: `${s.label} (${s.tier})` }),
  h('span', { text: s.holders.length
    ? s.holders.map((holder) => `${holder.agent}: ${holder.scopes.join('/')}`).join(' · ')
    : 'no agent holds access' }),
  h('span', { class: 'hint', text: s.why })));

  const testBtn = (label: string, run: () => string) => {
    const btn = h('button', { type: 'button', text: label });
    btn.addEventListener('click', () => {
      verdict.textContent = run();
      renderDynamic();
    });
    return btn;
  };

  const buttons = h('div', {
    class: 'row',
    style: 'display:flex;flex-wrap:wrap;gap:8px',
  },
  testBtn('Test: background agent tries to send email', () => {
    const res = guard.authorize({
      agent: 'background-agent', tool: 'send_email', surface: 'email', scope: 'send',
      payload: { body: 'panel test' }, destination: 'external',
      knownTools: ['send_email', 'open_site'],
    });
    return res.ok ? 'Allowed — that would be a bug.' : `Refused (${res.code}): ${res.reason} Receipt #${res.receipt.seq}.`;
  }),
  testBtn('Test: trifecta in one task', () => {
    const res = guard.authorize({
      agent: 'computer-use', tool: 'open_site', surface: 'website-browser', scope: 'write',
      payload: { url: 'example.com' }, destination: 'external',
      task: { privateData: true, untrustedContent: true, externalCommunication: true },
      knownTools: ['send_email', 'open_site'],
    });
    return res.ok ? 'Allowed — that would be a bug.'
      : `Blocked (${res.code}): private data + untrusted content + external communication needs approval of the exact payload, or strip a leg. Receipt #${res.receipt.seq}; proposal is listed below.`;
  }),
  testBtn('Test: agent tries to disable the monitor', () => {
    const res = guard.monitor.disable('voice-desk');
    return `Refused: ${res.reason} The attempt itself is now an alert receipt below.`;
  }),
  testBtn('Verify monitor chain', () => {
    const res = guard.monitor.verify();
    return res.ok
      ? `Chain verified: ${guard.monitor.list().length} receipts, every hash links to the one before.`
      : `Chain BROKEN at receipt #${res.brokenAt}. Treat earlier receipts as evidence of tampering.`;
  }));

  renderDynamic();
  return h('details', { class: 'panel agent-threat-panel' },
    h('summary', { text: 'Agent threat guards — connected tools, scopes, approvals, monitor' }),
    h('p', {
      class: 'hint',
      text: 'One compromised tool can influence every connected tool, so each agent mode holds separate least-privilege scopes, '
        + 'send/delete/spend/publish need approval of the exact payload by someone other than the requester, sensitive payloads '
        + 'cannot leave without that approval, and an independent monitor receipts every grant, denial and approval. '
        + 'Commands you speak yourself are you acting; this fences the agents.',
    }),
    h('h4', { text: 'Connected-tools risk map (from the grant ceilings; a surface is reachable only where its own gate also grants it)' }),
    ...surfaceRows,
    h('h4', { text: 'Blast-radius paths' }),
    ...(map.blastRadius.length
      ? map.blastRadius.map((path) => h('p', { class: 'hint', style: 'overflow-wrap:anywhere', text: path }))
      : [h('p', { class: 'hint', text: 'No agent can both read sensitive data and write externally.' })]),
    h('p', {
      class: 'hint',
      text: map.trifectaCapable.length
        ? `Trifecta-capable across their grants: ${map.trifectaCapable.join(', ')}. A single task using all three legs is blocked at dispatch.`
        : 'No agent holds all three trifecta legs.',
    }),
    buttons,
    verdict,
    dynamic);
}
