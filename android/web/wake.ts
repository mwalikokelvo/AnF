import { h } from '../../windows/src/views/dom';
import { planWake } from '../../shared/domain/wake-ladder';

// Wake card for Home and Desk. The plan math is the shared wake-ladder core
// (planWake): leave-by is derived only from facts entered here, never
// invented. Scheduling itself is native (AlarmManager setAlarmClock via the
// wakeSet/wakeCancel/wakeStatus bridge); this card reports the native status
// honestly, including when exact-alarm or full-screen permission is missing.

export interface WakeBridge {
  wakeSet?(json: string): string;
  wakeCancel?(): string;
  wakeStatus?(): string;
  wakeOpenExactAlarmSettings?(): void;
  wakeOpenFullScreenSettings?(): void;
}

interface WakeStatus {
  scheduled?: boolean;
  active?: boolean;
  ringing?: boolean;
  wakeAt?: number;
  firstCommitmentAt?: number;
  prepMinutes?: number;
  travelMinutes?: number;
  bufferMinutes?: number;
  briefing?: string;
  stage?: string;
  snoozes?: number;
  maxSnoozes?: number;
  planState?: string;
  leaveBy?: number;
  summary?: string;
  canScheduleExact?: boolean;
  needsExactAlarmPermission?: boolean;
  canUseFullScreenIntent?: boolean;
  message?: string;
  error?: string;
}

const fmtTime = (ms: number) =>
  new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const fmtDayTime = (ms: number) =>
  new Date(ms).toLocaleString([], {
    weekday: 'short', month: 'short', day: 'numeric',
    hour: 'numeric', minute: '2-digit',
  });

