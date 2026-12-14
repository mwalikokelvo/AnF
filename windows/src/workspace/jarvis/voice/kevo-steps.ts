/**
 * Kevo: step-by-step explanations for maths and simple how-tos.
 * Shows the working, one step at a time, waiting for "next", "repeat", "go back".
 * Local only, original implementation.
 */

export interface Step {
  explanation: string;
  result?: string;
}

export interface StepByStepSession {
  query: string;
  steps: Step[];
  current: number;
}

const sessions = new Map<string, StepByStepSession>();

/** A step session ends after this long with no step word (Kelvin approved Dec 13, 2026). */
export const STEP_SESSION_IDLE_MS = 2 * 60_000;
let lastTouched = 0;

/** Records when the open session was last used, on the caller's clock. */
export function touchSession(now: number): void {
  lastTouched = now;
}

/** True when a session is open but nothing touched it for 2 minutes. */
export function sessionIdle(now: number): boolean {
  return sessions.has('current') && now - lastTouched >= STEP_SESSION_IDLE_MS;
}

export function startStepByStep(query: string, steps: Step[]): StepByStepSession {
  const session: StepByStepSession = { query, steps, current: 0 };
  sessions.set('current', session);
  return session;
}

export function nextStep(): string | null {
  const s = sessions.get('current');
  if (!s || s.current >= s.steps.length - 1) return null;
  s.current++;
  return formatCurrentStep(s);
}

export function previousStep(): string | null {
  const s = sessions.get('current');
  if (!s || s.current <= 0) return null;
  s.current--;
  return formatCurrentStep(s);
}

export function currentStep(): string | null {
  const s = sessions.get('current');
  if (!s) return null;
  return formatCurrentStep(s);
}

function formatCurrentStep(s: StepByStepSession): string {
  const step = s.steps[s.current];
  const pos = `Step ${s.current + 1} of ${s.steps.length}`;
  return `${pos}: ${step.explanation}${step.result ? ` → ${step.result}` : ''}. Say next, repeat, or go back.`;
}

const OPERATOR_WORDS: Array<[RegExp, string]> = [
  [/\bmultiplied by\b|\btimes\b|\bx\b|×/g, ' * '],
  [/\bdivided by\b|\bover\b|÷/g, ' / '],
  [/\bplus\b/g, ' + '],
  [/\bminus\b/g, ' - '],
];
const OPERATION_NAMES: Record<string, [string, string]> = {
  '*': ['Multiply', 'by'],
  '/': ['Divide', 'by'],
  '+': ['Add', 'and'],
  '-': ['From', 'take away'],
};

function say(n: number): string {
  return String(Number(n.toFixed(6)));
}

/**
 * The working for plain arithmetic ("2 + 3 * 4", "12 divided by 4 times 3"): one step per operation,
 * multiplication and division first, then addition and subtraction, each left to right.
 * Anything else (words, percentages, how-tos, division by zero) gives no steps, so the caller can pass it on.
 */
export function explainMath(expression: string): Step[] {
  let t = expression
    .toLowerCase()
    .replace(/[?,]|\.$/g, '')
    .replace(/\b(?:explain|show(?: me)? the working(?: for| of)?|step by step|explain the steps(?: for| of)?|steps for|the steps)\b/g, ' ')
    .trim()
    .replace(/^(?:what is|what's|whats|calculate|work out|how much is|for)\s+/, '');
  for (const [re, op] of OPERATOR_WORDS) t = t.replace(re, op);
  const tokens = t.match(/\d+(?:\.\d+)?|[-+*/]|\S+/g) ?? [];
  if (tokens.length < 3 || tokens.length % 2 === 0) return [];
  const nums: number[] = [];
  const ops: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    if (i % 2 === 0) {
      if (!/^\d+(?:\.\d+)?$/.test(tokens[i])) return [];
      nums.push(Number(tokens[i]));
    } else {
      if (!/^[-+*/]$/.test(tokens[i])) return [];
      ops.push(tokens[i]);
    }
  }
  const steps: Step[] = [];
  const apply = (i: number): boolean => {
    const [a, b, op] = [nums[i], nums[i + 1], ops[i]];
    if (op === '/' && b === 0) return false;
    const value = op === '*' ? a * b : op === '/' ? a / b : op === '+' ? a + b : a - b;
    const [verb, joiner] = OPERATION_NAMES[op];
    steps.push({ explanation: `${verb} ${say(a)} ${joiner} ${say(b)}`, result: say(value) });
    nums.splice(i, 2, value);
    ops.splice(i, 1);
    return true;
  };
  for (const first of [['*', '/'], ['+', '-']]) {
    let i = ops.findIndex((op) => first.includes(op));
    while (i >= 0) {
      if (!apply(i)) return [];
      i = ops.findIndex((op) => first.includes(op));
    }
  }
  return steps;
}

/**
 * The working for "N percent (tip) of/on M" ("calculate a 15 percent tip on a 60 dollar restaurant bill step by step",
 * "what is 20% of 80"): turn the percent into a decimal, multiply by the amount, and for a tip add it to the bill.
 * Empty when the sentence is not a percentage of an amount.
 */
export function explainPercent(query: string): Step[] {
  const t = query.toLowerCase().replace(/,/g, '');
  const m = /\b(\d+(?:\.\d+)?)\s*(?:percent|%)\s*(tip\s+)?(?:of|on)\s+(?:a\s+|the\s+)?\$?(\d+(?:\.\d+)?)/.exec(t);
  if (!m) return [];
  const [percent, amount] = [Number(m[1]), Number(m[3])];
  const fraction = percent / 100;
  const part = fraction * amount;
  const steps: Step[] = [
    { explanation: `Turn ${say(percent)} percent into a decimal: ${say(percent)} divided by 100`, result: say(fraction) },
    { explanation: `Multiply ${say(amount)} by ${say(fraction)}`, result: say(part) },
  ];
  if (m[2]) steps.push({ explanation: `Add the tip ${say(part)} to the bill ${say(amount)}`, result: say(amount + part) });
  return steps;
}

/** The whole working in one reply, for when every step is said at once. */
export function allSteps(steps: Step[]): string {
  return steps
    .map((step, i) => `Step ${i + 1} of ${steps.length}: ${step.explanation}${step.result ? ` → ${step.result}` : ''}.`)
    .join(' ');
}

export function getSession(): StepByStepSession | undefined {
  return sessions.get('current');
}

export function clearSession(): void {
  sessions.delete('current');
}
