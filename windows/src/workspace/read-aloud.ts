/**
 * Writing-view read-aloud: one draft, one utterance, honest status.
 * The status only claims "Reading aloud" after the voice actually starts;
 * a voice that never starts, errors, or is missing is reported instead of
 * claimed, and a failed start never rejects unhandled from the button.
 */

export interface ReadAloudRequest {
  text: string;
  /** Index into synth.getVoices() as a string; '' for the default voice. */
  voiceIndex?: string;
  synth: SpeechSynthesis | null | undefined;
  onStatus: (message: string) => void;
  /** ms to wait for the voice to start before reporting failure. Default 5000. */
  startTimeoutMs?: number;
}

export function readAloudDraft(req: ReadAloudRequest): void {
  const text = req.text.trim();
  if (!text) { req.onStatus('Write or generate text first.'); return; }
  const synth = req.synth;
  if (!synth) { req.onStatus('Windows read-aloud voices are unavailable in this WebView.'); return; }
  synth.cancel();
  const voice = req.voiceIndex ? synth.getVoices()[Number(req.voiceIndex)] : undefined;
  const utterance = new SpeechSynthesisUtterance(text);
  if (voice) utterance.voice = voice;
  utterance.rate = 0.96;
  utterance.pitch = 1;
  let settled = false;
  const timer = setTimeout(() => {
    if (settled) return;
    settled = true;
    try { synth.cancel(); } catch { /* already gone */ }
    req.onStatus('Read-aloud did not start. Check installed voices.');
  }, req.startTimeoutMs ?? 5000);
  utterance.onstart = () => { if (settled) return; clearTimeout(timer); req.onStatus('Reading aloud with the selected Windows voice. Punctuation is preserved.'); };
  utterance.onend = () => { if (settled) return; settled = true; clearTimeout(timer); req.onStatus('Finished reading aloud.'); };
  utterance.onerror = () => { if (settled) return; settled = true; clearTimeout(timer); req.onStatus('Read-aloud failed. Check installed voices.'); };
  synth.speak(utterance);
}
