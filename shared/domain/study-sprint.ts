// Study Sprint + 90-Day Reset — original engine adopted from a Dec 26
// short-form study-challenge study (patterns only; no creator text, look,
// journal pages, or income claims copied). Local only: state lives in the
// caller's storage, nothing is fetched, sent, or synced.
//
// Honest framing is built in, not bolted on: ten days can change what you
// notice and practise; it does not transform a life, and "disappear" here
// means fewer distractions — never cutting off people, duties, or help.

export interface StudyTopic {
  id: string;
  title: string;
  /** One original micro-lesson, readable in about two minutes. */
  lesson: string;
  /** One concrete practice for today. */
  practice: string;
  /** One journal question. */
  journal: string;
  /** What counts as proof the day happened. */
  proof: string;
}

export const STUDY_TOPICS: StudyTopic[] = [
  {
    id: 'persuasion',
    title: 'How persuasion works',
    lesson:
      'People decide with shortcuts: who is speaking, what others are doing, ' +
      'what feels scarce, and whether they already said yes to something small. ' +
      'None of these prove a claim is true. Naming the shortcut in an advert, ' +
      'a pitch, or your own argument is the first defence — and the first ' +
      'step to communicating honestly instead of manipulatively.',
    practice:
      'Take one message trying to move you today (ad, post, request). Label ' +
      'which shortcut it uses, then rewrite its claim with only the evidence.',
    journal: 'Where do I use pressure instead of reasons — and what would the honest version sound like?',
    proof: 'One labelled message and its evidence-only rewrite, saved to today’s log.',
  },
  {
    id: 'ai-tools',
    title: 'Working with AI tools',
    lesson:
      'An AI answer is a draft, not a verdict. Good prompts name the goal, ' +
      'the audience, the constraints, and what a good result looks like; good ' +
      'users then check facts against a source they trust. The skill is not ' +
      'the prompt — it is knowing what to ask, what to verify, and what to ' +
      'never hand over (passwords, private documents, final judgement).',
    practice:
      'Use the prompt builder below for one real task, run it wherever you ' +
      'normally ask, then verify one factual claim in the reply yourself.',
    journal: 'Which of my weekly tasks should a tool draft, and which must stay mine?',
    proof: 'One built prompt plus the claim you verified and how.',
  },
  {
    id: 'nervous-system',
    title: 'Stress and your nervous system',
    lesson:
      'Stress is a body state before it is a thought: tight jaw, shallow ' +
      'breath, racing pulse. You cannot argue a body out of alarm, but you ' +
      'can signal safety — slow exhale, cold water, a walk, naming what you ' +
      'feel. Knowing your early signals and your triggers turns a spiral ' +
      'into a sequence you can interrupt. This is education, not treatment; ' +
      'persistent distress deserves a professional, not an app.',
    practice:
      'Log one trigger today: what happened, what your body did first, and ' +
      'one regulation step you tried (breath, walk, pause, prayer, call).',
    journal: 'What are my three earliest stress signals, and what reliably settles me?',
    proof: 'One trigger log entry with a regulation step tried.',
  },
  {
    id: 'money',
    title: 'Money basics',
    lesson:
      'Three ideas carry most of personal finance: spend less than arrives, ' +
      'keep a buffer for shocks, and let compound growth work for you ' +
      'instead of against you (that is what interest on debt does). A budget ' +
      'is just naming where money goes before it goes. Investing basics: ' +
      'diversify, mind fees, match the horizon, and distrust any return ' +
      'promised as certain.',
    practice:
      'Run the compound calculator below twice: once as saving, once as ' +
      'debt at the same rate. Then write your real monthly in/out in one line each.',
    journal: 'What is my buffer today, in weeks of expenses — and what would one more week take?',
    proof: 'Both calculator results and your one-line in/out, in today’s log.',
  },
  {
    id: 'stoicism',
    title: 'Stoic resilience',
    lesson:
      'The old Stoic split still works: some things are up to us (judgement, ' +
      'effort, response), most are not (other people, outcomes, the past). ' +
      'Energy spent on the second list is worry; energy spent on the first ' +
      'is work. Calm is not passivity — it is refusing to pay twice for the ' +
      'same event, once in fact and once in rumination.',
    practice:
      'On paper, make two columns: “up to me” and “not up to me”. Sort a ' +
      'fictional worry, then name the smallest action from the “up to me” column.',
    journal: 'What am I treating as mine that is not — and what is mine that I am neglecting?',
    proof: 'One sorted worry and the action taken from the “up to me” column.',
  },
  {
    id: 'communication',
    title: 'Clear communication',
    lesson:
      'Clear speech has a shape: observation, impact, request. “When X ' +
      'happens, Y is the effect on me; could we Z?” Boundaries use the same ' +
      'shape plus a consequence you control. Confidence is mostly ' +
      'preparation: know your one sentence before the conversation, say it ' +
      'early, and let silence do some of the work.',
    practice:
      'Build one boundary or request script below for a real conversation, ' +
      'and say the first sentence out loud once.',
    journal: 'Which conversation am I avoiding, and what is my one honest sentence for it?',
    proof: 'One written script, rehearsed aloud.',
  },
  {
    id: 'values',
    title: 'Self-awareness and values',
    lesson:
      'Values are visible in calendars and receipts, not in intentions. ' +
      'Audit where last week’s hours and money actually went and you have ' +
      'your current values; the gap to the values you claim is the work. ' +
      'Journaling helps because it makes the audit regular and the ' +
      'questions better: not “why am I like this?” but “what did I choose, ' +
      'and what will I choose next time?”',
    practice:
      'Choose and rank three values (for example: honesty, rest, learning). ' +
      'Check a fictional day against them: one kept, one missed, one adjustment.',
    journal: 'Who am I becoming by repetition — and is that who I mean to become?',
    proof: 'Ranked values plus the kept/missed/adjustment lines.',
  },
];

