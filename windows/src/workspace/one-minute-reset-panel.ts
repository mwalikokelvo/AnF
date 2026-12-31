import {h} from '../views/dom';
import {
  CRISIS_SIGNPOST, FEELING_PROMPTS, RESET_DISCLAIMER, RESET_STEPS,
  RESET_TOTAL_SECONDS, addEntry, cleanEntry, crisisWording,
  entryHasCrisisWording, parseHistory, resetReceipt, resetStreak,
  stepAt, type Feeling, type ResetHistory,
} from '../../../shared/domain/one-minute-reset';

// One-Minute Reset panel. A reflective pause — NOT therapy (labelled
// first line, crisis signpost always visible). Functioning on-device:
// 60s timed five-step ritual, feeling prompts, input swap, tiny
// repeatable action, present-tense close, kept reminder, history,
// streak, receipt download. Self-harm wording in any field surfaces
// the signpost and pauses the timer/prompts. Nothing is sent anywhere.
export function createOneMinuteResetPanel() {
  const KEY = 'anf_one_minute_reset';
  let history: ResetHistory = parseHistory(null);
  let storageOk = true;
  try {
    history = parseHistory(localStorage.getItem(KEY));
  } catch { storageOk = false; }
  const persist = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(history));
      storageOk = true;
    } catch { storageOk = false; }
  };

  let feeling: Feeling | '' = '';
  const text = (label: string, placeholder: string, max = '280') => {
    const input = h('input', {type: 'text', placeholder,
      'aria-label': label, maxlength: max,
      style: 'min-height:48px;width:100%'});
    return {input, el: h('label', {}, `${label} `, input),
      v: () => input.value};
  };
  const feelingNote = text('Feeling note', 'A few words is enough');
  const inputSwap = text('Input swap for the next hour',
    'e.g. walk + music instead of the feed');
  const tinyAction = text('Tiny repeatable action',
    'e.g. two pages before bed');
  const present = text('Right now, I am…', 'finish the sentence');
  const reminder = text('Kept reminder for a hard moment',
    'one line, in your own words', '200');

  const feelingQuestion = h('p', {class: 'hint', 'aria-live': 'polite',
    text: 'Pick a feeling to see its question.'});
  const feelingCaveat = h('p', {class: 'hint', text:
    'Prompts only, not readings: a feeling can also come from the body, ' +
    'sleep, illness, or circumstance.'});
  const feelingButtons = FEELING_PROMPTS.map((f) => {
    const b = h('button', {type: 'button', text: f.label,
      'aria-pressed': 'false', style: 'min-height:48px;min-width:48px'});
    b.addEventListener('click', () => {
      feeling = f.feeling;
      for (const other of feelingButtons)
        other.setAttribute('aria-pressed',
          other === b ? 'true' : 'false');
      feelingQuestion.textContent = f.question;
    });
    return b;
  });

  const stepOut = h('p', {'aria-live': 'polite',
    text: `Ready when you are — ${RESET_TOTAL_SECONDS} seconds, ` +
      `${RESET_STEPS.length} steps. You can also fill it in untimed.`});
  const crisisOut = h('p', {class: 'hint', role: 'alert', hidden: true},
    CRISIS_SIGNPOST + ' ',
    h('a', {href: 'tel:988', text: 'Call 988 (US)'}),
    ' · ',
    h('a', {href: 'https://findahelpline.com', target: '_blank',
      rel: 'noopener', text: 'findahelpline.com'}));
  const receiptOut = h('pre', {'aria-live': 'polite',
    style: 'white-space:pre-wrap;overflow-wrap:anywhere'});

  // Timer via requestAnimationFrame (drawing only, no polling loop).
  let raf = 0;
  let startedAt = 0;
  let pausedElapsed = 0;
  let running = false;
  let lastStepText = '';
  const renderStep = (elapsed: number) => {
    const s = stepAt(Math.min(elapsed, RESET_TOTAL_SECONDS));
    const next = s.done
      ? 'Minute complete. Save it below if you want to keep it.'
      : `Step ${s.index + 1}/${RESET_STEPS.length} — ${s.step!.title} ` +
        `(${s.remainingInStep}s): ${s.step!.prompt}`;
    if (next !== lastStepText) {
      lastStepText = next;
      stepOut.textContent = next;
    }
    return s.done;
  };
  const tick = () => {
    if (!running) return;
    const elapsed = pausedElapsed + (performance.now() - startedAt) / 1000;
    if (renderStep(elapsed)) {
      running = false;
      pausedElapsed = RESET_TOTAL_SECONDS;
      pauseBtn.textContent = 'Pause';
      return;
    }
    raf = requestAnimationFrame(tick);
  };
  const startBtn = h('button', {type: 'button',
    text: 'Start the minute', style: 'min-height:48px'});
  const pauseBtn = h('button', {type: 'button', text: 'Pause',
    style: 'min-height:48px'});
  startBtn.addEventListener('click', () => {
    if (running || checkCrisis()) return;
    if (pausedElapsed >= RESET_TOTAL_SECONDS) pausedElapsed = 0;
    startedAt = performance.now();
    running = true;
    pauseBtn.textContent = 'Pause';
    raf = requestAnimationFrame(tick);
  });
  pauseBtn.addEventListener('click', () => {
    if (!running) {
      if (pausedElapsed > 0 && pausedElapsed < RESET_TOTAL_SECONDS)
        startBtn.click();
      return;
    }
    pausedElapsed += (performance.now() - startedAt) / 1000;
    running = false;
    cancelAnimationFrame(raf);
    pauseBtn.textContent = 'Resume';
    renderStep(pausedElapsed);
  });

  const checkCrisis = () => {
    const hit = [feelingNote, inputSwap, tinyAction, present, reminder]
      .some((f) => crisisWording(f.v()));
    const savedHit = history.entries.some(entryHasCrisisWording);
    const show = hit || savedHit;
    if (show && crisisOut.hidden)
      crisisOut.scrollIntoView({block: 'center'});
    crisisOut.hidden = !show;
    if (hit && running) pauseBtn.click();
    return hit;
  };
  for (const f of [feelingNote, inputSwap, tinyAction, present, reminder])
    f.input.addEventListener('input', checkCrisis);

  const historyOut = h('p', {class: 'hint', 'aria-live': 'polite'});
  const localDay = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-` +
    String(d.getDate()).padStart(2, '0');
  const historyList = h('ul', {});
  const renderHistory = () => {
    const streak = resetStreak(
      history.entries.map((e) => {
        const d = new Date(e.at);
        return Number.isNaN(d.getTime()) ? '' : localDay(d);
      }), localDay(new Date()));
    historyList.replaceChildren(...history.entries.slice(-10).reverse()
      .map((e) => h('li', {class: 'hint', text:
        `${e.at.slice(0, 10)} · ${e.feeling || 'not named'}` +
        (e.tinyAction ? ` · ${e.tinyAction}` : '')})));
    historyOut.textContent =
      `${history.entries.length} reset(s) kept on this device` +
      (streak > 1 ? ` · ${streak} days in a row` : '') +
      (history.reminder
        ? `. Kept reminder: “${history.reminder}”` : '.') +
      (storageOk ? '' : ' Storage unavailable — this session only.');
  };
  renderHistory();

  const saveBtn = h('button', {type: 'button', text: 'Save this reset',
    style: 'min-height:48px'});
  saveBtn.addEventListener('click', () => {
    if (!feeling && ![feelingNote, inputSwap, tinyAction, present,
        reminder].some((f) => f.v().trim())) {
      receiptOut.textContent =
        'Nothing to save yet — name a feeling or fill one field.';
      return;
    }
    if (running) pauseBtn.click();
    const entry = cleanEntry({
      feeling, feelingNote: feelingNote.v(), inputSwap: inputSwap.v(),
      tinyAction: tinyAction.v(), presentSentence: present.v(),
      reminder: reminder.v(),
    }, new Date().toISOString());
    history = addEntry(history, entry);
    persist();
    checkCrisis();
    receiptOut.textContent = resetReceipt(entry);
    renderHistory();
  });

  const clearBtn = h('button', {type: 'button',
    text: 'Clear kept resets', style: 'min-height:48px'});
  clearBtn.addEventListener('click', () => {
    if (!history.entries.length) return;
    if (!confirm('Delete all kept resets and the reminder ' +
        'from this device?')) return;
    history = {entries: [], reminder: ''};
    persist();
    receiptOut.textContent = 'Kept resets cleared from this device.';
    checkCrisis();
    renderHistory();
  });

  const download = h('button', {type: 'button',
    text: 'Download last saved receipt (.txt)',
    style: 'min-height:48px'});
  download.addEventListener('click', () => {
    const last = history.entries[history.entries.length - 1];
    if (!last) {
      receiptOut.textContent = 'No reset saved yet on this device.';
      return;
    }
    const body = resetReceipt(last);
    const url = URL.createObjectURL(
      new Blob([body], {type: 'text/plain'}));
    const a = h('a', {href: url, download: 'one-minute-reset.txt'});
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  return h('section', {class: 'one-minute-reset-panel'},
    h('h3', {text: 'One-Minute Reset — a reflective pause'}),
    h('p', {class: 'hint', text: RESET_DISCLAIMER}),
    h('p', {class: 'hint'}, CRISIS_SIGNPOST + ' ',
      h('a', {href: 'tel:988', text: 'Call 988 (US)'}), ' · ',
      h('a', {href: 'https://findahelpline.com', target: '_blank',
        rel: 'noopener', text: 'findahelpline.com'})),
    crisisOut,
    h('p', {class: 'hint', text:
      'Functioning on-device: timed 60-second ritual, feeling prompts, ' +
      'input swap, tiny repeatable action, kept reminder, history and ' +
      'receipt download. Manual, labelled: real support, counselling ' +
      'and care happen with people, outside AnF.'}),
    stepOut, startBtn, pauseBtn,
    h('div', {}, ...feelingButtons),
    feelingQuestion, feelingCaveat,
    feelingNote.el, inputSwap.el, tinyAction.el, present.el, reminder.el,
    saveBtn, download, clearBtn, historyOut, historyList, receiptOut);
}
