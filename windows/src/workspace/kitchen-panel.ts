import {h} from '../views/dom';
import {
  KitchenRunner, STARTER_RECIPE, STORAGE_TRUTH, formatTimer, parseKitchenCommand,
  parseRecipe, safetyTempsFor, scaleForServings, scaleIngredient,
} from './kitchen-runner';

// Kitchen Runner panel: paste a recipe (your notes, or text from a video
// you watched), get an honest ingredient count + claim checks, then cook
// one big step at a time with timers. Local only — nothing fetched/sent.
// Progress persists on this device so a reload mid-cook resumes.
const KEY = 'anf-kitchen-runner-v1';
const LOCAL_VOICE_UNAVAILABLE = 'On-device read aloud is unavailable. Read the step on screen.';
const LOCAL_RECOGNITION_UNAVAILABLE = 'On-device voice input is unavailable. Type next/back/repeat/timer instead.';

type LocalRecognition = {
  lang: string;
  processLocally?: boolean;
  onresult: ((e: {results: {0: {0: {transcript: string}}}}) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  abort: () => void;
};
type LocalRecognitionConstructor = {
  new (): LocalRecognition;
  available?: (options: {langs: string[]; processLocally: true}) => Promise<string>;
};

export function createKitchenPanel(
  capture?: (md: string) => Promise<void>,
  notify?: (text: string) => void,
) {
  const paste = h('textarea', {'aria-label': 'Paste recipe text', rows: 7, maxlength: 20000,
    style: 'width:100%', placeholder: 'Paste a recipe: title, Ingredients list, Steps. Or start with the starter below.'});
  const status = h('p', {class: 'hint', role: 'status'});
  const body = h('div', {class: 'kitchen-body'});
  let runner: KitchenRunner | null = null;
  let factor = 1;
  let timerLeft: number | null = null;
  let timerId: ReturnType<typeof setInterval> | null = null;
  let recognition: LocalRecognition | null = null;
  let voiceEpoch = 0;
  const stopRecognition = () => {
    ++voiceEpoch;
    const rec = recognition;
    recognition = null;
    if (rec) {
      rec.onresult = rec.onerror = rec.onend = null;
      try { rec.abort(); } catch { /* already ended */ }
    }
  };
  let panel: HTMLDetailsElement;
  const readLocal = (text: string) => {
    try {
      const synth = window.speechSynthesis;
      const voice = synth.getVoices().find((v) => v.localService === true && /^en(?:-|$)/i.test(v.lang));
      if (voice) {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.voice = voice;
        // Do not leave selection to the platform's possibly remote default.
        if (utterance.voice?.localService === true) {
          const epoch = voiceEpoch;
          utterance.onerror = () => {
            if (epoch === voiceEpoch && panel.open && body.isConnected) status.textContent = LOCAL_VOICE_UNAVAILABLE;
          };
          synth.cancel(); synth.speak(utterance);
          return;
        }
      }
    } catch { /* absent or unavailable local speech */ }
    status.textContent = LOCAL_VOICE_UNAVAILABLE;
  };

  const persist = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify({
        text: paste.value, step: runner?.step ?? 0,
        done: [...(runner?.done ?? [])], checked: [...(runner?.checked ?? [])], factor,
      }));
    } catch { /* storage blocked: cooking continues, resume just will not */ }
  };
  const stopTimer = () => { if (timerId) clearInterval(timerId); timerId = null; };

  function render() {
    stopRecognition();
    stopTimer(); timerLeft = null;
    body.replaceChildren();
    if (!runner || runner.total === 0) {
      status.textContent = 'Paste a recipe and press Load, or use the starter. Ingredient count includes salt and vanilla; claim checks run on the pasted words.';
      return;
    }
    const r = runner.recipe;
    status.textContent = `${r.title} · ${runner.progress()} · scale ×${factor}`;
    const claims = h('div', {class: 'kitchen-claims'},
      ...r.claims.map((c) => h('p', {class: 'hint', text: `⚑ ${c.kind}: ${c.verdict} — ${c.detail}`})));
    const ings = h('div', {class: 'kitchen-ings'},
      h('h4', {text: `Ingredients (${r.ingredients.length}, counted honestly)`}),
      ...r.ingredients.map((ing, i) => {
        const box = h('input', {type: 'checkbox', 'aria-label': `Ready: ${ing.name}`});
        box.checked = runner!.checked.has(i);
        box.addEventListener('change', () => { runner!.toggleIngredient(i); persist(); status.textContent = `${r.title} · ${runner!.progress()} · scale ×${factor}`; });
        return h('label', {style: 'display:block;padding:6px 0;font-size:1.05em'}, box,
          ` ${scaleIngredient(ing, factor)}`);
      }));
    const cur = runner.current!;
    const timerLabel = h('span', {class: 'kitchen-timer', 'aria-live': 'polite',
      text: cur.timerSeconds ? `Timer: ${formatTimer(cur.timerSeconds)}${cur.timerMaxSeconds ? '–' + formatTimer(cur.timerMaxSeconds) + ' (check at the first)' : ''}${cur.timersSeconds.length > 1 ? ' · also ' + cur.timersSeconds.slice(1).map(formatTimer).join(', ') : ''}` : 'No timer in this step'});
    const timerBtn = h('button', {type: 'button', text: 'Start timer', disabled: !cur.timerSeconds});
    timerBtn.addEventListener('click', () => {
      if (timerId) { stopTimer(); timerBtn.textContent = 'Resume timer'; return; }
      timerLeft = timerLeft ?? cur.timerSeconds;
      timerBtn.textContent = 'Pause timer';
      timerId = setInterval(() => {
        timerLeft = Math.max(0, (timerLeft ?? 0) - 1);
        timerLabel.textContent = `Timer: ${formatTimer(timerLeft)}`;
        if (timerLeft === 0) { stopTimer(); timerBtn.textContent = 'Timer done'; notify?.('Kitchen timer done'); }
      }, 1000);
    });
    const big = (text: string, fn: () => void) => {
      const b = h('button', {type: 'button', text, style: 'font-size:1.25em;padding:14px 22px;min-height:56px'});
      b.addEventListener('click', fn); return b;
    };
    const stepCard = h('div', {class: 'kitchen-step'},
      h('p', {class: 'eyebrow', text: `STEP ${runner.step + 1} OF ${runner.total}${cur.parallel ? ' · DO THIS WHILE THE OTHER THING COOKS' : ''}`}),
      h('p', {style: 'font-size:1.6em;line-height:1.35', text: cur.text}),
      cur.cue ? h('p', {class: 'hint', text: `Done when: ${cur.cue}`}) : null,
      h('div', {class: 'row'}, timerLabel, timerBtn),
      h('div', {class: 'row'},
        big('← Back', () => { runner!.back(); persist(); render(); }),
        big(runner.finished ? 'Finished ✓' : 'Done — next →', () => { runner!.next(); persist(); render(); }),
        big('Read aloud', () => readLocal(cur.text))));
    const servingsInput = h('input', {'aria-label': 'Servings wanted', type: 'number',
      min: 1, placeholder: r.servings ? `Serves ${r.servings} → ?` : 'Servings (not stated)'});
    const servingsBtn = h('button', {type: 'button', text: 'Scale to servings'});
    servingsBtn.addEventListener('click', () => {
      if (!r.servings) { status.textContent = 'This recipe does not state servings, so use ×½/×1/×2.'; return; }
      factor = scaleForServings(r, Number(servingsInput.value));
      persist(); render();
    });
    const scaleRow = h('div', {class: 'row'},
      servingsInput, servingsBtn,
      ...[0.5, 1, 2, 3].map((f) => {
        const b = h('button', {type: 'button', text: `×${f}`});
        b.addEventListener('click', () => { factor = f; persist(); render(); });
        return b;
      }),
      (() => { const b = h('button', {type: 'button', text: 'Save recipe + grocery list to today’s log'});
        b.addEventListener('click', () => {
          const md = `${runner!.receipt(factor)}\n\nStill to get:\n${runner!.groceryList(factor)}`;
          if (capture) void capture(md).then(() => notify?.('Recipe saved to today’s log')).catch((e) => notify?.(String(e)));
          else notify?.('Saving is not wired in this view');
        }); return b; })());
    const temps = safetyTempsFor(r.steps.map((x) => x.text).join(' '), r.ingredients);
    const safety = h('div', {class: 'kitchen-safety'},
      ...(temps.length ? [h('h4', {text: 'Safety temperatures (USDA/FDA)'}),
        ...temps.map((t) => h('p', {class: 'hint',
          text: `${t.food}: ${t.fahrenheit}°F (${t.celsius}°C). ${t.note}`})),
        h('p', {class: 'hint', text: STORAGE_TRUTH})] : []));
    const cmdInput = h('input', {'aria-label': 'Kitchen command: next, back, repeat, timer',
      placeholder: 'Type: next · back · repeat · timer', style: 'flex:1'});
    const runCommand = (raw: string) => {
      const cmd = parseKitchenCommand(raw);
      if (cmd === 'next') { runner!.next(); persist(); render(); }
      else if (cmd === 'back') { runner!.back(); persist(); render(); }
      else if (cmd === 'repeat' || cmd === 'read') readLocal(cur.text);
      else if (cmd === 'timer') { timerBtn.click(); }
      else status.textContent = 'Not a kitchen command. Try: next, back, repeat, timer.';
    };
    cmdInput.addEventListener('keydown', (e) => {
      if ((e as KeyboardEvent).key === 'Enter') runCommand(cmdInput.value);
    });
    const voiceBtn = h('button', {type: 'button', text: '🎙 On-device voice step'});
    voiceBtn.addEventListener('click', () => {
      stopRecognition();
      const request = voiceEpoch;
      const current = () => request === voiceEpoch && panel.open && body.isConnected;
      const unavailable = () => {
        if (current()) {
          stopRecognition();
          status.textContent = LOCAL_RECOGNITION_UNAVAILABLE;
        }
      };
      const speech = window as unknown as {
        SpeechRecognition?: LocalRecognitionConstructor;
        webkitSpeechRecognition?: LocalRecognitionConstructor;
      };
      const Rec = speech.SpeechRecognition ?? speech.webkitSpeechRecognition;
      status.textContent = 'Checking for an installed on-device voice recognizer…';
      void (async () => {
        try {
          // Query local availability only; never download a pack or fall back
          // to server-based recognition.
          if (!Rec?.available || await Rec.available({langs: ['en-US'], processLocally: true}) !== 'available') {
            unavailable(); return;
          }
          if (!current()) return;
          const rec = new Rec();
          rec.lang = 'en-US';
          if (!('processLocally' in rec)) { unavailable(); return; }
          rec.processLocally = true;
          if (rec.processLocally !== true || typeof rec.abort !== 'function') { unavailable(); return; }
          recognition = rec;
          rec.onresult = (e) => {
            if (!current()) return;
            stopRecognition();
            status.textContent = 'On-device voice step received.';
            runCommand(e.results[0][0].transcript);
          };
          rec.onerror = unavailable;
          rec.onend = unavailable;
          status.textContent = 'Listening on this device… say next, back, repeat or timer.';
          rec.start();
        } catch { unavailable(); }
      })();
    });
    const cmdRow = h('div', {class: 'row'}, cmdInput, voiceBtn);
    body.append(claims, ings, stepCard, cmdRow, safety, scaleRow);
  }

  const load = (text: string) => {
    runner = new KitchenRunner(parseRecipe(text));
    if (runner.total === 0) { status.textContent = 'No steps found. Add a Steps section, one step per line.'; }
    persist(); render();
  };
  const loadBtn = h('button', {type: 'button', text: 'Load recipe'});
  loadBtn.addEventListener('click', () => load(paste.value));
  const starterBtn = h('button', {type: 'button', text: 'Use starter: vanilla custard ice cream (6 ingredients, counted)'});
  starterBtn.addEventListener('click', () => { paste.value = STARTER_RECIPE; load(STARTER_RECIPE); });

  // Resume a cook in progress on this device.
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (saved?.text) {
      paste.value = saved.text; factor = saved.factor ?? 1;
      runner = new KitchenRunner(parseRecipe(saved.text));
      runner.step = Math.min(saved.step ?? 0, Math.max(0, runner.total - 1));
      runner.done = new Set(saved.done ?? []); runner.checked = new Set(saved.checked ?? []);
    }
  } catch { /* fresh start */ }
  render();

  panel = h('details', {class: 'dashboard-task-drawer kitchen-panel'},
    h('summary', {text: 'Kitchen Runner — cook one big step at a time'}),
    h('p', {class: 'hint', text: 'Paste any recipe text. You get the real ingredient count (salt and vanilla count), claim checks (healthy / few-ingredient / sugar-free / protein / total time / thermometer reminders), a checklist, scaling by factor or servings, per-step timers (ranges included), USDA/FDA informational safety temperatures, and typed next/back/repeat/timer commands. Voice input and read aloud use only available on-device speech, with a text fallback. Nothing is fetched or sent.'}),
    paste, h('div', {class: 'row'}, loadBtn, starterBtn), status, body);
  panel.addEventListener('toggle', () => {
    if (!panel.open) stopRecognition();
  });
  return panel;
}
