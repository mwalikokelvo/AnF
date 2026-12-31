import {h} from '../views/dom';
import {
  addListening, commitLine, deleteSession, emptySession, foldWeek,
  loadSession, loadWeek, receiptMeterLabel, renderReceipt, saveSession,
  saveWeek, setBudget, setInterim, sessionElapsedSec, summarize,
  type LineSource, type SessionState, type WeekMeter,
} from './session-receipt';

// Session receipt panel: live transcript surface + extractive summary +
// exportable receipt + honest local usage meter. This panel opens no
// microphone and stores no audio or screen images; lines are typed here
// or handed in as final heard text. The meter counts only listening
// time it is told about, against the user's own weekly budget — it is
// not a provider quota and never blocks local use.
export function createSessionReceiptPanel() {
  let session: SessionState;
  let week: WeekMeter | null = null;
  try {
    session = loadSession(localStorage, new Date(Date.now()).toISOString());
    week = loadWeek(localStorage);
  } catch { session = emptySession(new Date(Date.now()).toISOString()); }
  let sessionStartMs = Date.now() - session.listeningSec * 1000;
  let listening = false;
  let listeningSinceMs = 0;
  let tick: ReturnType<typeof setInterval> | undefined;

  const status = h('p', {class: 'hint', role: 'status'});
  const meter = h('p', {class: 'hint', 'aria-label': 'Usage meter'});
  const interimView = h('p', {class: 'hint', 'aria-live': 'polite',
    'aria-label': 'Live line'});
  const linesView = h('div', {'aria-label': 'Session transcript'});
  const preview = h('pre', {class: 'session-receipt-preview', hidden: true,
    style: 'white-space:pre-wrap;overflow-wrap:anywhere'});

  const persist = (): boolean => {
    try {
      if (saveSession(localStorage, session)) return true;
      status.textContent = 'Save NOT confirmed on this device (readback differed). ' +
        'Your lines are still shown here; export the receipt to keep them.';
      return false;
    } catch {
      status.textContent = 'Could not save on this device (storage full or blocked). ' +
        'Your lines are still shown here; export the receipt to keep them.';
      return false;
    }
  };

  const persistAndRefresh = () => {
    const ok = persist();
    const warning = ok ? '' : status.textContent;
    refresh();
    if (!ok) status.textContent = warning;
  };

  const liveListeningSec = () => session.listeningSec +
    (listening ? Math.floor((Date.now() - listeningSinceMs) / 1000) : 0);

  const refresh = () => {
    const view = receiptMeterLabel({...session, listeningSec: liveListeningSec()}, week, new Date(Date.now()));
    meter.textContent = `Usage meter: ${view}` +
      (listening ? ' Listening now — meter running.' : '');
    interimView.textContent = session.interim
      ? `Live line (not kept until you add it): ${session.interim}` : '';
    linesView.replaceChildren(...session.lines.map((l) =>
      h('p', {class: 'hint', text: `(${l.source}) ${l.text}`})));
    const sum = summarize(session);
    status.textContent = session.lines.length
      ? `${sum.lineCount} lines · ${sum.corrections} correction(s) · ` +
        `${sum.questions.length} question(s). Local only — no audio or ` +
        'screen images stored, nothing sent.'
      : 'No lines yet. Type a line, or mark listening while you talk ' +
        'to the voice path, then add the final words here.';
  };

  const input = h('input', {'aria-label': 'Transcript line',
    placeholder: 'Say it or type it — the live line shows as you type',
    maxlength: 2000, style: 'width:100%'});
  input.addEventListener('input', () => {
    session = setInterim(session, input.value);
    refresh();
  });
  const source = h('select', {'aria-label': 'Line source'},
    h('option', {value: 'typed', text: 'Typed'}),
    h('option', {value: 'voice', text: 'Voice (final words)'}),
    h('option', {value: 'action', text: 'Action taken'}),
    h('option', {value: 'note', text: 'Note'}));
  const addBtn = h('button', {type: 'button', text: 'Add line',
    onclick: () => {
      const atSec = sessionElapsedSec(session, Date.now());
      const r = commitLine(session, source.value as LineSource, input.value, atSec);
      if (r.error) { status.textContent = r.error; return; }
      session = r.session;
      input.value = '';
      persistAndRefresh();
    }});

  // Persist elapsed listening on hide/close so closing the panel or tab
  // mid-listen does not lose it; the clock restarts from the flush so
  // returning never double-counts.
  const flushListening = () => {
    if (!listening) return;
    const now = Date.now();
    session = addListening(session, Math.floor((now - listeningSinceMs) / 1000));
    listeningSinceMs = now;
    persist();
  };
  document.addEventListener?.('visibilitychange', () => {
    if (document.hidden) flushListening();
  });
  globalThis.addEventListener?.('pagehide', flushListening);
  globalThis.addEventListener?.('beforeunload', flushListening);

  const listenBtn = h('button', {type: 'button', text: 'Start listening meter',
    onclick: () => {
      if (!listening) {
        listening = true;
        listeningSinceMs = Date.now();
        listenBtn.textContent = 'Stop listening meter';
        // Redraw-only tick while listening (HUD precedent); no polling
        // of backend state, and it stops with the meter.
        tick = setInterval(refresh, 1000);
        (tick as {unref?: () => void}).unref?.();
      } else {
        listening = false;
        session = addListening(session,
          Math.floor((Date.now() - listeningSinceMs) / 1000));
        listenBtn.textContent = 'Start listening meter';
        if (tick) clearInterval(tick);
        tick = undefined;
        persistAndRefresh();
        return;
      }
      refresh();
    }});

  // Elapsed listening must survive the tab closing: fold it into the
  // stored session on hide/pagehide, without double counting.
  const flushListening = () => {
    if (!listening) return;
    const now = Date.now();
    session = addListening(session,
      Math.floor((now - listeningSinceMs) / 1000));
    listeningSinceMs = now;
    persist();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flushListening();
  });
  if (typeof addEventListener === 'function') {
    addEventListener('pagehide', flushListening);
  }

  const budget = h('input', {type: 'number', min: 1, max: 10080,
    'aria-label': 'Weekly budget in minutes'});
  budget.value = String(session.budgetMinWeek);
  budget.addEventListener('change', () => {
    session = setBudget(session, Number(budget.value));
    budget.value = String(session.budgetMinWeek);
    // saveSession never serializes the interim draft, so this budget
    // save cannot persist an unsubmitted line.
    persistAndRefresh();
  });

  const showPreview = () => {
    const snapshot = {...session, listeningSec: liveListeningSec()};
    preview.textContent = renderReceipt(snapshot, week, new Date(Date.now()));
    preview.hidden = false;
    return preview.textContent;
  };
  const previewBtn = h('button', {type: 'button', text: 'Preview receipt',
    onclick: () => { showPreview(); }});
  const exportBtn = h('button', {type: 'button', text: 'Export receipt (.txt)',
    onclick: () => {
      const text = showPreview();
      const url = URL.createObjectURL(
        new Blob([text], {type: 'text/plain;charset=utf-8'}));
      const a = h('a', {href: url, download: 'session-receipt.txt'});
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    }});
  const finishBtn = h('button', {type: 'button', text: 'Finish session',
    onclick: () => {
      if (listening) listenBtn.click();
      const folded = foldWeek(week, session, new Date());
      let weekSaved = false;
      try { weekSaved = saveWeek(localStorage, folded); } catch { weekSaved = false; }
      if (!weekSaved) {
        // Honest receipt + state retention: nothing was folded, the
        // session stays exactly as it was so Finish can be retried.
        refresh();
        status.textContent = 'Finish NOT confirmed: the week meter could not be verified ' +
          'on this device. Folding is NOT confirmed and the session has NOT been ' +
          'cleared here. Your lines are still shown — export the receipt before taking further action.';
        return;
      }
      week = folded;
      const budgetMin = session.budgetMinWeek;
      session = {...emptySession(new Date(Date.now()).toISOString()), budgetMinWeek: budgetMin};
      input.value = '';
      preview.textContent = ''; // retained transcript leaves the DOM too
      preview.hidden = true;
      sessionStartMs = Date.now();
      const cleared = persist();
      refresh();
      status.textContent = cleared
        ? 'Session finished and folded into the week meter (save verified). ' +
          'Export before finishing next time if you want the receipt file.'
        : 'Session folded into the week meter (save verified), but clearing the ' +
          'stored session was NOT confirmed — the old transcript may reappear on ' +
          'reload. Do not finish it again (that would double-count).';
    }});
  let deleteArmed = false;
  const deleteBtn = h('button', {type: 'button', text: 'Delete session',
    onclick: () => {
      if (!deleteArmed) {
        deleteArmed = true;
        deleteBtn.textContent = 'Tap again to permanently delete';
        return;
      }
      deleteArmed = false;
      deleteBtn.textContent = 'Delete session';
      let deleted = false;
      try { deleted = deleteSession(localStorage); } catch { deleted = false; }
      if (!deleted) {
        // Honest receipt + state retention: transcript may still be on
        // this device, so keep showing it and never claim deletion.
        refresh();
        status.textContent = 'Delete NOT confirmed: storage refused or the transcript ' +
          'is still present on this device. Nothing was cleared here — your lines ' +
          'are still shown. Free storage or check permissions, then delete again.';
        return;
      }
      if (listening) {
        listening = false;
        listenBtn.textContent = 'Start listening meter';
        if (tick) clearInterval(tick);
        tick = undefined;
      }
      session = emptySession(new Date(Date.now()).toISOString());
      input.value = '';
      preview.textContent = ''; // retained transcript leaves the DOM too
      preview.hidden = true;
      sessionStartMs = Date.now();
      refresh();
      status.textContent = 'Session transcript deleted from this device (verified gone).';
    }});

  refresh();
  return h('details', {class: 'session-receipt-panel'},
    h('summary', {text: 'SESSION RECEIPT — live transcript, summary, usage meter (local only)'}),
    h('p', {class: 'hint', text:
      'The paper trail for a talk-and-do session: watch the live line ' +
      'form, keep the final lines, get an extractive summary and an ' +
      'exportable receipt, and see listening time against a weekly ' +
      'budget you set. This panel opens no microphone, stores no audio ' +
      'or screen images, and sends nothing anywhere.'}),
    status, meter,
    h('div', {class: 'row'}, listenBtn,
      h('label', {}, 'Weekly budget (min) ', budget)),
    input, interimView,
    h('div', {class: 'row'}, source, addBtn),
    linesView,
    h('div', {class: 'row'}, previewBtn, exportBtn, finishBtn, deleteBtn),
    preview);
}