export interface SprintDay {
  day: number;
  topicId: string | null;
  title: string;
  focus: string;
}

/** 10 days: 7 topics, then integrate, review, prove. */
export const SPRINT_10: SprintDay[] = [
  ...STUDY_TOPICS.map((t, i) => ({
    day: i + 1, topicId: t.id, title: t.title,
    focus: 'Learn the lesson, do the practice, answer the journal question.',
  })),
  {day: 8, topicId: null, title: 'Integrate', focus: 'Pick the two topics that bit hardest. Re-do their practices on a real situation today.'},
  {day: 9, topicId: null, title: 'Review', focus: 'Re-read your eight log entries. Mark what changed, what did not, and what surprised you.'},
  {day: 10, topicId: null, title: 'Prove and choose', focus: 'Write your proof page: evidence from the ten days, then choose one habit to carry into the next 90.'},
];

/**
 * 15-day variant seen in the same creator family and in wider circulation
 * (labelled adjacent, not the sent video): each theme gets room to breathe.
 */
export const SPRINT_15: SprintDay[] = [
  {day: 1, topicId: 'persuasion', title: 'Human psychology I', focus: 'Shortcuts and biases in your own decisions.'},
  {day: 2, topicId: 'persuasion', title: 'Human psychology II', focus: 'Spot the shortcuts aimed at you.'},
  {day: 3, topicId: 'persuasion', title: 'Human psychology III', focus: 'Honest influence: reasons over pressure.'},
  {day: 4, topicId: 'money', title: 'Money I', focus: 'In, out, buffer.'},
  {day: 5, topicId: 'money', title: 'Money II', focus: 'Compound growth and debt.'},
  {day: 6, topicId: 'communication', title: 'Communication I', focus: 'Observation, impact, request.'},
  {day: 7, topicId: 'communication', title: 'Communication II', focus: 'Boundaries and confident delivery.'},
  {day: 8, topicId: 'nervous-system', title: 'Body and nerves I', focus: 'Signals and triggers.'},
  {day: 9, topicId: 'nervous-system', title: 'Body and nerves II', focus: 'Regulation practice.'},
  {day: 10, topicId: 'ai-tools', title: 'Tools and presence I', focus: 'Prompting with verification.'},
  {day: 11, topicId: 'ai-tools', title: 'Tools and presence II', focus: 'What to delegate, what to keep.'},
  {day: 12, topicId: 'stoicism', title: 'Resilience I', focus: 'The control split.'},
  {day: 13, topicId: 'stoicism', title: 'Resilience II', focus: 'Calm under challenge.'},
  {day: 14, topicId: 'values', title: 'The life you want I', focus: 'Values audit.'},
  {day: 15, topicId: 'values', title: 'The life you want II', focus: 'Proof page and next habit.'},
];

