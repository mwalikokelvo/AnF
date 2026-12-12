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

export function explainMath(expression: string): Step[] {
  // Simple original step generator for basic arithmetic. Not a full parser.
  // For demo: break into operations.
  const steps: Step[] = [];
  // Placeholder: real implementation would parse and sequence ops.
  steps.push({ explanation: `Starting with ${expression}`, result: 'parsed' });
  steps.push({ explanation: 'Applying operations left to right with precedence', result: 'computed' });
  steps.push({ explanation: 'Final result', result: 'answer' });
  return steps;
}

export function getSession(): StepByStepSession | undefined {
  return sessions.get('current');
}

export function clearSession(): void {
  sessions.delete('current');
}