// datetime-local value in local time (toISOString would shift by timezone).
function localInputValue(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function tomorrowAt(hour: number, minute: number): number {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(hour, minute, 0, 0);
  return d.getTime();
}

export function createWakeCard(native: WakeBridge | undefined, notify: (s: string) => void) {
  const wakeInput = h('input', { type: 'datetime-local', 'aria-label': 'Wake time', class: 'wake-input' });
  const commitmentInput = h('input', { type: 'datetime-local', 'aria-label': 'First commitment', class: 'wake-input' });
  const prepInput = h('input', { type: 'number', min: 0, max: 1440, inputmode: 'numeric', 'aria-label': 'Prep minutes', class: 'wake-input', placeholder: '45' });
  const travelInput = h('input', { type: 'number', min: 0, max: 1440, inputmode: 'numeric', 'aria-label': 'Travel minutes', class: 'wake-input', placeholder: '30' });
  const bufferInput = h('input', { type: 'number', min: 0, max: 1440, inputmode: 'numeric', 'aria-label': 'Buffer minutes', class: 'wake-input', placeholder: '0' });
  const briefingInput = h('input', { type: 'text', maxlength: 600, 'aria-label': 'Spoken briefing', class: 'wake-input', placeholder: 'Optional line read aloud at the briefing stage' });
  wakeInput.value = localInputValue(tomorrowAt(6, 30));
  commitmentInput.value = localInputValue(tomorrowAt(8, 0));

  const summary = h('p', { class: 'wake-summary', role: 'status' });
  const statusLine = h('p', { class: 'muted wake-status', role: 'status' });

  const field = (label: string, input: HTMLElement) =>
    h('label', { class: 'wake-field' }, h('span', { text: label }), input);

  const readPlan = () => {
    const wakeAt = wakeInput.value ? new Date(wakeInput.value).getTime() : NaN;
    const commitmentAt = commitmentInput.value ? new Date(commitmentInput.value).getTime() : NaN;
    const minutes = (el: HTMLInputElement) =>
      el.value.trim() === '' ? undefined : Number(el.value);
    return {
      wakeAt,
      commitmentAt,
      prep: minutes(prepInput),
      travel: minutes(travelInput),
      buffer: minutes(bufferInput) ?? 0,
      plan: planWake({
        wakeAt,
        firstCommitmentAt: Number.isFinite(commitmentAt) ? commitmentAt : undefined,
        prepMinutes: minutes(prepInput),
        travelMinutes: minutes(travelInput),
        bufferMinutes: minutes(bufferInput) ?? 0,
      }),
    };
  };

  const paintSummary = () => {
    const { wakeAt, commitmentAt, prep, travel, plan } = readPlan();
    const parts: string[] = [];
    if (Number.isFinite(wakeAt)) parts.push(`Wake ${fmtDayTime(wakeAt)}`);
    if (Number.isFinite(commitmentAt)) parts.push(`first commitment ${fmtTime(commitmentAt)}`);
    if (prep !== undefined) parts.push(`prep ${prep} min`);
    if (travel !== undefined) parts.push(`travel ${travel} min`);
    if (plan.leaveBy) parts.push(`leave by ${fmtTime(plan.leaveBy)}`);
    summary.textContent = (parts.length ? parts.join(' · ') + '. ' : '') + plan.summary;
    summary.dataset.state = plan.state;
  };
  for (const el of [wakeInput, commitmentInput, prepInput, travelInput, bufferInput]) {
    el.addEventListener('input', paintSummary);
    el.addEventListener('change', paintSummary);
  }
  paintSummary();

  const exactButton = h('button', {
    type: 'button', class: 'wake-permission', hidden: true,
    text: 'Allow exact alarms in Settings',
    onclick: () => {
      if (native?.wakeOpenExactAlarmSettings) native.wakeOpenExactAlarmSettings();
      else notify('Open Android Settings > Apps > AnF > Alarms & reminders, and allow exact alarms.');
    },
  });
  const fullScreenButton = h('button', {
    type: 'button', class: 'wake-permission', hidden: true,
    text: 'Allow full-screen wake screen in Settings',
    onclick: () => {
      if (native?.wakeOpenFullScreenSettings) native.wakeOpenFullScreenSettings();
      else notify('Open Android Settings > Apps > AnF > Full-screen notifications, and allow them.');
    },
  });

  const applyStatus = (status: WakeStatus, fillInputs: boolean) => {
    if (fillInputs && status.wakeAt) {
      wakeInput.value = localInputValue(status.wakeAt);
      if (status.firstCommitmentAt) commitmentInput.value = localInputValue(status.firstCommitmentAt);
      if (status.prepMinutes !== undefined && status.prepMinutes >= 0) prepInput.value = String(status.prepMinutes);
      if (status.travelMinutes !== undefined && status.travelMinutes >= 0) travelInput.value = String(status.travelMinutes);
      if (status.bufferMinutes) bufferInput.value = String(status.bufferMinutes);
      if (status.briefing) briefingInput.value = status.briefing;
      paintSummary();
    }
    exactButton.hidden = !(status.needsExactAlarmPermission || status.canScheduleExact === false);
    fullScreenButton.hidden = status.canUseFullScreenIntent !== false;
    if (status.error) {
      statusLine.textContent = status.error;
      return;
    }
    if (status.ringing) {
      statusLine.textContent =
        `Ringing now — stage ${status.stage ?? 'gentle'}, snoozes ${status.snoozes ?? 0} of ${status.maxSnoozes ?? 2}. ` +
        'Tap I\'m awake on the wake screen or notification to stop it.';
    } else if (status.active && status.scheduled && status.wakeAt) {
      statusLine.textContent =
        `Wake alarm set for ${fmtDayTime(status.wakeAt)}` +
        (status.leaveBy ? ` · leave by ${fmtTime(status.leaveBy)}` : '') +
        '. It escalates gentle → spoken briefing → firm → loud repeat until you respond, ' +
        `with at most ${status.maxSnoozes ?? 2} snoozes.`;
    } else if (status.active && status.needsExactAlarmPermission) {
      statusLine.textContent =
        'Wake plan saved but NOT scheduled: exact alarms are not allowed for AnF yet. ' +
        'Allow them in Settings, then set the alarm again.';
    } else {
      statusLine.textContent = status.message ??
        'No wake alarm set. The alarm rings on this phone only; wake-from-sleep is not proven until you test it on your device.';
    }
  };

  const parse = (raw: string | undefined): WakeStatus => {
    try { return raw ? JSON.parse(raw) as WakeStatus : {}; }
    catch { return { error: 'Wake status could not be read from the Android app.' }; }
  };

  const refresh = () => {
    if (!native?.wakeStatus) {
      statusLine.textContent = 'Wake alarms need the installed Android app. This preview only checks the plan math.';
      exactButton.hidden = true;
      fullScreenButton.hidden = true;
      return;
    }
    applyStatus(parse(native.wakeStatus()), true);
  };

  const setButton = h('button', {
    type: 'button', class: 'primary', text: 'Set wake alarm',
    onclick: () => {
      const { wakeAt, commitmentAt, prep, travel, buffer, plan } = readPlan();
      if (!Number.isFinite(wakeAt) || wakeAt <= Date.now()) {
        notify('Choose a wake time in the future.');
        statusLine.textContent = 'Choose a wake time in the future. Nothing was scheduled.';
        return;
      }
      if (!native?.wakeSet) {
        notify('Wake alarms need the installed Android app.');
        statusLine.textContent = `Preview only — no alarm scheduled. ${plan.summary}`;
        return;
      }
      const status = parse(native.wakeSet(JSON.stringify({
        wakeAt,
        firstCommitmentAt: Number.isFinite(commitmentAt) ? commitmentAt : undefined,
        prepMinutes: prep,
        travelMinutes: travel,
        bufferMinutes: buffer,
        briefing: briefingInput.value.trim(),
      })));
      applyStatus(status, false);
      notify(status.error ?? status.message ?? 'Wake alarm updated.');
    },
  });
  const cancelButton = h('button', {
    type: 'button', text: 'Cancel wake alarm',
    onclick: () => {
      if (!native?.wakeCancel) {
        notify('Wake alarms need the installed Android app.');
        return;
      }
      const status = parse(native.wakeCancel());
      applyStatus(status, false);
      notify(status.message ?? 'Wake alarm cancelled.');
    },
  });
  const refreshButton = h('button', {
    type: 'button', text: 'Refresh status', onclick: refresh,
  });

  const root = h('article', { class: 'callout wake-card', 'aria-label': 'Wake alarm' },
    h('h2', { text: 'Wake alarm' }),
    h('p', { class: 'muted', text: 'Back-timed from your first commitment. Leave-by is derived only from the prep and travel minutes you enter — nothing is guessed. The alarm escalates until you respond; snoozes are capped.' }),
    h('div', { class: 'wake-grid' },
      field('Wake time', wakeInput),
      field('First commitment', commitmentInput),
      field('Prep (minutes)', prepInput),
      field('Travel (minutes)', travelInput),
      field('Buffer (minutes)', bufferInput),
    ),
    field('Spoken briefing (optional)', briefingInput),
    summary,
    h('div', { class: 'row' }, setButton, cancelButton, refreshButton),
    exactButton,
    fullScreenButton,
    statusLine,
  );
  refresh();
  return { root, refresh };
}
