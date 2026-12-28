import {h} from '../views/dom';
import {loadHiddenSongs, saveHiddenSongs, unhideSong} from '../../../shared/domain/hidden-songs';
import {advancePairing, pairingProgress, pairingSummary, type PairingState} from '../../../shared/domain/soft-pairing';
import {mineTranscript} from '../../../shared/domain/transcript-miner';
import {SecretBroker} from '../../../shared/domain/secret-broker';
import {classifyEndpoint, contextChip} from '../../../shared/domain/byom-honesty';
import {parseCallRows, summarizeCalls} from '../../../shared/domain/call-ledger';

// Stranded-idea tools, each labelled with what it really does:
// hidden-song list (real, same store the hub filters by), soft pairing
// guide (validates one field at a time; does not connect or store the
// code), transcript miner (local, suggest-only, Apply = copy), secret
// placeholder broker (memory-only secrets, approved host/header only),
// BYOM endpoint honesty (classifies, sends nothing), per-call ledger
// (local arithmetic, no energy claim).

function hiddenSection() {
  const listEl = h('ul', {});
  const status = h('p', {class: 'hint', role: 'status'});
  const render = () => {
    const list = loadHiddenSongs(localStorage);
    listEl.replaceChildren(...list.map((s) => h('li', {},
      `${s.title} — returns ${new Date(s.until).toLocaleDateString()} `,
      h('button', {type: 'button', text: 'Unhide now', onclick: () => {
        const ok = saveHiddenSongs(localStorage, unhideSong(loadHiddenSongs(localStorage), s.id));
        status.textContent = ok ? `Unhidden: ${s.title}. It is back in the library.` : 'Storage refused — still hidden.';
        render();
      }}))));
    if (!list.length) status.textContent = 'No songs hidden. Say “hide this song for a month” while one plays.';
  };
  render();
  return h('section', {},
    h('h3', {text: 'Hidden songs — real list, expires on its own'}),
    h('p', {class: 'hint', text: 'Hidden songs leave the Music Hub library and queue until their date, then return. Nothing is deleted.'}),
    listEl, status,
    h('button', {type: 'button', text: 'Refresh hidden list', onclick: render}));
}

function pairingSection() {
  let state: PairingState = {step: 'device', device: '', address: '', error: ''};
  const prompt = h('p', {class: 'hint'});
  const input = h('input', {'aria-label': 'Pairing step value', style: 'width:100%'});
  const bar = h('progress', {max: 1, value: 0, 'aria-label': 'Pairing progress'});
  const status = h('p', {class: 'hint', role: 'status'});
  const labels: Record<string, string> = {
    device: 'Step 1 of 3 — name the device (for example, Phone)',
    address: 'Step 2 of 3 — address shown by Start sharing',
    code: 'Step 3 of 3 — pairing code (masked, never stored here)',
    done: 'Ready — finish on the other device',
  };
  const render = () => {
    prompt.textContent = labels[state.step];
    bar.value = pairingProgress(state.step);
    input.type = state.step === 'code' ? 'password' : 'text';
    input.disabled = state.step === 'done';
    next.disabled = state.step === 'done';
    status.textContent = state.error ||
      (state.step === 'done' ? pairingSummary(state) : '');
  };
  const next = h('button', {type: 'button', text: 'Next', onclick: () => {
    state = advancePairing(state, input.value);
    input.value = ''; // code (and every field) cleared from the box
    render();
  }});
  const restart = h('button', {type: 'button', text: 'Start over', onclick: () => {
    state = {step: 'device', device: '', address: '', error: ''};
    input.value = ''; render();
  }});
  render();
  return h('section', {},
    h('h3', {text: 'Pair a device — one field at a time (guide, not the connection)'}),
    h('p', {class: 'hint', text: 'This checks each field and walks you through pairing. It does not connect anything and never stores the code; the real connect is Start sharing here + Android Settings → Connect to Windows.'}),
    bar, prompt, input, h('div', {class: 'row'}, next, restart), status);
}

