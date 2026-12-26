import {h} from '../views/dom';
import {
  KitchenRunner, STARTER_RECIPE, formatTimer, parseRecipe, scaleIngredient,
} from './kitchen-runner';

// Kitchen Runner panel: paste a recipe (your notes, or text from a video
// you watched), get an honest ingredient count + claim checks, then cook
// one big step at a time with timers. Local only — nothing fetched/sent.
// Progress persists on this device so a reload mid-cook resumes.
const KEY = 'anf-kitchen-runner-v1';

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
      text: cur.timerSeconds ? `Timer: ${formatTimer(cur.timerSeconds)}` : 'No timer in this step'});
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
        big('Read aloud', () => {
          try {
            const u = new SpeechSynthesisUtterance(cur.text);
            speechSynthesis.cancel(); speechSynthesis.speak(u);
          } catch { notify?.('Read aloud is not available in this build'); }
        })));
    const scaleRow = h('div', {class: 'row'},
      ...[0.5, 1, 2].map((f) => {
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
    body.append(claims, ings, stepCard, scaleRow);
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

  return h('details', {class: 'dashboard-task-drawer kitchen-panel'},
    h('summary', {text: 'Kitchen Runner — cook one big step at a time'}),
    h('p', {class: 'hint', text: 'Paste any recipe text. You get the real ingredient count (salt and vanilla count), claim checks (healthy / few-ingredient / egg temperature), a checklist, scaling, per-step timers and read-aloud for messy hands. Local only; nothing is fetched or sent.'}),
    paste, h('div', {class: 'row'}, loadBtn, starterBtn), status, body);
}
