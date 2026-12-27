import {h} from '../views/dom';
import {
  advanceTask, cancelTask, createTask, handoffPacket,
  parseSteps, pauseTask, pickRunnable, recoverOnLaunch, renderTaskText, resumeTask,
  saveCheckpoint, summarizeQueue,
  type BgNotification, type BgState, type BgTask, type ScheduleKind,
} from '../../../shared/domain/background-agent';

// Persistent background agent panel: queue long tasks that survive app
// restart and sleep. Each step writes a checksummed checkpoint to this
// install's storage; on launch interrupted tasks resume from their last
// proven step. Send/delete/purchase steps pause for your review, the
// declared token/time budget is enforced with overruns named, and
// done/blocked/review events go to the app notify surface plus the OS
// notification API while the app is open. Recurring tasks reschedule
// themselves; a missed run while closed is named on launch. The
// handoff packet moves a task to the live loop with budget + receipts.
export function createBackgroundAgentPanel(notify?: (text: string) => void) {
  const now = () => Date.now();
  let corruptReason = '';
  let state: BgState;
  try {
    const recovered = recoverOnLaunch(localStorage, now());
    state = recovered.state;
    corruptReason = recovered.corruptReason;
    for (const n of recovered.notifications) surface(n);
    if (!corruptReason) saveCheckpoint(localStorage, state, now());
  } catch {
    state = {tasks: []};
    corruptReason = 'storage unavailable on this device';
  }

  function surface(n: BgNotification) {
    notify?.(n.message);
    try {
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        new Notification('AnF background task', {body: n.message});
      }
    } catch { /* in-app notify already fired */ }
  }

  const status = h('p', {class: 'hint background-agent-status', role: 'status'});
  const list = h('div', {class: 'background-agent-list'});
  const preview = h('pre', {class: 'background-agent-preview', hidden: true,
    style: 'white-space:pre-wrap;overflow-wrap:anywhere'});

  const persist = () => {
    try { saveCheckpoint(localStorage, state, now()); } catch {
      status.textContent = 'Could not checkpoint on this device (storage full or blocked). Progress is NOT saved.';
    }
  };

  const titleInput = h('input', {type: 'text',
    'aria-label': 'Background task title', placeholder: 'e.g. Research and draft the weekly summary'});
  const stepsInput = h('textarea', {
    'aria-label': 'Background task steps, one per line',
    placeholder: 'One step per line. Prefix send:, delete: or purchase: — those pause for your review.',
    rows: '4', style: 'width:100%'});
  const tokensInput = h('input', {type: 'number', min: '1', step: '100', value: '20000',
    'aria-label': 'Declared token budget'});
  const minutesInput = h('input', {type: 'number', min: '1', step: '10', value: '240',
    'aria-label': 'Declared time budget in minutes'});
  const scheduleSelect = h('select', {'aria-label': 'Background task schedule'},
    h('option', {value: 'once', text: 'Run once'}),
    h('option', {value: 'daily', text: 'Daily'}),
    h('option', {value: 'weekly', text: 'Weekly'}),
    h('option', {value: 'interval', text: 'Every 6 hours'}));

  function taskRow(task: BgTask) {
    const row = h('div', {class: 'row background-agent-task'});
    const label = h('span', {text:
      `${task.title} — ${task.status}, step ${task.cursor}/${task.steps.length}, ` +
      `${task.spentTokens}/${task.budget.maxTokens} tokens` +
      (task.schedule.kind !== 'once' ? `, ${task.schedule.kind}` : '') +
      (task.blockedReason ? ` — ${task.blockedReason}` : '')});
    row.append(label);
    const btn = (text: string, fn: () => void) =>
      h('button', {type: 'button', text, onclick: () => { fn(); persist(); refresh(); }});
    if (task.status === 'queued' || task.status === 'running') {
      row.append(btn('Run next step', () => {
        const r = advanceTask(task, now());
        r.notifications.forEach(surface);
      }));
      row.append(btn('Pause', () => { pauseTask(task, now()); }));
    }
    if (task.status === 'awaiting-review') {
      row.append(btn('Approve and run', () => {
        const r = advanceTask(task, now(), {approveReview: true});
        r.notifications.forEach(surface);
      }));
    }
    if (task.status === 'paused' || task.status === 'blocked') {
      row.append(btn('Resume', () => {
        resumeTask(task, now(), {raiseBudget: {
          maxTokens: task.budget.maxTokens * 2,
          maxMinutes: task.budget.maxMinutes * 2,
        }});
      }));
    }
    if (task.status !== 'done' && task.status !== 'cancelled') {
      row.append(btn('Cancel', () => { cancelTask(task, now()); }));
    }
    row.append(btn('Receipts', () => {
      preview.textContent = renderTaskText(task);
      preview.hidden = false;
    }));
    row.append(btn('Hand to live loop', () => {
      preview.textContent = JSON.stringify(handoffPacket(task), null, 2);
      preview.hidden = false;
      notify?.('Handoff packet shown below — budget, receipts and review gates travel with the task.');
    }));
    return row;
  }

  function refresh() {
    status.textContent = corruptReason
      ? `Background tasks could not be restored: ${corruptReason}. Nothing was invented; add a task to start fresh.`
      : summarizeQueue(state, now()) +
        ' Checkpoints stay in this install; tasks resume after restart or sleep.';
    list.replaceChildren(...state.tasks.map(taskRow));
  }

  const addBtn = h('button', {type: 'button', text: 'Queue background task', onclick: () => {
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
    corruptReason = '';
    titleInput.value = '';
    stepsInput.value = '';
    persist();
    refresh();
  }});

  const runQueueBtn = h('button', {type: 'button', text: 'Run due queue', onclick: () => {
    // One proven step per due task per pass, concurrency-capped queue
    // (already-running tasks plus up to 2 newly picked), then checkpoint.
    const batch = [
      ...state.tasks.filter((t) => t.status === 'running'),
      ...pickRunnable(state, now(), 2),
    ];
    for (const task of batch) {
      const r = advanceTask(task, now());
      r.notifications.forEach(surface);
    }
    persist();
    refresh();
  }});

  refresh();
  return h('details', {class: 'background-agent-panel'},
    h('summary', {text: 'BACKGROUND AGENT — long tasks that survive restart and sleep'}),
    h('p', {class: 'hint', text:
      'Queue a long task and close the app: every step is checkpointed in this ' +
      'install and the task resumes from its last proven step on launch. Steps ' +
      'that send, delete or purchase pause for your review first. The token/time ' +
      'budget you declare is enforced — an overrun stops the task and is named in ' +
      'its receipts. Daily/weekly tasks reschedule themselves; a run missed while ' +
      'the app was closed is named, then runs. You are notified when a task is ' +
      'done, blocked or waiting on you.'}),
    h('label', {}, 'Title ', titleInput),
    stepsInput,
    h('label', {}, 'Token budget ', tokensInput),
    h('label', {}, 'Time budget (minutes) ', minutesInput),
    h('label', {}, 'Schedule ', scheduleSelect),
    h('div', {class: 'row'}, addBtn, runQueueBtn),
    status,
    list,
    preview);
}
