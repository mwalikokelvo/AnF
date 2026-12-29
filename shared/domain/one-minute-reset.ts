// One-Minute Reset — a 60-second reflective ritual. NOT therapy, not
// medical or mental-health care, no diagnosis, no treatment. Original
// wording; inspired by a short video the user shared Dec 28, 2026
// (input diet, feelings as information, small repeated actions, past
// vs present, save-a-reminder). Everything runs on-device; nothing is
// sent anywhere. Crisis signpost is always shown in the panel, and
// self-harm wording in an entry surfaces it, pauses the timer and
// blocks restarting while the wording is present.

export const RESET_DISCLAIMER =
  'One-Minute Reset is a reflective pause, NOT therapy and not medical ' +
  'or mental-health care. It does not diagnose or treat anything. If ' +
  'things feel heavy or unsafe, talk to a trusted person, a counsellor, ' +
  'a doctor, or a faith leader — a minute here is not a substitute.';

export const CRISIS_SIGNPOST =
  'If you might act on thoughts of harming yourself, please reach out ' +
  'now: call your local emergency number, or in the US call/text 988 ' +
  '(Suicide and Crisis Lifeline, 24/7). Elsewhere, findahelpline.com ' +
  'lists helplines by country. You deserve support from a person, ' +
  'not just an app.';

export type Feeling =
  | 'fear' | 'anger' | 'anxiety' | 'sadness' | 'joy' | 'calm' | 'other';

export interface FeelingPrompt {
  feeling: Feeling;
  label: string;
  question: string;
}

// Prompts, not readings: the same feeling can come from the body,
// sleep, illness, or circumstance. The panel says so.
export const FEELING_PROMPTS: FeelingPrompt[] = [
  {feeling: 'fear', label: 'Fear',
   question: 'What here matters enough to feel threatened? Name it plainly.'},
  {feeling: 'anger', label: 'Anger',
   question: 'Which line of yours was crossed, and by what exactly?'},
  {feeling: 'anxiety', label: 'Anxiety',
   question: 'What future scene is your mind rehearsing? What is true in this room, right now?'},
  {feeling: 'sadness', label: 'Sadness',
   question: 'What loss is this pointing at, and what would gentle care look like today?'},
  {feeling: 'joy', label: 'Joy',
   question: 'What fed this? How could it get a little more room this week?'},
  {feeling: 'calm', label: 'Calm',
   question: 'What helped you settle? Note it so you can return to it.'},
  {feeling: 'other', label: 'Something else',
   question: 'Give it your own name. What might it be asking for?'},
];

export interface ResetStep {
  id: 'arrive' | 'name' | 'inputs' | 'action' | 'close';
  title: string;
  seconds: number;
  prompt: string;
}

export const RESET_STEPS: ResetStep[] = [
  {id: 'arrive', title: 'Arrive', seconds: 10,
   prompt: 'Feet on the floor. One slow breath out. Let your shoulders drop.'},
  {id: 'name', title: 'Name the feeling', seconds: 15,
   prompt: 'Pick the closest feeling and answer its question in a few words. A feeling carries information; it is not a verdict on you.'},
  {id: 'inputs', title: 'Check today\u2019s inputs', seconds: 15,
   prompt: 'What has your mind been taking in today — feeds, news, talk, music? Choose one swap for the next hour.'},
  {id: 'action', title: 'One small repeatable action', seconds: 12,
   prompt: 'Motivation comes and goes; repetition is what compounds, for better or worse. Pick one tiny action you can repeat tomorrow.'},
  {id: 'close', title: 'Close in the present', seconds: 8,
   prompt: 'Earlier pages of your life are real, and some hurt. Finish this sentence for today: "Right now, I am\u2026"'},
];

export const RESET_TOTAL_SECONDS =
  RESET_STEPS.reduce((sum, s) => sum + s.seconds, 0); // 60

export function stepAt(elapsedSeconds: number): {
  index: number; step: ResetStep | null; remainingInStep: number;
  done: boolean;
} {
  if (!Number.isFinite(elapsedSeconds) || elapsedSeconds < 0)
    throw new Error('elapsed must be a finite number >= 0');
  let acc = 0;
  for (let i = 0; i < RESET_STEPS.length; i++) {
    const s = RESET_STEPS[i];
    if (elapsedSeconds < acc + s.seconds)
      return {index: i, step: s,
        remainingInStep: Math.ceil(acc + s.seconds - elapsedSeconds),
        done: false};
    acc += s.seconds;
  }
  return {index: RESET_STEPS.length, step: null, remainingInStep: 0,
    done: true};
}

