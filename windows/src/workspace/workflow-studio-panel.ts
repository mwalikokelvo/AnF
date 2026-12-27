import {h} from '../views/dom';
import {
  TEMPLATES, blockStep, completeStep, createRun, currentStep, inferTemplate,
  loadRun, progress, receiptText, saveRun, skipStep, templateById, unblockStep,
  type TemplateId, type WorkflowRun,
} from '../../../shared/domain/workflow-studio';
import {
  CURSOR_PX_PER_SEC, LIVE_SESSION_EVENT, applySettingsCommand, escPress, loadSettings,
  saveSettings, sessionTransition, type EscState, type LiveSessionEventDetail,
  type LiveSettings, type SessionAction, type SessionState,
} from '../../../shared/domain/live-settings';

// Workflow Studio + live settings: the gap-fill surfaces from the
// Skydive parity audit — coding / team / marketing workflow runs with
// evidence and approval gates, plus overlay colours by command,
// cursor speed, guide-vs-do mode, Esc-twice stop and distinct
// mute/stop/minimize. Local only; nothing is coded, posted or sent.
export function createWorkflowStudioPanel() {
  let run: WorkflowRun | null = null;
  let settings: LiveSettings;
  try { run = loadRun(localStorage); } catch { run = null; }
  try { settings = loadSettings(localStorage); } catch { settings = loadSettings({getItem: () => null, setItem: () => {}, removeItem: () => {}}); }
  let session: SessionState = 'idle';
  let esc: EscState = {lastPressMs: null};

  const status = h('p', {class: 'hint', role: 'status'});
  const runBox = h('div', {});
  const receipt = h('pre', {hidden: true, style: 'white-space:pre-wrap;overflow-wrap:anywhere'});

  const goal = h('input', {'aria-label': 'Workflow goal', placeholder: 'Goal — e.g. fix the login bug', maxlength: 500, style: 'width:100%'});
  const templateSel = h('select', {'aria-label': 'Workflow template'},
    ...TEMPLATES.map((t) => h('option', {value: t.id, text: t.label})));
  const evidence = h('input', {'aria-label': 'Step evidence', placeholder: 'Evidence — what proves this step?', maxlength: 1000, style: 'width:100%'});
  const approve = h('input', {type: 'checkbox', 'aria-label': 'Approve this gate step'});

  const persistRun = () => { try { saveRun(localStorage, run); } catch { /* storage blocked: run lives in memory */ } };
  const persistSettings = () => { try { saveSettings(localStorage, settings); } catch { /* as above */ } };

  function renderRun() {
    runBox.replaceChildren();
    if (!run) {
      runBox.append(h('p', {class: 'hint', text: 'No run yet. Pick a workflow, give it a goal, start it.'}));
      return;
    }
    const t = templateById(run.templateId);
    const p = progress(run);
    const cur = currentStep(run);
    runBox.append(h('p', {text: `${t.label}: ${run.goal} — ${p.done}/${p.total} steps done${p.finished ? ' · finished' : ''}`}));
    const list = h('ol', {});
    run.steps.forEach((s, i) => {
      const def = t.steps[i];
      list.append(h('li', {text: `${def.title} (${def.owner}, gate: ${def.gate}) — ${s.status}${s.evidence ? ` · ${s.evidence}` : ''}`}));
    });
    runBox.append(list);
    if (cur) {
      runBox.append(h('p', {class: 'hint', text: `Now: ${cur.def.title} — ${cur.def.detail}`}));
    }
  }

  const act = (result: {run: WorkflowRun; error?: string}, okText: string): boolean => {
    if (result.error) { status.textContent = result.error; return false; }
    run = result.run;
    persistRun();
    renderRun();
    status.textContent = okText;
    return true;
  };

  let templateTouched = false;
  templateSel.addEventListener('change', () => { templateTouched = true; });
  const startBtn = h('button', {type: 'button', text: 'Start run', onclick: () => {
    if (run) {
      status.textContent = 'A run already exists — Clear run first so its evidence and approvals are never silently overwritten.';
      return;
    }
    // Untouched picker: the goal's own words choose the workflow.
    const chosen = (!templateTouched && inferTemplate(goal.value)) ||
      (templateSel.value as TemplateId) || 'coding';
    templateSel.value = chosen;
    const made = createRun(chosen, goal.value, new Date().toISOString());
    if (made.error || !made.run) { status.textContent = made.error ?? 'Could not start.'; return; }
    run = made.run;
    persistRun();
    renderRun();
    status.textContent = `Run started (${templateById(chosen).label}). First step is waiting below.`;
  }});
  const doneBtn = h('button', {type: 'button', text: 'Mark step done', onclick: () => {
    if (!run) { status.textContent = 'Start a run first.'; return; }
    // Clear inputs only on success: a gate rejection keeps the
    // evidence typed so retrying with approval needs no retyping.
    if (act(completeStep(run, {evidence: evidence.value, approved: approve.checked}), 'Step done. Next step is waiting.')) {
      evidence.value = '';
      approve.checked = false;
    }
  }});
  const blockBtn = h('button', {type: 'button', text: 'Mark blocked', onclick: () => {
    if (!run) { status.textContent = 'Start a run first.'; return; }
    act(blockStep(run, evidence.value), 'Blocked, with the reason on the receipt.');
  }});
  const unblockBtn = h('button', {type: 'button', text: 'Unblock', onclick: () => {
    if (!run) return;
    run = unblockStep(run);
    persistRun();
    renderRun();
    status.textContent = 'Unblocked.';
  }});
  const skipBtn = h('button', {type: 'button', text: 'Skip step', onclick: () => {
    if (!run) { status.textContent = 'Start a run first.'; return; }
    act(skipStep(run), 'Skipped (gate steps refuse this).');
  }});
  const receiptBtn = h('button', {type: 'button', text: 'Preview receipt', onclick: () => {
    if (!run) { status.textContent = 'Start a run first.'; return; }
    receipt.textContent = receiptText(run);
    receipt.hidden = false;
  }});
  const clearBtn = h('button', {type: 'button', text: 'Clear run', onclick: () => {
    run = null;
    persistRun();
    renderRun();
    receipt.hidden = true;
    status.textContent = 'Run cleared from this device.';
  }});

  // --- live settings ---
  const overlayPreview = h('div', {'aria-label': 'Overlay preview', style: 'padding:8px;border-radius:8px'});
  const settingsStatus = h('p', {class: 'hint', role: 'status'});
  const command = h('input', {'aria-label': 'Settings command', placeholder: 'Try: overlay text red · cursor faster · guide me', maxlength: 200, style: 'width:100%'});

  function renderSettings() {
    overlayPreview.setAttribute('style',
      `padding:8px;border-radius:8px;background:${settings.overlayBg};color:${settings.overlayText}`);
    overlayPreview.textContent =
      `Overlay preview — mode: ${settings.mode === 'guide' ? 'guide me' : 'do it for me'} · ` +
      `cursor: ${settings.cursorSpeed} (${CURSOR_PX_PER_SEC[settings.cursorSpeed]} px/s) · session: ${session}`;
  }

  const applyBtn = h('button', {type: 'button', text: 'Apply command', onclick: () => {
    const r = applySettingsCommand(settings, command.value);
    if (r.error) { settingsStatus.textContent = r.error; return; }
    settings = r.settings;
    persistSettings();
    renderSettings();
    settingsStatus.textContent = r.changes.join(' ');
    command.value = '';
  }});

  // Mute/unmute/start/stop go to the real voice desk; minimize and
  // restore are panel-view only and say so. If the desk is not open,
  // the panel says nothing was muted/stopped instead of claiming it.
  const dispatchSession = (action: SessionAction): boolean => {
    const detail: LiveSessionEventDetail = {action, handled: false};
    window.dispatchEvent(new CustomEvent(LIVE_SESSION_EVENT, {detail}));
    return detail.handled;
  };
  const sessionBtn = (label: string, action: SessionAction) =>
    h('button', {type: 'button', text: label, onclick: () => {
      const r = sessionTransition(session, action);
      if (action === 'minimize' || action === 'restore') {
        session = r.state;
        renderSettings();
        settingsStatus.textContent = `${r.note} (Panel view only — the voice session itself is unchanged.)`;
        return;
      }
      if (!dispatchSession(action)) {
        settingsStatus.textContent = 'Voice desk is not open yet — open Talk to Kevo first. Nothing was muted or stopped.';
        return;
      }
      session = r.state;
      renderSettings();
      settingsStatus.textContent = r.note;
    }});

  const escBtn = h('button', {type: 'button', text: 'Test Esc twice (press twice fast)', onclick: () => {
    const r = escPress(esc, Date.now());
    esc = r.state;
    if (r.triggered) {
      if (!dispatchSession('stop')) {
        settingsStatus.textContent = 'Esc twice: voice desk is not open, so nothing was stopped.';
        return;
      }
      const stopped = sessionTransition(session, 'stop');
      session = stopped.state;
      renderSettings();
      settingsStatus.textContent = `Esc twice: ${stopped.note}`;
    } else {
      settingsStatus.textContent = 'Esc once — press again within 600 ms to stop.';
    }
  }});

  renderRun();
  renderSettings();

  return h('details', {class: 'workflow-studio-panel'},
    h('summary', {text: 'WORKFLOW STUDIO + LIVE SETTINGS'}),
    h('p', {class: 'hint', text: 'Coding, team and marketing workflow runs with evidence/approval gates — plus overlay colours by command, cursor speed, guide-vs-do mode, Esc-twice stop, and mute/stop/minimize kept distinct. Local only: this panel codes nothing, posts nothing, sends nothing.'}),
    h('div', {class: 'row'}, templateSel, goal, startBtn),
    runBox,
    evidence,
    h('label', {}, approve, ' I approve this gate step'),
    h('div', {class: 'row'}, doneBtn, blockBtn, unblockBtn, skipBtn, receiptBtn, clearBtn),
    receipt,
    status,
    h('h4', {text: 'Live settings'}),
    overlayPreview,
    h('div', {class: 'row'}, command, applyBtn),
    h('div', {class: 'row'},
      sessionBtn('Start session', 'start'),
      sessionBtn('Mute', 'mute'),
      sessionBtn('Unmute', 'unmute'),
      sessionBtn('Minimize', 'minimize'),
      sessionBtn('Restore', 'restore'),
      sessionBtn('Stop session', 'stop'),
      escBtn),
    settingsStatus,
  );
}
