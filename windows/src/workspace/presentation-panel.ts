import {h} from '../views/dom';
import {Bridge, IS_TAURI} from '../core/bridge';
import {
  addSlide, applyCommand, audienceText, currentSlide, emptyDeck, removeCurrentSlide,
  sanitizeDeck, type DeckState,
} from '../../../shared/domain/presentation';
import {
  analyzeLink, hygieneSummary, stripInvisible,
} from '../../../shared/domain/link-guard';

// Presentation & link safety desk.
// - Voice presentation: reference / next / back / translation commands
//   drive a deck of the user's own text pairs. Operator surface (this
//   panel) and audience surface (the framed box) are separate; the
//   audience box shows only the chosen language(s), never controls.
//   Speech recognition is used only when the platform provides it and
//   the user taps Listen; typed commands always work. Mishearing
//   fails safe: nothing moves, the reason is named.
// - Link guard: mechanical homograph check before opening a pasted
//   link. Nothing is fetched to check it.
// - Paste hygiene: strip invisible characters, count shown. Hygiene
//   only — no detector-evasion rewriting, no AI-likelihood score.
export function createPresentationPanel(notify?: (text: string) => void) {
  const KEY = 'anf_presentation_v1';
  let deck: DeckState = emptyDeck();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) deck = sanitizeDeck(JSON.parse(raw));
  } catch { /* start empty; persist() names failures */ }

  const status = h('p', {class: 'hint', role: 'status'});
  const persist = (): boolean => {
    try {
      const raw = JSON.stringify(deck);
      localStorage.setItem(KEY, raw);
      if (localStorage.getItem(KEY) !== raw) throw new Error('readback');
      return true;
    } catch {
      status.textContent = 'Save NOT confirmed on this device (storage full or blocked). ' +
        'Slides are still shown here.';
      return false;
    }
  };
  const btn = (label: string, fn: () => void) => {
    const b = h('button', {type: 'button', text: label,
      style: 'min-height:48px;min-width:48px'});
    b.addEventListener('click', fn);
    return b;
  };
  const text = (label: string, placeholder: string) => {
    const input = h('input', {type: 'text', 'aria-label': label, placeholder,
      style: 'min-height:48px;width:100%'});
    return {input, el: h('label', {}, `${label} `, input)};
  };
  const area = (label: string, placeholder: string) => {
    const input = h('textarea', {'aria-label': label, placeholder, rows: 2,
      style: 'width:100%;min-height:48px'});
    return {input, el: h('label', {}, `${label} `, input)};
  };

  // --- Deck -------------------------------------------------------------
  const refIn = text('Slide reference', 'e.g. Genesis 1:2');
  const enIn = area('English text', 'English text for this slide');
  const esIn = area('Spanish text', 'Texto en español para esta diapositiva');
  const varName = text('Translation name (optional)', 'e.g. KJV');
  const varText = area('Translation text (optional)', 'That translation\'s text for this slide');

  const operatorView = h('div', {'aria-label': 'Operator surface'});
  const audienceView = h('div', {'aria-label': 'Audience surface',
    style: 'border:2px solid currentColor;border-radius:12px;padding:16px;text-align:center'});
  const commandIn = text('Voice command (or type it)',
    'Genesis 1 verse 2 · next verse · go back · give me the KJV translation · Spanish · bilingual');

  const refresh = () => {
    const slide = currentSlide(deck);
    operatorView.replaceChildren(
      h('p', {class: 'hint', text: deck.slides.length
        ? `Operator: slide ${deck.index + 1}/${deck.slides.length} — ${slide?.reference}` +
          (deck.variant ? ` · translation ${deck.variant}` : '') +
          ` · audience ${deck.audience}. Deck: ${deck.slides.map((s) => s.reference).join(' · ')}`
        : 'Operator: no slides yet. Add one below — your own text pairs, nothing bundled.'}),
    );
    const aud = audienceText(deck);
    audienceView.replaceChildren(
      h('p', {class: 'hint', text: 'Audience screen'}),
      h('h3', {text: aud.reference || '—'}),
      ...aud.lines.map((l) => h('p', {text: l, style: 'font-size:1.25em'})),
    );
  };
  const runCommand = (spoken: string) => {
    const r = applyCommand(deck, spoken);
    deck = r.state;
    const saved = persist(); refresh();
    status.textContent = saved ? r.message
      : `${r.message} BUT save NOT confirmed on this device — deck position exists only in memory.`;
    if (r.moved) notify?.(r.message);
  };

  // On-device recognition only: server-backed recognition would send
  // microphone audio to an unconfigured service. Verify an installed
  // local recognizer and require processLocally, else typed commands.
  type Recognition = {
    lang: string; interimResults: boolean; processLocally?: boolean;
    start(): void; abort(): void;
    onresult: ((e: {results: ArrayLike<ArrayLike<{transcript: string}>>}) => void) | null;
    onerror: ((e: {error?: string}) => void) | null;
    onend: (() => void) | null;
  };
  type RecognitionCtor = {
    new (): Recognition;
    available?: (options: {langs: string[]; processLocally: true}) => Promise<string>;
  };
  const speech = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  const RecognitionCtor = speech.SpeechRecognition ?? speech.webkitSpeechRecognition;
  let listening = false;
  const listenBtn = btn('Listen for command (on-device only)', () => {
    if (listening) return;
    const unavailable = () => {
      listening = false;
      listenBtn.textContent = 'Listen for command (on-device only)';
      status.textContent = 'On-device voice input is unavailable here, so no microphone ' +
        'was opened and nothing was sent anywhere. Type the command instead.';
      commandIn.input.focus();
    };
    void (async () => {
      try {
        if (!RecognitionCtor?.available ||
            await RecognitionCtor.available({langs: ['en-US'], processLocally: true}) !== 'available') {
          unavailable(); return;
        }
        const rec = new RecognitionCtor();
        rec.lang = 'en-US';
        rec.interimResults = false;
        if (!('processLocally' in rec)) { unavailable(); return; }
        rec.processLocally = true;
        if (rec.processLocally !== true || typeof rec.abort !== 'function') {
          unavailable(); return;
        }
        listening = true;
        listenBtn.textContent = 'Listening on this device… speak the command';
        rec.onresult = (e) => {
          const heard = e.results[0]?.[0]?.transcript ?? '';
          commandIn.input.value = heard;
          runCommand(heard);
        };
        rec.onerror = () => {
          status.textContent = 'On-device voice input failed. Nothing moved; type the command instead.';
        };
        rec.onend = () => {
          listening = false;
          listenBtn.textContent = 'Listen for command (on-device only)';
        };
        rec.start();
      } catch { unavailable(); }
    })();
  });

  // --- Link guard ---------------------------------------------------------
  const linkIn = text('Link to check', 'Paste a link — checked locally, nothing fetched');
  const linkView = h('div', {'aria-label': 'Link verdict'});
  let lastVerdict: ReturnType<typeof analyzeLink> | null = null;
  const checkLink = () => {
    lastVerdict = analyzeLink(linkIn.input.value);
    const v = lastVerdict;
    linkView.replaceChildren(
      h('p', {class: 'hint', text: v.level === 'invalid'
        ? `Not a usable link. ${v.reasons.join(' ')}`
        : v.level === 'warn'
          ? `Warning — do not open yet. Host: ${v.host}. ${v.reasons.join(' ')}`
          : `No lookalike signals. Host: ${v.host}. ${v.reasons.join(' ')}`}),
    );
    status.textContent = v.level === 'warn'
      ? 'Homograph guard: lookalike signals found. Opening needs your explicit confirm below.'
      : v.level === 'safe' ? 'Link checked locally: no lookalike signals.'
      : 'Link could not be checked.';
    return v;
  };

  // --- Paste hygiene ------------------------------------------------------
  const pasteIn = area('Text to clean', 'Paste text — invisible characters are stripped and counted');
  const pasteOut = area('Cleaned text', 'Cleaned text appears here; visible text unchanged');
  pasteOut.input.readOnly = true;
  const hygieneView = h('p', {class: 'hint', 'aria-label': 'Paste hygiene result'});

  const panel = h('details', {class: 'presentation-panel'},
    h('summary', {text: 'Presentation & link safety — voice deck, homograph guard, paste hygiene'}),
    h('p', {class: 'hint', text:
      'Local only. Commands: a reference, "next", "back", a translation ' +
      'name, "Spanish", "bilingual". A misheard command moves nothing. ' +
      'The audience box never shows operator controls.'}),
    operatorView,
    audienceView,
    commandIn.el,
    h('div', {class: 'row'},
      btn('Run command', () => runCommand(commandIn.input.value)),
      listenBtn,
      btn('Next', () => runCommand('next')),
      btn('Back', () => runCommand('back'))),
    h('h4', {text: 'Add a slide (your own text)'}),
    refIn.el, enIn.el, esIn.el, varName.el, varText.el,
    btn('Add slide', () => {
      const r = addSlide(deck, refIn.input.value, enIn.input.value,
        esIn.input.value, varName.input.value, varText.input.value);
      if (r.error) { status.textContent = r.error; return; }
      deck = r.state;
      const saved = persist(); refresh();
      status.textContent = saved
        ? `Slide added: ${refIn.input.value.trim()} (${deck.slides.length} in deck).`
        : 'Slide added in memory BUT save NOT confirmed on this device (storage full or blocked).';
      refIn.input.value = ''; enIn.input.value = ''; esIn.input.value = '';
      varName.input.value = ''; varText.input.value = '';
    }),
    btn('Remove current slide', () => {
      const slide = currentSlide(deck);
      if (!slide) { status.textContent = 'No slide to remove.'; return; }
      if (!window.confirm(`Remove slide "${slide.reference}" from the deck?`)) {
        status.textContent = 'Not removed.';
        return;
      }
      deck = removeCurrentSlide(deck).state;
      const saved = persist(); refresh();
      status.textContent = saved
        ? `Removed "${slide.reference}" (${deck.slides.length} in deck).`
        : `Removed "${slide.reference}" in memory BUT save NOT confirmed on this device.`;
    }),
    h('h4', {text: 'Link homograph guard'}),
    linkIn.el,
    h('div', {class: 'row'},
      btn('Check link', () => { checkLink(); }),
      btn('Open link', () => {
        const v = checkLink();
        if (v.level === 'invalid') return;
        if (v.level === 'warn' &&
            !window.confirm(`Lookalike warning for ${v.host}:\n${v.reasons.join('\n')}\n\nOpen anyway?`)) {
          status.textContent = 'Not opened. The warning stands.';
          return;
        }
        if (IS_TAURI) {
          void Bridge.openUrl(v.url)
            .then(() => { status.textContent = `Opening ${v.host} in the browser.`; })
            .catch(() => { status.textContent = `Could not open ${v.host} from here — copy the link and open it manually.`; });
        } else if (window.open(v.url, '_blank', 'noopener,noreferrer')) {
          status.textContent = `Opening ${v.host} in the browser.`;
        } else {
          status.textContent = `Opening ${v.host} was blocked — copy the link and open it manually.`;
        }
      })),
    linkView,
    h('h4', {text: 'Paste hygiene'}),
    h('p', {class: 'hint', text:
      'Strips zero-width, bidi-override, control and tag characters and ' +
      'counts them. Hygiene only — this does not rewrite text to evade ' +
      'detectors and gives no AI-likelihood score. Emoji sequences may ' +
      'split apart and scripts that use joiner characters may render ' +
      'differently after cleaning.'}),
    pasteIn.el, pasteOut.el,
    h('div', {class: 'row'},
      btn('Strip invisible characters', () => {
        const r = stripInvisible(pasteIn.input.value);
        pasteOut.input.value = r.text;
        hygieneView.textContent = hygieneSummary(r);
        status.textContent = hygieneSummary(r);
      }),
      btn('Copy cleaned text', () => {
        if (!pasteOut.input.value) {
          status.textContent = 'Nothing cleaned yet — strip first.';
          return;
        }
        if (!navigator.clipboard?.writeText) {
          status.textContent = 'Copy unavailable here — select the cleaned text and copy it.';
          pasteOut.input.focus(); pasteOut.input.select();
          return;
        }
        void navigator.clipboard.writeText(pasteOut.input.value)
          .then(() => { status.textContent = 'Cleaned text copied.'; })
          .catch(() => {
            status.textContent = 'Copy failed — select the cleaned text and copy it.';
            pasteOut.input.focus(); pasteOut.input.select();
          });
      })),
    hygieneView,
    status,
  );
  refresh();
  return panel;
}