export interface ResetEntry {
  at: string;               // ISO timestamp, supplied by caller
  feeling: Feeling | '';
  feelingNote: string;
  inputSwap: string;
  tinyAction: string;
  presentSentence: string;
  reminder: string;         // the one line kept for a later hard moment
}

const cap = (v: unknown, max: number): string =>
  typeof v === 'string' ? v.trim().slice(0, max) : '';

export function cleanEntry(rawIn: Partial<ResetEntry> | null, at: string): ResetEntry {
  const raw = rawIn ?? {};
  const feelings = FEELING_PROMPTS.map((f) => f.feeling) as string[];
  return {
    at: cap(at, 40),
    feeling: feelings.includes(raw.feeling ?? '')
      ? (raw.feeling as Feeling) : '',
    feelingNote: cap(raw.feelingNote, 280),
    inputSwap: cap(raw.inputSwap, 280),
    tinyAction: cap(raw.tinyAction, 280),
    presentSentence: cap(raw.presentSentence, 280),
    reminder: cap(raw.reminder, 200),
  };
}

// Self-harm wording guard: surfaces the signpost and pauses prompts.
// Deliberately narrow, plain phrases; it never diagnoses or scores risk.
const CRISIS_PHRASES = [
  'kill myself', 'killing myself', 'end my life', 'end my own life',
  'take my own life', 'take my life', 'want to die', 'wish i was dead',
  'wish i were dead', 'better off dead', 'hurt myself', 'hurting myself',
  'harm myself', 'harming myself', 'cut myself', 'self harm',
  'suicide', 'suicidal', 'no reason to live', 'end it all',
  'want to end it', 'dont want to live', 'do not want to live',
  'not want to be alive', 'want to disappear forever',
];

export function crisisWording(text: string): boolean {
  const t = ` ${String(text ?? '').toLowerCase()
    .replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ')} `;
  return CRISIS_PHRASES.some((p) => t.includes(` ${p} `) ||
    t.includes(` ${p}`));
}

export function entryHasCrisisWording(e: ResetEntry): boolean {
  return crisisWording([e.feelingNote, e.inputSwap, e.tinyAction,
    e.presentSentence, e.reminder].join(' '));
}

export function resetReceipt(e: ResetEntry): string {
  const label = FEELING_PROMPTS.find((f) => f.feeling === e.feeling)?.label;
  const lines = [
    `One-Minute Reset — ${e.at || 'undated'}`,
    RESET_DISCLAIMER,
    `Feeling: ${label ?? 'not named'}` +
      (e.feelingNote ? ` — ${e.feelingNote}` : ''),
    `Input swap for the next hour: ${e.inputSwap || '(none chosen)'}`,
    `Tiny repeatable action: ${e.tinyAction || '(none chosen)'}`,
    `Right now, I am\u2026 ${e.presentSentence || '(left blank)'}`,
  ];
  if (e.reminder) lines.push(`Kept reminder: ${e.reminder}`);
  if (entryHasCrisisWording(e)) lines.push('', CRISIS_SIGNPOST);
  return lines.join('\n');
}

export interface ResetHistory {
  entries: ResetEntry[];
  reminder: string;
}

export function parseHistory(json: string | null): ResetHistory {
  try {
    const raw = JSON.parse(json ?? '');
    if (!raw || typeof raw !== 'object' || Array.isArray(raw))
      return {entries: [], reminder: ''};
    const entries = Array.isArray(raw.entries)
      ? raw.entries.slice(-200).map((e: Partial<ResetEntry>) =>
          cleanEntry(e ?? {}, cap(e?.at, 40)))
      : [];
    return {entries, reminder: cap(raw.reminder, 200)};
  } catch {
    return {entries: [], reminder: ''};
  }
}

export function addEntry(h: ResetHistory, e: ResetEntry): ResetHistory {
  return {
    entries: [...h.entries, e].slice(-200),
    reminder: e.reminder || h.reminder,
  };
}

// Consecutive-day count ending today or yesterday (local dates supplied
// as YYYY-MM-DD by the caller). Encouragement only — missing a day is
// not a failure and the UI never says so.
export function resetStreak(dates: string[], today: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today) ||
      Number.isNaN(Date.parse(`${today}T12:00:00Z`))) return 0;
  const days = new Set(dates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) &&
    !Number.isNaN(Date.parse(`${d}T12:00:00Z`))));
  const shift = (d: string, n: number): string => {
    const t = new Date(`${d}T12:00:00Z`);
    t.setUTCDate(t.getUTCDate() + n);
    return t.toISOString().slice(0, 10);
  };
  let cursor = days.has(today) ? today : shift(today, -1);
  if (!days.has(cursor)) return 0;
  let streak = 0;
  while (days.has(cursor)) {
    streak++;
    cursor = shift(cursor, -1);
  }
  return streak;
}
