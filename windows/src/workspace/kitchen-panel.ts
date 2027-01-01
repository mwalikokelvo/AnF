import {h} from '../views/dom';
import {
  KitchenRunner, KitchenTimer, STARTER_RECIPE, STORAGE_TRUTH, formatTimer, parseKitchenCommand,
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
  // Timers live outside render(): navigating steps or scaling must
  // never kill a running timer. Deadline-based, alert on zero.
  const timers = new Map<string, KitchenTimer>();
  let tickId: ReturnType<typeof setInterval> | null = null;
  let recognition: LocalRecognition | null = null;
  let voiceEpoch = 0;
  const stopRecognition = () => {
    document.removeEventListener('anf-view-changed', onViewChanged);
    document.removeEventListener('visibilitychange', onViewChanged);
    ++voiceEpoch;
    const rec = recognition;
    recognition = null;
    if (rec) {
      rec.onresult = rec.onerror = rec.onend = null;
      try { rec.abort(); } catch { /* already ended */ }
    }
  };
  let panel: HTMLDetailsElement;
  const visible = () => !!panel && panel.open && body.isConnected && !document.hidden && !panel.closest('[hidden]');
  function onViewChanged() { if (!visible()) stopRecognition(); }
  const readLocal = (text: string) => {
    try {
      if (!visible()) return;
      const synth = window.speechSynthesis;
      if (synth.speaking || synth.pending) { status.textContent = 'Device speech is busy. Read the step on screen.'; return; }
      const voice = synth.getVoices().find((v) => v.localService === true && /^en(?:-|$)/i.test(v.lang));
      if (voice) {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.voice = voice;
        // Do not leave selection to the platform's possibly remote default.
        if (utterance.voice?.localService === true) {
          const epoch = voiceEpoch;
          utterance.onerror = () => {
            if (epoch === voiceEpoch && visible()) status.textContent = LOCAL_VOICE_UNAVAILABLE;
          };
          synth.speak(utterance);
          return;
        }
      }
    } catch { /* absent or unavailable local speech */ }
    status.textContent = LOCAL_VOICE_UNAVAILABLE;
  };

  const alertDone = (label: string) => {
    notify?.(`Kitchen timer done: ${label}`);
    try { navigator.vibrate?.([300, 150, 300]); } catch { /* no vibrate */ }
    try {
      const AC = (window as unknown as {AudioContext?: typeof AudioContext}).AudioContext;
      if (AC) { const ctx = new AC(); const o = ctx.createOscillator(); const g = ctx.createGain();
        o.frequency.value = 880; g.gain.value = 0.2; o.connect(g); g.connect(ctx.destination);
        o.start(); o.stop(ctx.currentTime + 0.8); }
    } catch { /* no audio */ }
    readLocal(`Timer done. ${label}`);
  };

  const timerText = (t: KitchenTimer, i: number, max: number | null) =>
    `Timer ${i + 1}: ${formatTimer(t.remaining())}${i === 0 && max ? '–' + formatTimer(max) + ' (check at the first)' : ''}`;
  const stopTick = () => { if (tickId !== null) clearInterval(tickId); tickId = null; };
  const tick = () => {
    let completed = false;
    for (const [key, t] of timers) {
      if (t.done) { t.pause(); alertDone(`step ${+key.split(':')[0] + 1}`); completed = true; }
    }
    if (![...timers.values()].some((t) => t.running)) stopTick();
    if (completed) render();
    const cur = runner?.current;
    if (!cur) return;
    const live = body.querySelectorAll('.kitchen-timer');
    cur.timersSeconds.forEach((_, i) => {
      const t = timers.get(`${runner!.step}:${i}`);
      if (live[i] && t) live[i].textContent = timerText(t, i, cur.timerMaxSeconds);
    });
  };
  const persist = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify({
        text: paste.value, step: runner?.step ?? 0,
        done: [...(runner?.done ?? [])], checked: [...(runner?.checked ?? [])], factor,
      }));
    } catch { /* storage blocked: cooking continues, resume just will not */ }
  };

  function render() {
    stopRecognition();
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
    const timerButtons: HTMLButtonElement[] = [];
    const timerRows = cur.timersSeconds.map((secs, ti) => {
      const key = `${runner!.step}:${ti}`;
      if (!timers.has(key)) timers.set(key, new KitchenTimer(secs));
      const t = timers.get(key)!;
      const label = h('span', {class: 'kitchen-timer', 'aria-live': 'polite',
        text: timerText(t, ti, cur.timerMaxSeconds)});
      const btn = h('button', {type: 'button', text: t.running ? 'Pause timer'
        : t.pausedLeft === 0 ? 'Restart timer' : t.pausedLeft != null ? 'Resume timer' : 'Start timer'});
      btn.addEventListener('click', () => {
        if (t.done) { tick(); return; }
        if (t.running) { t.pause(); btn.textContent = 'Resume timer'; tick(); return; }
        t.start(); btn.textContent = 'Pause timer'; label.textContent = timerText(t, ti, cur.timerMaxSeconds);
        if (tickId === null) tickId = setInterval(tick, 500);
      });
      timerButtons.push(btn);
      return h('div', {class: 'row'}, label, btn);
    });
    const timerBtn = {click: () => timerButtons[0]?.click()};
    const big = (text: string, fn: () => void) => {
      const b = h('button', {type: 'button', text, style: 'font-size:1.25em;padding:14px 22px;min-height:56px'});
      b.addEventListener('click', fn); return b;
    };
    const stepCard = h('div', {class: 'kitchen-step'},
      h('p', {class: 'eyebrow', text: `STEP ${runner.step + 1} OF ${runner.total}${cur.parallel ? ' · DO THIS WHILE THE OTHER THING COOKS' : ''}`}),
      h('p', {style: 'font-size:1.6em;line-height:1.35', text: cur.text}),
      cur.cue ? h('p', {class: 'hint', text: `Done when: ${cur.cue}`}) : null,
      ...(timerRows.length ? timerRows : [h('p', {class: 'hint', text: 'No timer in this step'})]),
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
        }); return b; })(),
      (() => { const b = h('button', {type: 'button', text: 'Copy grocery list'});
        b.addEventListener('click', () => {
          const md = `Grocery list — ${r.title} (×${factor})\n${runner!.groceryList(factor)}`;
          const done = () => notify?.('Grocery list copied');
          if (navigator.clipboard?.writeText) void navigator.clipboard.writeText(md).then(done)
            .catch(() => notify?.('Copy blocked in this build — use Download instead'));
          else notify?.('Copy is not available in this build — use Download instead');
        }); return b; })(),
      (() => { const b = h('button', {type: 'button', text: 'Download grocery list (.md)'});
        b.addEventListener('click', () => {
          const md = `Grocery list — ${r.title} (×${factor})\n${runner!.groceryList(factor)}\n`;
          const a = document.createElement('a');
          a.href = URL.createObjectURL(new Blob([md], {type: 'text/markdown'}));
          a.download = 'grocery-list.md'; a.click(); URL.revokeObjectURL(a.href);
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
      if (!visible()) return;
      const request = voiceEpoch;
      const current = () => request === voiceEpoch && visible();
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
      document.addEventListener('anf-view-changed', onViewChanged);
      document.addEventListener('visibilitychange', onViewChanged);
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
    stopTick(); timers.clear();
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