function minerSection() {
  const input = h('textarea', {'aria-label': 'Transcript text to mine', rows: 5, maxlength: 200000,
    placeholder: 'Paste transcript lines or JSONL…', style: 'width:100%'});
  const file = h('input', {type: 'file', accept: '.txt,.jsonl,.md', 'aria-label': 'Pick a transcript file'});
  file.addEventListener('change', async () => {
    const f = file.files?.[0]; if (!f) return;
    if (f.size > 2000000) { status.textContent = 'File too large (2 MB cap) — paste the relevant part.'; return; }
    input.value = (await f.text()).slice(0, 200000);
    status.textContent = `Loaded ${f.name} locally. Nothing was uploaded.`;
  });
  const out = h('ul', {});
  const status = h('p', {class: 'hint', role: 'status'});
  const mine = h('button', {type: 'button', text: 'Mine repeats & corrections', onclick: () => {
    if (!input.value.trim()) { status.textContent = 'Paste or pick a transcript first.'; return; }
    const r = mineTranscript(input.value);
    status.textContent = `${r.lines} usable lines · ${r.proposals.length} proposals · ${r.redacted} secret-shaped value(s) redacted` +
      (r.truncated ? ' · input truncated at 200k chars' : '') +
      '. Suggest-only: Apply copies a proposal for you to use; nothing changes by itself.';
    out.replaceChildren(...r.proposals.map((p) => h('li', {},
      `${p.kind} ×${p.count}: “${p.text}” — ${p.proposal} `,
      h('button', {type: 'button', text: 'Apply (copy proposal)', onclick: async () => {
        try { await navigator.clipboard.writeText(`${p.proposal}\nEvidence: ${p.text} (×${p.count})`); status.textContent = 'Proposal copied — paste it where you want it applied.'; }
        catch { status.textContent = 'Copy blocked — select the proposal text by hand.'; }
      }}))));
    if (!r.proposals.length) out.replaceChildren(h('li', {text: 'No repeats (3+) or corrections found in that text.'}));
  }});
  return h('section', {},
    h('h3', {text: 'Transcript miner — local, suggest-only'}),
    h('p', {class: 'hint', text: 'Counts repeated lines and correction-shaped lines in text you supply. Runs here, redacts secret-shaped values, proposes skills/rules behind an Apply (copy) gate.'}),
    input, file, h('div', {class: 'row'}, mine), status, out);
}

function brokerSection() {
  const broker = new SecretBroker();
  const name = h('input', {'aria-label': 'Placeholder name', placeholder: 'name e.g. weather'});
  const host = h('input', {'aria-label': 'Approved host', placeholder: 'api.example.com'});
  const header = h('input', {'aria-label': 'Header name', placeholder: 'Authorization'});
  const secret = h('input', {type: 'password', 'aria-label': 'Secret value (memory only)', placeholder: 'secret — memory only'});
  const url = h('input', {'aria-label': 'Request URL', placeholder: 'https://api.example.com/…', style: 'width:100%'});
  const headerValue = h('input', {'aria-label': 'Header value with placeholder', placeholder: 'Bearer {{secret:weather}}', style: 'width:100%'});
  const status = h('p', {class: 'hint', role: 'status'});
  const auditEl = h('ul', {});
  const renderAudit = () => auditEl.replaceChildren(...broker.audit.slice(-8).map((a) =>
    h('li', {text: `${new Date(a.at).toLocaleTimeString()} ${a.name} → ${a.host}: ${a.ok ? 'ok' : 'refused/failed'} (${a.note})`})));
  const register = h('button', {type: 'button', text: 'Register placeholder', onclick: () => {
    const err = broker.register(name.value, host.value, header.value, secret.value);
    secret.value = '';
    status.textContent = err || `Registered {{secret:${name.value.trim().toLowerCase()}}} for ${host.value.trim()} (${header.value.trim()} header). Secret kept in memory only — gone when this view reloads.`;
  }});
  const preview = h('button', {type: 'button', text: 'Preview (redacted)', onclick: () => {
    const built = broker.build(url.value, headerValue.value);
    status.textContent = built.ok ? `Would send: GET ${built.preview}` : built.error;
    renderAudit();
  }});
  const send = h('button', {type: 'button', text: 'Send via broker', onclick: async () => {
    status.textContent = 'Sending…';
    const r = await broker.send(url.value, headerValue.value);
    status.textContent = (r.status ? `HTTP ${r.status}. ` : '') + r.text.slice(0, 600);
    renderAudit();
  }});
  return h('section', {},
    h('h3', {text: 'Secret-placeholder broker — placeholder in prompts, secret only in the approved header'}),
    h('p', {class: 'hint', text: 'Register a placeholder for one approved host + header. Substitution happens only there, over https/loopback; placeholder in URL/body is refused; replies and audit are redacted. Same-device limit: this keeps secrets out of prompts and logs, it is not a vault against local malware.'}),
    h('div', {class: 'row'}, name, host, header, secret, register),
    url, headerValue, h('div', {class: 'row'}, preview, send), status, auditEl);
}

