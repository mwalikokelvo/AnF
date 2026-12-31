/**
 * Meeting copilot panel (dashboard): consent-first, visible summary state.
 * Transcript lines are typed or pasted here; this panel opens no microphone.
 */
import { h } from '../views/dom';
import { MeetingCopilot } from './meeting-copilot';

export function createMeetingCopilotPanel(save: (md: string) => Promise<void>, notify: (t: string) => void) {
  const copilot = new MeetingCopilot();
  const summary = h('summary');
  const banner = h('p', { role: 'status', class: 'copilot-banner' });
  const status = h('p', { role: 'status', class: 'hint' });
  const cards = h('div', { class: 'copilot-cards', 'aria-label': 'Suggested lines' });
  const transcriptOut = h('pre', { class: 'review-output', hidden: true });

  const consentBox = h('input', { type: 'checkbox', 'aria-label': 'I consent to local transcription' });
  const informedBox = h('input', { type: 'checkbox', 'aria-label': 'Everyone in the meeting has been told' });
  const goal = h('input', { type: 'text', maxlength: 160, class: 'review-input',
    'aria-label': 'My goal for this meeting', placeholder: 'My goal for this meeting (optional)' });
  const speaker = h('input', { type: 'text', maxlength: 60, class: 'review-input',
    'aria-label': 'Speaker name', placeholder: 'Speaker' });
  const line = h('input', { type: 'text', maxlength: 2000, class: 'review-input',
    'aria-label': 'Transcript line', placeholder: 'Transcript line (typed or pasted)' });

  let session = 0;
  let saving = false;
  const confirmed = () => consentBox.checked && informedBox.checked;
  const requireConsent = () => {
    if (confirmed()) return;
    if (copilot.state === 'listening') copilot.pause();
    throw new Error('Confirm consent and that everyone has been told before adding lines or resuming.');
  };
  const render = () => {
    const lines = copilot.transcript();
    const state = copilot.state === 'listening' ? 'Ready for typed/pasted lines'
      : copilot.state === 'paused' ? 'Paused — no new lines'
      : copilot.state === 'ended' ? 'Ended — review or clear' : 'Off — consent first';
    const count = lines.length + (lines.length === 1 ? ' line' : ' lines');
    summary.textContent = 'Meeting copilot — ' + state + ' (' + count + ')';
    banner.textContent = state + ' · ' + count + '. No microphone opened.';
    banner.dataset.state = copilot.state;
    saveBtn.disabled = saving;
    transcriptOut.hidden = !lines.length;
    transcriptOut.textContent = lines.map((l) => `${l.speaker}: ${l.text}`).join('\n');
    cards.replaceChildren(...copilot.suggestions(goal.value).map((c) =>
      h('article', { class: 'copilot-card' },
        h('strong', { text: c.kind }),
        h('p', { text: `“${c.say}”` }),
        h('p', { class: 'hint', text: c.why }))));
  };
  const act = (fn: () => void, ok: string) => () => {
    try { fn(); status.textContent = ok; } catch (e) { status.textContent = String(e).replace(/^Error: /, ''); }
    render();
  };

  const startBtn = h('button', { text: 'Start (visible, local only)', type: 'button',
    onclick: act(() => copilot.start({ consentConfirmed: consentBox.checked, participantsInformed: informedBox.checked }),
      'Ready for typed or pasted lines. The summary shows the current state.') });
  const addBtn = h('button', { text: 'Add line & suggest', type: 'button',
    onclick: act(() => { requireConsent(); copilot.addLine(speaker.value, line.value); line.value = ''; }, 'Line added locally; suggestions updated.') });
  const pauseBtn = h('button', { text: 'Pause', type: 'button', onclick: act(() => copilot.pause(), 'Paused — lines are refused while paused.') });
  const resumeBtn = h('button', { text: 'Resume', type: 'button', onclick: act(() => { requireConsent(); copilot.resume(); }, 'Ready again for typed or pasted lines.') });
  const endBtn = h('button', { text: 'End session', type: 'button', onclick: act(() => copilot.end(), 'Ended. Save or delete below.') });
  const deleteBtn = h('button', { text: 'Delete session', type: 'button',
    onclick: act(() => {
      copilot.deleteSession(); session++;
      consentBox.checked = false; informedBox.checked = false;
      goal.value = ''; speaker.value = ''; line.value = '';
    }, 'Cleared — transcript, unsent fields and consent wiped from this panel. Clearing does not cancel a submitted save or remove a saved log.') });
  const saveBtn = h('button', { text: 'Save notes to today’s log', type: 'button', onclick: () => {
    if (saving) return;
    try {
      const md = copilot.toMarkdown();
      const submittedSession = session;
      saving = true;
      status.textContent = 'Save submitted. It cannot be canceled from this panel.';
      render();
      void save('\n\n' + md).then(() => {
        if (submittedSession !== session) return;
        status.textContent = 'Meeting notes saved to today’s log.';
        notify(status.textContent);
      }).catch((e) => {
        if (submittedSession === session) status.textContent = String(e);
      }).finally(() => { saving = false; render(); });
    } catch (e) {
      saving = false;
      status.textContent = String(e).replace(/^Error: /, '');
      render();
    }
  } });
  const consentChanged = () => {
    if (!confirmed() && copilot.state === 'listening') {
      copilot.pause();
      status.textContent = 'Paused — reconfirm both checkboxes before resuming.';
    }
    render();
  };
  consentBox.addEventListener('change', consentChanged);
  informedBox.addEventListener('change', consentChanged);
  goal.addEventListener('input', render);
  render();

  return h('details', { class: 'dashboard-task-drawer meeting-copilot-panel' },
    summary,
    h('p', { class: 'hint', text: 'Suggests what to say from lines you type or paste on this device. This panel does not open a microphone. Confirm consent and tell the room first. The summary shows the current state, even when collapsed. Delete session clears only this panel, not saved logs.' }),
    banner,
    h('label', { class: 'copilot-check' }, consentBox, ' I consent to local transcription of this meeting'),
    h('label', { class: 'copilot-check' }, informedBox, ' Everyone in the meeting has been told it is on'),
    goal, startBtn,
    h('h3', { text: 'Transcript (local lines)' }), speaker, line, addBtn, transcriptOut,
    h('h3', { text: 'What you could say' }), cards,
    h('div', { class: 'row' }, pauseBtn, resumeBtn, endBtn, deleteBtn, saveBtn),
    status);
}
