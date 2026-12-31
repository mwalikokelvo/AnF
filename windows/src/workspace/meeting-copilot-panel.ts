/**
 * Meeting copilot panel (dashboard): consent-first, always-visible state.
 * Transcript lines are typed/pasted here or fed by the local ears path —
 * this panel opens no microphone and hides nothing from anyone.
 */
import { h } from '../views/dom';
import { MeetingCopilot } from './meeting-copilot';

export function createMeetingCopilotPanel(save: (md: string) => Promise<void>, notify: (t: string) => void) {
  const copilot = new MeetingCopilot();
  const banner = h('p', { role: 'status', class: 'copilot-banner', text: copilot.indicator() });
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
    'aria-label': 'Transcript line', placeholder: 'Transcript line (typed, pasted, or from local ears)' });

  const render = () => {
    banner.textContent = copilot.indicator();
    banner.dataset.state = copilot.state;
    const lines = copilot.transcript();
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
      'Listening — the banner above stays visible the whole session.') });
  const addBtn = h('button', { text: 'Add line & suggest', type: 'button',
    onclick: () => { const v = line.value; line.value = ''; act(() => copilot.addLine(speaker.value, v), 'Line added locally; suggestions updated.')(); } });
  const pauseBtn = h('button', { text: 'Pause', type: 'button', onclick: act(() => copilot.pause(), 'Paused — lines are refused while paused.') });
  const resumeBtn = h('button', { text: 'Resume', type: 'button', onclick: act(() => copilot.resume(), 'Listening again — banner shows it.') });
  const endBtn = h('button', { text: 'End session', type: 'button', onclick: act(() => copilot.end(), 'Ended. Save or delete below.') });
  const deleteBtn = h('button', { text: 'Delete session', type: 'button',
    onclick: act(() => { copilot.deleteSession(); consentBox.checked = false; informedBox.checked = false; },
      'Deleted — transcript and consent record wiped from this panel.') });
  const saveBtn = h('button', { text: 'Save notes to today’s log', type: 'button', onclick: () => {
    try {
      const md = copilot.toMarkdown();
      void save('\n\n' + md).then(() => notify('Meeting notes saved to today’s log.'))
        .catch((e) => { status.textContent = String(e); });
    } catch (e) { status.textContent = String(e).replace(/^Error: /, ''); }
  } });
  goal.addEventListener('input', render);
  render();

  return h('details', { class: 'dashboard-task-drawer meeting-copilot-panel' },
    h('summary', { text: 'Meeting copilot — consent-first, always visible' }),
    h('p', { class: 'hint', text: 'Suggests what to say from the transcript, on this device only. No hidden mode, no covert recording: consent and telling the room come first, the banner shows the state at all times, and pause/delete really stop and wipe.' }),
    banner,
    h('label', { class: 'copilot-check' }, consentBox, ' I consent to local transcription of this meeting'),
    h('label', { class: 'copilot-check' }, informedBox, ' Everyone in the meeting has been told it is on'),
    goal, startBtn,
    h('h3', { text: 'Transcript (local lines)' }), speaker, line, addBtn, transcriptOut,
    h('h3', { text: 'What you could say' }), cards,
    h('div', { class: 'row' }, pauseBtn, resumeBtn, endBtn, deleteBtn, saveBtn),
    status);
}