function byomSection() {
  const url = h('input', {'aria-label': 'Model endpoint URL', placeholder: 'http://localhost:11434 or https://…', style: 'width:100%'});
  const text = h('textarea', {'aria-label': 'Prompt text for context estimate', rows: 2, placeholder: 'Optional prompt text for a context-size estimate…', style: 'width:100%'});
  const status = h('p', {class: 'hint', role: 'status'});
  const check = h('button', {type: 'button', text: 'Label this endpoint', onclick: () => {
    const r = classifyEndpoint(url.value);
    status.textContent = `${r.label}. ${r.warning}${text.value ? ' Context: ' + contextChip(text.value) + '.' : ''} Nothing was sent.`;
  }});
  return h('section', {},
    h('h3', {text: 'Bring-your-own-model endpoint — honest label first'}),
    h('p', {class: 'hint', text: 'Loopback stays on this device; LAN leaves the device; public sends prompts to that provider. Checked locally, nothing sent.'}),
    url, text, h('div', {class: 'row'}, check), status);
}

function ledgerSection() {
  const input = h('textarea', {'aria-label': 'Call rows JSONL or CSV', rows: 4, maxlength: 500000,
    placeholder: '{"model":"local-4b","tokens":1200,"latencyMs":900,"costUsd":0}', style: 'width:100%'});
  const status = h('p', {class: 'hint', role: 'status'});
  const out = h('ul', {});
  const runBtn = h('button', {type: 'button', text: 'Summarise calls', onclick: () => {
    const {rows, skipped} = parseCallRows(input.value);
    const s = summarizeCalls(rows, skipped);
    status.textContent = s.rows
      ? `${s.rows} calls · ${s.tokens.toLocaleString()} tokens · $${s.costUsd.toFixed(4)} · avg ${s.avgLatencyMs} ms · p95 ${s.p95LatencyMs} ms · ${s.skipped} skipped. Local arithmetic only; no energy figure is claimed.`
      : `No usable rows (${s.skipped} skipped). Use JSON lines or CSV: model,tokens,latencyMs,costUsd.`;
    out.replaceChildren(...s.byModel.map((m) => h('li', {text: `${m.model}: ${m.rows} calls, ${m.tokens.toLocaleString()} tokens, $${m.costUsd.toFixed(4)}`})));
  }});
  return h('section', {},
    h('h3', {text: 'Per-call cost & latency — local ledger'}),
    input, h('div', {class: 'row'}, runBtn), status, out);
}

export function createStrandedToolsPanel() {
  return h('details', {class: 'stranded-tools-panel'},
    h('summary', {text: 'STRANDED TOOLS — hidden songs, pairing, miner, broker, endpoint, calls'}),
    hiddenSection(), pairingSection(), minerSection(), brokerSection(), byomSection(), ledgerSection());
}