export interface ResetPhase {
  id: string;
  title: string;
  prompt: string;
}

/** 90-day reset structure (original wording; journal-product pattern only). */
export const RESET_90_PHASES: ResetPhase[] = [
  {id: 'audit', title: 'Life audit', prompt: 'Rate health, work, money, relationships, faith/meaning, and rest 1–10. One honest line each.'},
  {id: 'vision', title: 'Vision', prompt: 'Describe the person you are becoming in 90 days: habits, work, and how a normal day looks.'},
  {id: 'habits', title: 'Choose habits', prompt: 'Pick at most three tiny daily habits. Tiny and daily beats large and occasional.'},
  {id: 'growth-skill', title: 'Growth skill', prompt: 'Choose one skill to build this season and the weekly practice that builds it.'},
  {id: 'income', title: 'Income goal', prompt: 'Name a money goal and the honest path to it. No promised figures — a plan you control.'},
  {id: 'monthly-focus', title: 'Monthly focus', prompt: 'One focus per month: month 1 foundation, month 2 build, month 3 prove.'},
  {id: 'daily', title: 'Daily page', prompt: 'Each day: top task, habit ticks, one line of gratitude or learning, tomorrow’s first step.'},
  {id: 'weekly-proof', title: 'Weekly proof', prompt: 'Each week: what evidence says you are changing? Numbers, artefacts, kept promises.'},
];

/** Year-reset questions (original set, same pattern as the creator family). */
export const YEAR_RESET_QUESTIONS: string[] = [
  'What did this year teach me that I keep forgetting?',
  'What am I carrying that I should put down before the new year?',
  'Which habit quietly shaped my days, for good or ill?',
  'Who helped me grow, and have I thanked them?',
  'What would I attempt if I trusted my own consistency?',
  'What does “enough” look like for money, work, and rest next year?',
  'What is the one change that would make the others easier?',
];

export const CHECKLIST_CATEGORIES = [
  'Body and health', 'Mind and learning', 'Money', 'Work and craft',
  'People and home', 'Faith and meaning', 'Rest and joy',
] as const;

/** Build an N-item "unrecognisable by December" style checklist skeleton. */
export function checklistSkeleton(total: 30 | 50): {category: string; slots: number}[] {
  const base = Math.floor(total / CHECKLIST_CATEGORIES.length);
  let rest = total - base * CHECKLIST_CATEGORIES.length;
  return CHECKLIST_CATEGORIES.map((category) => ({
    category, slots: base + (rest-- > 0 ? 1 : 0),
  }));
}

// ---- Claim checks: the hype, named plainly -------------------------------

export interface ClaimCheck { claim: string; verdict: string; }

