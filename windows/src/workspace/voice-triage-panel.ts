import {h} from '../views/dom';
import {
  VoiceTriageSession, syntheticInbox, type ReplyDraft,
} from './voice-triage';

// Voice inbox triage panel. Functioning loop on a labelled synthetic
// practice inbox: ranked list with one-line why, dictated intent -> draft
// -> spoken readback (speechSynthesis where available) -> the send path
// opens only on the spoken confirm phrase typed/heard here. School mail
// stays draft-only for copy-paste. No live mailbox is connected in this
// slice, so the injected sender records a local receipt only and nothing
// leaves the device — stated in the panel, not dressed up as real mail.
export function createVoiceTriagePanel() {
  const sentLocally: ReplyDraft[] = [];
  const session = new VoiceTriageSession(syntheticInbox(Date.now()), (d) => {
    sentLocally.push(d);
  });

  const status = h('p', {class: 'hint', 'aria-live': 'polite',
    text: 'Practice inbox (synthetic, 10 messages). No live mailbox connected; nothing leaves this device.'});
  const summaryOut = h('p', {'aria-live': 'polite', text: session.summary()});
  const readbackOut = h('pre', {'aria-live': 'polite',
    style: 'white-space:pre-wrap;overflow-wrap:anywhere',
    text: 'Pick a message, dictate an intent, and the draft is read back here.'});
  const receiptOut = h('pre', {'aria-live': 'polite',
    style: 'white-space:pre-wrap;overflow-wrap:anywhere'});

  const speak = (text: string) => {
    try {
      const synth = (globalThis as {speechSynthesis?: SpeechSynthesis}).speechSynthesis;
      if (synth) { synth.cancel(); synth.speak(new SpeechSynthesisUtterance(text)); }
    } catch { /* readback text above is the fallback */ }
  };

  const list = h('ol', {'aria-label': 'Ranked inbox'});
  for (const r of session.ranked) {
    const intent = h('input', {type: 'text',
      placeholder: 'Dictate intent, e.g. tell them two days',
      'aria-label': `Reply intent for ${r.message.fromName}`,
      style: 'min-height:48px;width:100%'});
    const draftBtn = h('button', {type: 'button', text: 'Draft reply',
      style: 'min-height:48px;min-width:48px'});
    draftBtn.addEventListener('click', () => {
      try {
        const draft = session.dictateIntent(r.message.id, intent.value);
        readbackOut.textContent =
          `${draft.readback}\n\n${draft.subject}\n${draft.body}`;
        status.textContent = draft.school
          ? 'School mail: draft only, copy-paste it. Confirm will not send.'
          : 'Draft ready. Say or type "send it" (or "yes, send it") to send, "cancel" to drop.';
        speak(draft.readback);
      } catch (e) {
        status.textContent = String(e).replace(/^Error: /, '');
      }
    });
    list.append(h('li', {},
      h('strong', {text: r.message.fromName}),
      ` — ${r.message.subject} · ${r.why}` +
        (r.queueToScreen ? ' · long, queued to screen' : '') +
        (r.school ? ' · school, draft only' : ''),
      h('div', {class: 'row'}, intent, draftBtn)));
  }

  const hearInput = h('input', {type: 'text',
    placeholder: 'Heard phrase, e.g. send it',
    'aria-label': 'Spoken confirm phrase',
    style: 'min-height:48px;width:100%'});
  const hearBtn = h('button', {type: 'button', text: 'Hear phrase',
    style: 'min-height:48px;min-width:48px'});
  const hear = async (phrase: string) => {
    const result = await session.hear(phrase);
    status.textContent = result.spoken;
    speak(result.spoken);
    if (result.kind === 'sent' || result.kind === 'draft-only') {
      receiptOut.textContent =
        `Receipt: ${result.receipt.draftOnly ? 'draft only' : 'sent'} to ` +
        `${result.receipt.toName} <${result.receipt.toAddress}> at ${result.receipt.at}\n` +
        session.receipts.map((x) =>
          `- ${x.draftOnly ? 'draft' : 'sent'} ${x.toAddress} ${x.at}`).join('\n');
    }
  };
  hearBtn.addEventListener('click', () => { void hear(hearInput.value); });

  const micBtn = h('button', {type: 'button', text: '🎙 Speak confirm',
    style: 'min-height:48px;min-width:48px'});
  micBtn.addEventListener('click', () => { void listenLocally(); });

  // Local-only mic guard: browser SpeechRecognition normally streams audio
  // to a cloud service. AnF only listens when on-device recognition is
  // provably available (processLocally); otherwise it refuses honestly and
  // the typed phrase remains the route. Audio never leaves the device.
  async function listenLocally() {
    const Ctor = (globalThis as Record<string, unknown>).SpeechRecognition
      ?? (globalThis as Record<string, unknown>).webkitSpeechRecognition;
    if (typeof Ctor !== 'function') {
      status.textContent =
        'Speech recognition is not available here — type the phrase instead. Ears UNVERIFIED on device.';
      return;
    }
    type Rec = {
      lang: string; processLocally?: boolean;
      onresult: ((e: {results: ArrayLike<ArrayLike<{transcript: string}>>}) => void) | null;
      onerror: (() => void) | null;
      start(): void;
    };
    const rec = new (Ctor as new () => Rec)();
    if (!('processLocally' in rec)) {
      status.textContent =
        'This browser would send mic audio to a cloud service, so AnF will not listen here. Type the phrase instead.';
      return;
    }
    rec.processLocally = true;
    const available = (Ctor as {available?: (o: object) => Promise<string>}).available;
    if (typeof available === 'function') {
      let state = 'unavailable';
      try {
        state = await available({langs: ['en-US'], processLocally: true});
      } catch { state = 'unavailable'; }
      if (state !== 'available') {
        status.textContent =
          `On-device speech recognition is ${state} here, so AnF will not listen (no cloud fallback). Type the phrase instead.`;
        return;
      }
    }
    rec.lang = 'en-US';
    rec.onresult = (e) => { void hear(e.results[0][0].transcript); };
    rec.onerror = () => {
      status.textContent = 'Could not hear that — type the phrase instead.';
    };
    rec.start();
    status.textContent = 'Listening on-device… say "send it" or "cancel".';
  }

  const copyBtn = h('button', {type: 'button', text: 'Copy draft',
    style: 'min-height:48px;min-width:48px'});
  copyBtn.addEventListener('click', () => {
    const draft = session.copyableDraft;
    if (!draft) { status.textContent = 'No draft to copy yet.'; return; }
    const text = `${draft.subject}\n\n${draft.body}`;
    const clip = (globalThis as {navigator?: Navigator}).navigator?.clipboard;
    if (clip) void clip.writeText(text).then(
      () => { status.textContent = 'Draft copied for paste.'; },
      () => { status.textContent = 'Copy failed — select the draft text above.'; });
    else status.textContent = 'Clipboard unavailable — select the draft text above.';
  });

  const readBtn = h('button', {type: 'button', text: '🔊 Read ranked list',
    style: 'min-height:48px;min-width:48px'});
  readBtn.addEventListener('click', () => {
    summaryOut.textContent = session.summary();
    speak(session.summary());
  });

  return h('section', {class: 'workspace-panel', 'aria-label': 'Voice inbox triage'},
    h('h3', {text: 'Voice inbox triage'}),
    h('p', {class: 'hint', text:
      'Ranked by deadline, reply-waiting and recency. Dictate intent, hear the draft back, send only on "send it" (or "yes, send it"). School mail is draft-only, never sent.'}),
    status, summaryOut,
    h('div', {class: 'row'}, readBtn, copyBtn),
    list, readbackOut,
    h('div', {class: 'row'}, hearInput, hearBtn, micBtn),
    receiptOut);
}
