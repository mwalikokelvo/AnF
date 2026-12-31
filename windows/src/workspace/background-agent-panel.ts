import {h} from '../views/dom';
import {
  advanceTask, attestStep, backupCheckpoint, BG_STORAGE_KEY,
  cancelTask, createLocalExecutor, createTask, handoffPacket, isBudgetBlocked,
  loadCheckpoint, MAX_BG_TASKS, osNotificationText, parseSteps, pauseTask,
  pickRunnable, recoverOnLaunch, renderTaskText, resumeTask, saveCheckpoint,
  summarizeQueue, verifiedBackupKey,
  type BgNotification, type BgState, type BgTask, type ScheduleKind,
} from '../../../shared/domain/background-agent';

// Background-task panel. Honest scope: steps run only while the app is
// open, when advanced here. Closing/sleeping pauses work — the
// checkpoint (checksum = corruption detection only, not authentication)
// survives and tasks resume from their last proven step on launch.
// Typed local steps (note:/draft:/notify:) really execute locally;
// every other step becomes a recorded proposal awaiting the user and is
// never marked done by the app. Send/delete/purchase pause for review
// first; approval is bound to that exact step.
export function createBackgroundAgentPanel(notify?: (text: string) => void) {
  const now = () => Date.now();
  let corruptReason = '';
  let backupVerified = false;
  let state: BgState;
  try {
    const recovered = recoverOnLaunch(localStorage, now());
    state = recovered.state;
    corruptReason = recovered.corruptReason;
    backupVerified = recovered.backupVerified;
    for (const n of recovered.notifications) surface(n);
    // Never overwrite the stored checkpoint on launch — least of all a
    // corrupt one (recoverOnLaunch already backed it up). The recovered
    // state is written back only on the next explicit user action.
  } catch {
    state = {tasks: []};
    corruptReason = 'storage unavailable on this device';
  }
  const executor = createLocalExecutor(localStorage, notify);

  function surface(n: BgNotification) {
    notify?.(n.message); // full detail stays in-app
    try {
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        // Lock-screen text is generic only: no task title or step text.
        new Notification('AnF background task', {body: osNotificationText(n.type)});
      }
    } catch { /* in-app notify already fired */ }
  }

  const status = h('p', {class: 'hint background-agent-status', role: 'status'});
  // Separate persistent warning: refresh() never overwrites this; only a
  // successful checkpoint save clears it.
  const saveWarning = h('p', {class: 'hint background-agent-save-warning',
    role: 'alert', hidden: true});
  let saveWarningText = '';
  function setSaveWarning(text: string) {
    saveWarningText = text;
    saveWarning.textContent = text;
    saveWarning.hidden = !text;
  }
  const list = h('div', {class: 'background-agent-list'});
  const preview = h('pre', {class: 'background-agent-preview', hidden: true,
    style: 'white-space:pre-wrap;overflow-wrap:anywhere'});

  const persist = (): boolean => {
    if (corruptReason) {
      setSaveWarning('Checkpoint not saved: the stored checkpoint is corrupt' +
        (backupVerified ? ' and backed up (verified).' : ' and NOT backed up yet.') +
        ' Export it or choose "Start fresh" before saving anything new.');
      return false;
    }
    try {
      const truncations = saveCheckpoint(localStorage, state, now());
      setSaveWarning(truncations.length
        ? `Checkpoint saved with named truncation: ${truncations.join('; ')}.`
        : '');
      return true;
    } catch {
      setSaveWarning('Could not checkpoint on this device (storage full or blocked). ' +
        'Progress is NOT saved — this warning stays until a save succeeds.');
      return false;
    }
  };

  const titleInput = h('input', {type: 'text',
    'aria-label': 'Background task title', placeholder: 'e.g. Weekly summary notes'});
  const stepsInput = h('textarea', {
    'aria-label': 'Background task steps, one per line',
    placeholder: 'One step per line. note:, draft: and notify: really run locally. ' +
      'Any other step becomes a proposal awaiting you — never done by the app. ' +
      'send:/delete:/purchase: pause for your review first.',
    rows: '4', style: 'width:100%'});
  const tokensInput = h('input', {type: 'number', min: '1', step: '100', value: '20000',
    'aria-label': 'Declared estimated-token budget'});
  const minutesInput = h('input', {type: 'number', min: '1', step: '10', value: '240',
    'aria-label': 'Declared active-time budget in minutes'});
  const scheduleSelect = h('select', {'aria-label': 'Background task schedule'},
    h('option', {value: 'once', text: 'Run once'}),
    h('option', {value: 'daily', text: 'Daily'}),
    h('option', {value: 'weekly', text: 'Weekly'}),
    h('option', {value: 'interval', text: 'Every 6 hours'}));

  function taskRow(task: BgTask) {
    const row = h('div', {class: 'row background-agent-task'});
    const step = task.steps[task.cursor];
    const label = h('span', {text:
      `${task.title} — ${task.status}, step ${task.cursor}/${task.steps.length}, ` +
      `${task.spentTokens}/${task.budget.maxTokens} estimated tokens` +
      (task.schedule.kind !== 'once' ? `, ${task.schedule.kind}` : '') +
      (task.status === 'proposal' && step
        ? ` — proposal awaiting you (NOT done): "${step.label}"` : '') +
      (task.blockedReason ? ` — ${task.blockedReason}` : '')});
    row.append(label);
    const btn = (text: string, fn: () => void) =>
      h('button', {type: 'button', text, onclick: () => { fn(); persist(); refresh(); }});
    if (task.status === 'queued' || task.status === 'running') {
      row.append(btn('Run next step', () => {
        advanceTask(task, now(), {executor}).notifications.forEach(surface);
      }));
      row.append(btn('Pause', () => { pauseTask(task, now()); }));
    }
    if (task.status === 'awaiting-review' && step) {
      row.append(btn(`Approve step ${task.cursor + 1} (${step.kind}) — records a proposal`, () => {
        advanceTask(task, now(), {executor,
          approveReview: {stepIndex: task.cursor, label: step.label},
        }).notifications.forEach(surface);
      }));
    }
    if (task.status === 'proposal' && step) {
      row.append(btn('Mark done by me', () => {
        attestStep(task, now(), {stepIndex: task.cursor, label: step.label})
          .notifications.forEach(surface);
      }));
    }
    if (task.status === 'paused' || task.status === 'blocked') {
      if (isBudgetBlocked(task)) {
        row.append(btn('Resume (budget unchanged)', () => { resumeTask(task, now()); }));
        row.append(btn('Resume + explicitly double budget', () => {
          resumeTask(task, now(), {raiseBudget: {
            maxTokens: task.budget.maxTokens * 2,
            maxMinutes: task.budget.maxMinutes * 2,
          }});
        }));
      } else {
        row.append(btn('Resume', () => { resumeTask(task, now()); }));
      }
    }
    if (task.status !== 'done' && task.status !== 'cancelled') {
      row.append(btn('Cancel', () => { cancelTask(task, now()); }));
    }
    row.append(btn('Receipts', () => {
      preview.textContent = renderTaskText(task);
      preview.hidden = false;
    }));
    row.append(btn('Show handoff packet (export only)', () => {
      preview.textContent = JSON.stringify(handoffPacket(task), null, 2);
      preview.hidden = false;
      notify?.('Handoff packet shown below for export only — nothing was sent anywhere.');
    }));
    return row;
  }

  const corruptActions = h('div', {class: 'row background-agent-corrupt-actions', hidden: true},
    h('button', {type: 'button', text: 'Export corrupt checkpoint (backup)', onclick: () => {
      let raw = '';
      try {
        const key = verifiedBackupKey(localStorage);
        raw = (key ? localStorage.getItem(key) : null) ??
          localStorage.getItem(BG_STORAGE_KEY) ?? '';
      } catch { raw = ''; }
      preview.textContent = raw || '(no stored checkpoint found)';
      preview.hidden = false;
    }}),
    h('button', {type: 'button', text: 'Start fresh (backup kept)', onclick: () => {
      // Gate: only a backup verified by readback lets us overwrite the
      // only original. A failed backup keeps the corrupt state, the
      // original bytes and this warning — nothing is cleared.
      let verified = false;
      try { verified = backupCheckpoint(localStorage); } catch { verified = false; }
      backupVerified = verified;
      if (!verified) {
        setSaveWarning('Start fresh refused: the corrupt checkpoint could not be ' +
          'backed up and verified (storage failed or every backup slot holds a ' +
          'distinct backup). The original is untouched — export it or free storage, then retry.');
        notify?.('Start fresh refused: backup not verified. The corrupt checkpoint is untouched.');
        refresh();
        return;
      }
      corruptReason = '';
      state = {tasks: []};
      if (!persist()) {
        // Empty queue could not be written; the verified backup is kept
        // and the save warning says progress is not saved.
        refresh();
        return;
      }
      refresh();
      notify?.('Started fresh. The corrupt checkpoint backup is kept in this install for export.');
    }}));

  function refresh() {
    status.textContent = corruptReason
      ? `Background tasks could not be restored: ${corruptReason}. Nothing was ` +
        'invented. ' + (backupVerified
          ? 'The corrupt checkpoint was backed up (verified by readback), not ' +
            'overwritten. Export it, or start fresh (backup kept).'
          : 'The corrupt checkpoint could NOT be backed up yet — the original is ' +
            'untouched and Start fresh stays refused until a backup verifies. ' +
            'Export it, or free storage and retry.')
      : summarizeQueue(state, now()) +
        ' Steps run only while the app is open; checkpoints survive closing/' +
        'sleep and tasks resume from their last proven step on launch — ' +
        'nothing runs while the app is closed.';
    corruptActions.hidden = !corruptReason;
    // saveWarning is deliberately untouched here: it survives refresh.
    if (saveWarningText) { saveWarning.textContent = saveWarningText; saveWarning.hidden = false; }
    list.replaceChildren(...state.tasks.map(taskRow));
  }

  const addBtn = h('button', {type: 'button', text: 'Queue background task', onclick: () => {
    if (corruptReason) {
      setSaveWarning('Not queued: resolve the corrupt checkpoint first ' +
        '(export it, or start fresh once its backup is verified).');
      refresh();
      return;
    }
    if (state.tasks.length >= MAX_BG_TASKS) {
      status.textContent = `Task cap reached (${MAX_BG_TASKS}). Cancel or finish a task first — nothing was truncated silently.`;
      return;
    }
    const steps = parseSteps(stepsInput.value);
    if (!steps.length) {
      status.textContent = 'Add at least one step (one per line) before queueing.';
      return;
    }
    const kind = scheduleSelect.value as ScheduleKind;
    state.tasks.push(createTask({
      title: titleInput.value, steps, now: now(),
      budget: {maxTokens: Number(tokensInput.value), maxMinutes: Number(minutesInput.value)},
      schedule: {kind, everyMinutes: 360, nextRunAt: now()},
    }));
    titleInput.value = '';
    stepsInput.value = '';
    persist();
    refresh();
  }});

  const runQueueBtn = h('button', {type: 'button', text: 'Run due queue', onclick: () => {
    // Concurrency cap (2) covers already-running tasks too.
    for (const task of pickRunnable(state, now(), 2)) {
      advanceTask(task, now(), {executor}).notifications.forEach(surface);
    }
    persist();
    refresh();
  }});

  // Multi-tab guard: another tab's checkpoint replaces ours visibly
  // instead of being silently overwritten by this tab's next save.
  try {
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('storage', (e: StorageEvent) => {
        if (e.key !== BG_STORAGE_KEY) return;
        const loaded = loadCheckpoint(localStorage);
        if (loaded.ok) {
          state = loaded.state;
          corruptReason = '';
          backupVerified = false;
          status.textContent = 'Background tasks were changed in another tab — reloaded here.';
        } else {
          corruptReason = loaded.reason;
          try { backupVerified = backupCheckpoint(localStorage); }
          catch { backupVerified = false; }
        }
        refresh();
      });
    }
  } catch { /* single-tab use still works */ }

  refresh();
  return h('details', {class: 'background-agent-panel'},
    h('summary', {text: 'BACKGROUND TASKS — checkpointed queue, runs while the app is open'}),
    h('p', {class: 'hint', text:
      'Queue a long task: steps run only while the app is open, when you advance ' +
      'them. Every proven step is checkpointed in this install (checksum = ' +
      'corruption detection only); closing or sleeping the app pauses work, and ' +
      'on launch the task resumes from its last proven step — nothing runs while ' +
      'closed. Typed steps note:, draft: and notify: really execute locally. Any ' +
      'other step becomes a recorded proposal awaiting you and is never marked ' +
      'done by the app; send/delete/purchase pause for your review first. The ' +
      'estimated-token / active-time budget is enforced before a step runs ' +
      '(closed-app time excluded); Resume never raises it silently. Daily/weekly ' +
      'tasks reschedule; a run missed while closed is named on launch, then is ' +
      'due. An in-app notification may be shown when a task is done, blocked, ' +
      'awaiting review, or holding a proposal for you. OS notifications depend on ' +
      'permission and availability.'}),
    h('label', {}, 'Title ', titleInput),
    stepsInput,
    h('label', {}, 'Estimated-token budget ', tokensInput),
    h('label', {}, 'Active-time budget (minutes) ', minutesInput),
    h('label', {}, 'Schedule ', scheduleSelect),
    h('div', {class: 'row'}, addBtn, runQueueBtn),
    status,
    saveWarning,
    corruptActions,
    list,
    preview);
}
