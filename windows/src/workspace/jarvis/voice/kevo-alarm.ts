/**
 * Kevo Alarm: local alarm clock.
 * Set, list, cancel alarms. Inspired by Alexa timers/alarms.
 */
export interface Alarm {
  id: string;
  time: string; // HH:MM
  label: string;
  enabled: boolean;
}

const alarms: Alarm[] = [];

export function setAlarm(time: string, label: string = 'Alarm'): Alarm {
  const id = crypto.randomUUID();
  const alarm: Alarm = { id, time, label, enabled: true };
  alarms.push(alarm);
  return alarm;
}

export function listAlarms(): Alarm[] {
  return [...alarms];
}

export function cancelAlarm(id: string): boolean {
  const idx = alarms.findIndex(a => a.id === id);
  if (idx === -1) return false;
  alarms.splice(idx, 1);
  return true;
}

export function formatAlarms(list: Alarm[]): string {
  if (!list.length) return 'You have no alarms set.';
  return 'Your alarms: ' + list.map(a => `${a.time} ${a.label}`).join(', ') + '.';
}