export const CLAIM_CHECKS: ClaimCheck[] = [
  {
    claim: '“People won’t recognise who you become in 10 days.”',
    verdict: 'Overstated. Ten days can change what you notice and start a practice; identity changes by repetition over months. The sent video itself concedes this in its closing line.',
  },
  {
    claim: '“Disappear” to transform.',
    verdict: 'Useful only as fewer distractions. Cutting off people, duties, or support is not a study method and can do harm. Keep your people; mute the noise.',
  },
  {
    claim: 'Income ladders in creator stories ($0 → $12k in six months).',
    verdict: 'Unverified marketing narrative from the same account family, ending in a product pre-order. Treat as advertising, not evidence or a forecast for you.',
  },
  {
    claim: '“Comment a keyword and I’ll DM the link.”',
    verdict: 'Engagement bait that feeds the algorithm and a waitlist. Nothing here needs it: the plan above is complete and free.',
  },
  {
    claim: 'A journal/product is required to change.',
    verdict: 'Structure helps; the product is optional. Every page pattern (audit, habits, daily, weekly proof) is built into this panel and your daily log.',
  },
];

// ---- Practice tools -------------------------------------------------------

export function compoundGrowth(principal: number, monthly: number, annualRatePct: number, years: number): {future: number; contributed: number; growth: number} {
  const r = annualRatePct / 100 / 12;
  const n = Math.max(0, Math.round(years * 12));
  let balance = principal;
  for (let i = 0; i < n; i++) balance = balance * (1 + r) + monthly;
  const contributed = principal + monthly * n;
  return {future: balance, contributed, growth: balance - contributed};
}

export function buildPrompt(goal: string, audience: string, constraints: string, goodLooksLike: string): string {
  const lines = [
    `Goal: ${goal.trim()}`,
    audience.trim() ? `Audience: ${audience.trim()}` : '',
    constraints.trim() ? `Constraints: ${constraints.trim()}` : '',
    goodLooksLike.trim() ? `A good result: ${goodLooksLike.trim()}` : '',
    'Flag anything you are unsure about instead of guessing.',
  ].filter(Boolean);
  return lines.join('\n');
}

export function boundaryScript(observation: string, impact: string, request: string): string {
  return `When ${observation.trim()}, ${impact.trim()}. Could we ${request.trim()}?`;
}

export const PERSUASION_SHORTCUTS = [
  'authority', 'social proof', 'scarcity', 'reciprocity',
  'consistency (small yes first)', 'liking', 'urgency',
] as const;

export const VALUE_WORDS = [
  'faith', 'family', 'health', 'learning', 'honesty', 'service',
  'craft', 'freedom', 'friendship', 'rest', 'courage', 'generosity',
] as const;

// ---- Sprint state ---------------------------------------------------------

export interface SprintState {
  plan: 10 | 15;
  startedOn: string; // ISO date
  doneDays: number[];
  notes: Record<number, string>;
}

export function emptySprint(plan: 10 | 15 = 10, today = new Date()): SprintState {
  return {plan, startedOn: today.toISOString().slice(0, 10), doneDays: [], notes: {}};
}

export function planDays(plan: 10 | 15): SprintDay[] {
  return plan === 15 ? SPRINT_15 : SPRINT_10;
}

/** Current day = first unfinished day, so a missed day resumes, never resets. */
export function currentDay(state: SprintState): SprintDay | null {
  const done = new Set(state.doneDays);
  return planDays(state.plan).find((d) => !done.has(d.day)) ?? null;
}

export function completeDay(state: SprintState, day: number, note = ''): SprintState {
  const doneDays = [...new Set([...state.doneDays, day])].sort((a, b) => a - b);
  const notes = {...state.notes};
  if (note.trim()) notes[day] = note.trim();
  return {...state, doneDays, notes};
}

export function sprintProgress(state: SprintState): {done: number; total: number; finished: boolean} {
  const total = planDays(state.plan).length;
  const done = state.doneDays.filter((d) => d >= 1 && d <= total).length;
  return {done, total, finished: done >= total};
}

export function topicFor(day: SprintDay): StudyTopic | null {
  return STUDY_TOPICS.find((t) => t.id === day.topicId) ?? null;
}

