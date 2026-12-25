/**
 * Phone-brain benchmark screen — pure HTML-string renderer (no DOM),
 * so the same markup is unit-tested, screenshotted and mounted by the
 * host view. Shows the tier table, the measured receipt with verdict,
 * voice allocation and the local-API gate state. Original AnF code.
 */
import {
  DEFAULT_LOCAL_API, PHONE_TIERS, PROOF_RECEIPT, escalationAdvice, localApiBlockers,
  tierForRam, verdictFor, voiceAllocation,
  type BenchmarkReceipt, type LocalApiConfig,
} from '../../../shared/domain/phone-brain';

const esc = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

export function renderPhoneBrainPanel(receipt: BenchmarkReceipt, api: LocalApiConfig): string {
  const tier = tierForRam(receipt.device.ramGb);
  const voice = voiceAllocation(tier);
  const { verdict, reason } = verdictFor(receipt);
  const advice = escalationAdvice(receipt, tier);
  const blockers = localApiBlockers(api);
  const d = receipt.device;
  const m = receipt.model;
  const rows = PHONE_TIERS.map((t) => {
    const active = t.id === tier.id ? ' class="pb-active"' : '';
    return `<tr${active}><td>${t.minRamGb} GB+</td><td>${t.paramsB}B ${esc(t.quant)}</td>` +
      `<td>${t.contextTokens}</td><td>${t.threads}</td><td>Whisper ${t.whisper}</td><td>${t.tts}</td></tr>`;
  }).join('');
  return `<section class="pb-panel" aria-label="Phone brain benchmark">
  <h2>Phone brain</h2>
  <p class="pb-device">${esc(d.model)} · Android ${d.android} · ${d.ramGb} GB RAM · ${esc(d.soc)}</p>
  <div class="pb-receipt">
    <p><strong>${esc(m.name)} ${esc(m.quant)}</strong> · ctx ${m.contextTokens} · ${m.threads} threads · ${m.backend.toUpperCase()}</p>
    <p class="pb-metrics">${receipt.ppTokS !== undefined ? `<span>PP ${receipt.ppTokS} tok/s</span>` : ''}<span>TG ${receipt.tgTokS} tok/s</span><span>TTFT ${receipt.ttftMs} ms</span></p>
    <p class="pb-verdict pb-${verdict}">Verdict: ${verdict} — ${esc(reason)}</p>
    <p class="pb-source">Measured ${esc(receipt.measuredAt)} · ${esc(receipt.source)}</p>
  </div>
  <table class="pb-tiers"><thead><tr><th>RAM</th><th>Model</th><th>Ctx</th><th>Threads</th><th>STT</th><th>TTS</th></tr></thead>
  <tbody>${rows}</tbody></table>
  <p class="pb-voice">Voice on ${tier.id}: Whisper ${voice.whisper} (~${voice.whisperResidentMb} MB) + ` +
    `${voice.tts} (~${voice.ttsResidentMb} MB) + LLM (~${voice.llmResidentMb} MB) = ~${voice.totalResidentMb} MB resident. ${esc(voice.residency)}</p>
  <p class="pb-escalation">${esc(advice.detail)}</p>
  <p class="pb-api">Local API: ${api.enabled ? 'enabled' : 'off'} · ${esc(api.bind)}:${api.port}` +
    `${blockers.length ? ` · blocked: ${esc(blockers.join('; '))}` : ' · loopback + token OK'}</p>
</section>`;
}

/** Production mount: dashboard panel showing the latest known receipt. */
export function createPhoneBrainPanel(
  receipt: BenchmarkReceipt = PROOF_RECEIPT,
  api: LocalApiConfig = DEFAULT_LOCAL_API,
): HTMLElement {
  const host = document.createElement('div');
  host.className = 'workspace-panel phone-brain-host';
  host.innerHTML = renderPhoneBrainPanel(receipt, api);
  return host;
}
