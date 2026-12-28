/**
 * "How much time is left on the timer?" for Kevo's countdown timers.
 * The agent keeps each timer's end time; this file only recognises the question and words the answer.
 */
import { bareRequest } from './kevo-fun';

export interface RunningTimer {
  endsAt: number;
  /** "5 minutes", as said when the timer was set. */
  label: string;
  /** Set for "remind me in 10 minutes to call Sam". */
  about?: string;
  /** Set for "set a timer for 30 minutes for the laundry". */
  name?: string;
}

/**
 * "how much time is left on the timer", "how much time left on my timer", "how long is left on the timer",
 * "how long until the timer goes off", "time left on the timer", "how much longer on the timer",
 * "timer status", "is a timer running", "are any timers running". The word timer is required: a bare "how much time is left" may be the Pomodoro or the day.
 */
export function isTimerLeftRequest(lower: string): boolean {
  const said = bareRequest(lower.replace(/[\u2018\u2019]/g, "'"));
  if (/\b(?:sleep|focus|pomodoro)\b/.test(said)) return false;
  return (
    /^(?:how much (?:time|longer)|how long|how many (?:minutes|seconds))(?: is| do i have)?(?: (?:left|remaining|to go))? (?:on|for|in) (?:the|my|that) timers?$/.test(said) ||
    /^(?:how much time|how long)(?: is)? (?:left|remaining)(?: on| for| in) (?:the|my|that) timers?$/.test(said) ||
    /^how long (?:until|till|before) (?:the|my|that) timer (?:goes off|is done|ends|rings)$/.test(said) ||
    /^(?:what's |what is )?(?:the )?time (?:left|remaining) (?:on|for|in) (?:the|my|that) timers?$/.test(said) ||
    /^(?:timer status|(?:what's|what is) (?:the|my) timer at)$/.test(said) ||
    /^(?:is (?:there )?(?:a|any|the|my) timer|are (?:there )?(?:(?:any|the|my) )?timers|do i have (?:a timer|any timers?)) (?:currently )?running(?: now)?$/.test(said)
  );
}

function spokenLength(ms: number): string {
  const total = Math.max(1, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const part = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;
  const parts: string[] = [];
  if (h) parts.push(part(h, 'hour'));
  if (m) parts.push(part(m, 'minute'));
  if (s && !h) parts.push(part(s, 'second'));
  return parts.join(' and ');
}

/** The spoken answer: nothing running, one timer, or the soonest first. */
export function formatTimersLeft(timers: RunningTimer[], now: number): string {
  const running = timers.filter((t) => t.endsAt > now).sort((a, b) => a.endsAt - b.endsAt);
  if (!running.length) return 'There is no timer running.';
  const one = (t: RunningTimer) =>
    t.about
      ? `${spokenLength(t.endsAt - now)} until your reminder to ${t.about}`
      : `${spokenLength(t.endsAt - now)} left on your ${t.name ? `${t.name} ` : `${t.label} `}timer`;
  if (running.length === 1) return `${one(running[0])}.`;
  return `${running.length} timers: ${running.map(one).join('; ')}.`;
}