/** Markdown receipt for today’s log — proof, not a promise. */
export function dayReceipt(state: SprintState, day: SprintDay, note: string): string {
  const topic = topicFor(day);
  const p = sprintProgress(state);
  return [
    `## Study Sprint · Day ${day.day}/${p.total} — ${day.title}`,
    topic ? `Practice: ${topic.practice}` : `Focus: ${day.focus}`,
    topic ? `Journal: ${topic.journal}` : '',
    note.trim() ? `My note: ${note.trim()}` : '',
    `Progress recorded in this receipt: ${p.done}/${p.total} days marked done by you. ` +
      'Device progress may still be pending; practice is not independently verified.',
  ].filter(Boolean).join('\n');
}

export interface CompleteDayResult {
  ok: boolean;
  /** Next state when ok; the untouched previous state when not. */
  state: SprintState;
  /** Plain failure naming what did not happen; null when ok. */
  error: string | null;
}

/** Mark a day done only after its proof receipt commits. The receipt
 *  is captured first; progress is persisted and labelled done only on
 *  success. A rejected capture leaves the previous state untouched
 *  and surfaces the failure — never a silent "done" with no proof. */
export async function completeDayWithProof(
  state: SprintState,
  day: SprintDay,
  note: string,
  capture: (markdown: string) => Promise<void>,
  persist: (next: SprintState) => void,
): Promise<CompleteDayResult> {
  const next = completeDay(state, day.day, note);
  try {
    await capture(dayReceipt(next, day, note));
  } catch (e) {
    return {
      ok: false, state,
      error: `Day ${day.day} was not marked done: the receipt could not be saved ` +
        `(${String(e).replace(/^Error: /, '')}). Your progress is unchanged — try again.`,
    };
  }
  try {
    persist(next);
  } catch (e) {
    return {
      ok: false, state,
      error: `Day ${day.day} receipt was saved to today's log, but progress could not be ` +
        `saved on this device (${String(e).replace(/^Error: /, '')}). ` +
        'The day is not labelled done here.',
    };
  }
  return { ok: true, state: next, error: null };
}

const KEY = 'anf-study-sprint-v1';

export function loadSprint(storage: Pick<Storage, 'getItem'>): SprintState {
  try {
    const raw = storage.getItem(KEY);
    if (!raw) return emptySprint();
    const parsed = JSON.parse(raw) as SprintState;
    if (parsed.plan !== 10 && parsed.plan !== 15) return emptySprint();
    if (!Array.isArray(parsed.doneDays)) return emptySprint();
    return {...emptySprint(parsed.plan), ...parsed, notes: parsed.notes ?? {}};
  } catch { return emptySprint(); }
}

export function saveSprint(storage: Pick<Storage, 'setItem'>, state: SprintState): void {
  storage.setItem(KEY, JSON.stringify(state));
}

/** Voice/chat command recognition for the Desk journey. */
export function studyCommand(text: string): 'today' | 'start10' | 'start15' | 'done' | 'reset90' | null {
  const t = text.toLowerCase();
  if (/\b(90[ -]?day|reset)\b/.test(t) && /\b(start|begin|show|open|plan)\b/.test(t)) return 'reset90';
  if (/\b(start|begin)\b.*\b(15|fifteen)\b/.test(t)) return 'start15';
  if (/\b(start|begin)\b.*\b(study sprint|study challenge|sprint|10|ten)\b/.test(t)) return 'start10';
  if (/\b(study|sprint)\b.*\b(done|complete|finished)\b/.test(t) || /\bmark\b.*\bstudy\b/.test(t)) return 'done';
  if (/\b(today'?s study|study (today|day|sprint)|what.*study)\b/.test(t)) return 'today';
  return null;
}

export function todayLine(state: SprintState): string {
  const day = currentDay(state);
  if (!day) return 'Study Sprint complete: all days are marked done; practice is not independently verified. Choose one habit to carry into the next 90 days.';
  const topic = topicFor(day);
  return `Day ${day.day} of ${state.plan}: ${day.title}. ${topic ? topic.practice : day.focus}`;
}
