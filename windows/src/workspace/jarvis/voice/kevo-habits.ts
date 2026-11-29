/**
 * Kevo Habits: local daily habit tracker.
 * Add, check off, list habits. Inspired by reminder apps.
 */
export interface Habit {
  id: string;
  name: string;
  streak: number;
  lastDone?: number;
}

const habits: Habit[] = [];

export function addHabit(name: string): Habit {
  const id = crypto.randomUUID();
  const habit: Habit = { id, name, streak: 0 };
  habits.push(habit);
  return habit;
}

export function checkHabit(name: string): string {
  const habit = habits.find(h => h.name.toLowerCase() === name.toLowerCase());
  if (!habit) return `No habit named ${name}.`;
  habit.streak += 1;
  habit.lastDone = Date.now();
  return `Checked off ${habit.name}. Streak is now ${habit.streak}.`;
}

export function listHabits(): Habit[] {
  return [...habits];
}

export function formatHabits(list: Habit[]): string {
  if (!list.length) return 'You have no habits yet.';
  return 'Your habits: ' + list.map(h => `${h.name} (streak ${h.streak})`).join(', ') + '.';
}
