import { h } from '../../windows/src/views/dom';
import { planWake } from '../../shared/domain/wake-ladder';

// Wake card for Home and Desk. The plan math is the shared wake-ladder core
// (planWake): leave-by is derived only from facts entered here, never
// invented. Scheduling itself is native (AlarmManager setAlarmClock via the
// wakeSet/wakeCancel/wakeStatus bridge); this card reports the native status
// honestly, including when exact-alarm or full-screen permission is missing.

export interface WakeBridge {
  wakeSet?(json: string): string;
  wakeCancel?(session: string): string;
  wakeStatus?(): string;
  wakeOpenExactAlarmSettings?(): void;
  wakeOpenFullScreenSettings?(): void;
  wakeOpenNotificationSettings?(): void;
  wakeOpenBatterySettings?(): void;
}

interface WakeStatus {
  sessionId?: number;
  scheduled?: boolean;
  active?: boolean;
  ringing?: boolean;
  missed?: boolean;
  snoozed?: boolean;
  wakeAt?: number;
  ringAt?: number;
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
  notificationsEnabled?: boolean;
  needsNotificationPermission?: boolean;
  batteryOptimizationIgnored?: boolean;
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
    const { wakeAt, commitmentAt, prep, travel, buffer, plan } = readPlan();
    const parts: string[] = [];
    if (Number.isFinite(wakeAt)) parts.push(`Wake ${fmtDayTime(wakeAt)}`);
    if (Number.isFinite(commitmentAt)) parts.push(`first commitment ${fmtDayTime(commitmentAt)}`);
    if (prep !== undefined) parts.push(`prep ${prep} min`);
    if (travel !== undefined) parts.push(`travel ${travel} min`);
    if (buffer) parts.push(`buffer ${buffer} min`);
    if (plan.leaveBy) parts.push(`leave by ${fmtTime(plan.leaveBy)}`);
    summary.textContent = (parts.length ? parts.join(' · ') + '. ' : '') + plan.summary;
    summary.dataset.state = plan.state;
  };
  // Unsaved edits are never clobbered by a status refresh (navigating
  // Home/Desk, returning from Settings, the other card changing the alarm).
  // A clean card still syncs its inputs from the persisted alarm.
  let dirty = false;
  for (const el of [wakeInput, commitmentInput, prepInput, travelInput, bufferInput, briefingInput]) {
    el.addEventListener('input', () => { dirty = true; paintSummary(); });
    el.addEventListener('change', () => { dirty = true; paintSummary(); });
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

  const notificationButton = h('button', {
    type: 'button', class: 'wake-permission', hidden: true,
    text: 'Allow notifications in Settings',
    onclick: () => {
      if (native?.wakeOpenNotificationSettings) native.wakeOpenNotificationSettings();
      else notify('Open Android Settings > Apps > AnF > Notifications, and allow notifications.');
    },
  });
  const batteryButton = h('button', {
    type: 'button', class: 'wake-permission', hidden: true,
    text: 'Allow unrestricted battery use in Settings',
    onclick: () => {
      if (native?.wakeOpenBatterySettings) native.wakeOpenBatterySettings();
      else notify('Open Android Settings > Apps > AnF > Battery, and allow unrestricted background use.');
    },
  });

  // Cancel is bound to the session this card last displayed, so a stale
  // card cannot cancel a replacement alarm set from the other card.
  let displayedSession: number | undefined;
  let setButtonRef: HTMLButtonElement | undefined;
  let cancelButtonRef: HTMLButtonElement | undefined;
  const applyStatus = (status: WakeStatus, fillInputs: boolean) => {
    if (status.sessionId !== undefined) displayedSession = status.sessionId;
    if (fillInputs && status.wakeAt) {
      wakeInput.value = localInputValue(status.wakeAt);
      commitmentInput.value = status.firstCommitmentAt
        ? localInputValue(status.firstCommitmentAt) : '';
      prepInput.value = status.prepMinutes !== undefined && status.prepMinutes >= 0
        ? String(status.prepMinutes) : '';
      travelInput.value = status.travelMinutes !== undefined && status.travelMinutes >= 0
        ? String(status.travelMinutes) : '';
      bufferInput.value = String(status.bufferMinutes ?? 0);
      briefingInput.value = status.briefing ?? '';
      dirty = false;
      paintSummary();
    }
    if (status.canScheduleExact !== undefined || status.needsExactAlarmPermission !== undefined) {
      exactButton.hidden = !(status.needsExactAlarmPermission || status.canScheduleExact === false);
    }
    if (status.canUseFullScreenIntent !== undefined) {
      fullScreenButton.hidden = status.canUseFullScreenIntent !== false;
    }
    if (status.notificationsEnabled !== undefined) {
      notificationButton.hidden = status.notificationsEnabled !== false;
    }
    if (status.batteryOptimizationIgnored !== undefined) {
      batteryButton.hidden = !(status.active && status.batteryOptimizationIgnored === false);
    }
    if (setButtonRef) setButtonRef.textContent = status.ringing
      ? 'Stop ringing and set new wake alarm' : 'Set wake alarm';
    if (cancelButtonRef) cancelButtonRef.textContent = status.ringing
      ? 'Stop ringing and cancel' : 'Cancel wake alarm';
    if (status.error) {
      statusLine.textContent = status.error;
      return;
    }
    if (status.ringing) {
      statusLine.textContent =
        `Ringing now — stage ${status.stage ?? 'gentle'}, snoozes ${status.snoozes ?? 0} of ${status.maxSnoozes ?? 2}. ` +
        'Tap I\'m awake on the wake screen or notification to stop it.';
    } else if (status.active && status.scheduled && status.wakeAt) {
      statusLine.textContent = status.snoozed && status.ringAt
        ? `Snoozed — rings again at ${fmtTime(status.ringAt)} ` +
          `(planned wake ${fmtDayTime(status.wakeAt)}` +
          (status.leaveBy ? ` · leave by ${fmtTime(status.leaveBy)}` : '') + ').'
        : `Wake alarm set for ${fmtDayTime(status.wakeAt)}` +
          (status.leaveBy ? ` · leave by ${fmtTime(status.leaveBy)}` : '') +
          '. It escalates gentle → spoken briefing → firm → loud repeat until you respond, ' +
          `with at most ${status.maxSnoozes ?? 2} snoozes.`;
    } else if (status.active && status.needsExactAlarmPermission) {
      statusLine.textContent =
        'Wake plan saved but NOT scheduled: exact alarms are not allowed for AnF yet. ' +
        'Allow them in Settings and it will be re-registered.';
    } else if (status.active && status.missed) {
      statusLine.textContent =
        'Wake time passed without ringing. If it was recent it rings now; ' +
        'otherwise set a new wake alarm.';
    } else if (status.active) {
      statusLine.textContent =
        'Wake plan saved but NOT scheduled. Check the permission buttons above, then refresh.';
    } else {
      statusLine.textContent = status.message ??
        'No wake alarm set. The alarm rings on this phone only; wake-from-sleep is not proven until you test it on your device.';
    }
    if (!status.error && status.notificationsEnabled === false) {
      statusLine.textContent +=
        ' Notifications are off, so the wake screen and its actions may not appear.';
    }
    if (!status.error && status.canUseFullScreenIntent === false) {
      statusLine.textContent +=
        ' Full-screen wake screen is not allowed; the alarm rings with a notification instead.';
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
      notificationButton.hidden = true;
      batteryButton.hidden = true;
      return;
    }
    applyStatus(parse(native.wakeStatus()), !dirty);
  };

  const setButton = setButtonRef = h('button', {
    type: 'button', class: 'primary', text: 'Set wake alarm',
    onclick: () => {
      const { wakeAt, commitmentAt, prep, travel, buffer, plan } = readPlan();
      if (!Number.isFinite(wakeAt) || wakeAt <= Date.now()) {
        notify('Choose a wake time in the future.');
        statusLine.textContent = 'Choose a wake time in the future. Existing alarm unchanged.';
        return;
      }
      if (Number.isFinite(commitmentAt) && commitmentAt <= wakeAt) {
        notify('First commitment must be after the wake time.');
        statusLine.textContent = 'First commitment must be after the wake time. Existing alarm unchanged.';
        return;
      }
      const badMinutes = [prep, travel, buffer].some(
        (value) => value !== undefined
          && (!Number.isInteger(value) || value < 0 || value > 1440));
      if (badMinutes) {
        notify('Prep, travel and buffer must be whole minutes between 0 and 1440.');
        statusLine.textContent =
          'Prep, travel and buffer must be whole minutes between 0 and 1440. Existing alarm unchanged.';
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
      if (!status.error) dirty = false;
      applyStatus(status, false);
      notify(status.error ?? status.message ?? 'Wake alarm updated.');
    },
  });
  const cancelButton = cancelButtonRef = h('button', {
    type: 'button', text: 'Cancel wake alarm',
    onclick: () => {
      if (!native?.wakeCancel) {
        notify('Wake alarms need the installed Android app.');
        return;
      }
      const status = parse(native.wakeCancel(
        displayedSession !== undefined ? String(displayedSession) : ''));
      if (!status.error) dirty = false;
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
    notificationButton,
    batteryButton,
    statusLine,
  );
  // Returning from a Settings screen or the notification-permission dialog
  // must repaint permission state without waiting for a manual refresh.
  window.addEventListener('focus', refresh);
  window.addEventListener('anf-wake-refresh', refresh);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refresh();
  });
  refresh();
  return { root, refresh };
}
