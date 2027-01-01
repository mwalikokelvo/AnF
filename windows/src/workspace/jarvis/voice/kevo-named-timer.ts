/**
 * Voice "set a timer for 10 minutes called tea".
 * Simple in-memory named timers for the voice path. Local only.
 */

const timers = new Map<string, { endsAt: number; label: string }>();

export function parseNamedTimerRequest(lower: string): { minutes: number; name: string } | null {
  const said = lower.replace(/[.!?]+$/, '').trim().replace(/^kevo[\s,]+/, '');
  const m = said.match(/^(?:set|start) a timer for (\d+) minutes? called (.+)$/);
  if (!m) return null;
  const minutes = parseInt(m[1], 10);
  if (minutes <= 0 || minutes > 1440) return null;
  return { minutes, name: m[2].trim() };
}

export function setNamedTimer(minutes: number, name: string): string {
  const endsAt = Date.now() + minutes * 60 * 1000;
  timers.set(name.toLowerCase(), { endsAt, label: name });
  return `Timer ${name} set for ${minutes} minutes.`;
}

export function getNamedTimer(name: string): string {
  const t = timers.get(name.toLowerCase());
  if (!t) return `No timer named ${name}.`;
  const left = Math.max(0, Math.round((t.endsAt - Date.now()) / 60000));
  return `Timer ${t.label} has ${left} minutes left.`;
}
