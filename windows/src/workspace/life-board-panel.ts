import { h } from '../views/dom';
import {
  DAY_SLOTS, LIFE_AREAS, areaBalance, checkedOn, dateKey,
  energyLine, energyStats, parseLifeBoard, serializeLifeBoard, slotForHour,
  todayStats, toggleCheck, weekHabitCounts, weekKeys, weekRate,
  weeksLeftInYear, yearNumbers, yearWeeks,
  type DaySlot, type LifeArea, type LifeBoardState,
} from '../../../shared/domain/life-board';

// Life Board: the year steered from today, not from resolutions.
// Primary journey on top — vision line, today's energy slider, today's
// habits and tasks by part of day, all checkable and persisted on this
// device. Secondary material (week grid, year goals, balance wheel,
// year in numbers, journal) folds into labelled sections below.
// Every number is computed from the user's own entries; an empty board
// says so instead of showing sample figures. Nothing leaves the device.

const KEY = 'anf_life_board_v1';
const AREA_COLORS: Record<LifeArea, string> = {
  Health: '#7fc97f', Mind: '#7fa8c9', Work: '#c9a87f', Money: '#a8c97f',
  People: '#c97fa8', Faith: '#b79fd9', Creative: '#e0a458', Home: '#8fd0c5',
};
const SLOT_LABEL: Record<DaySlot, string> = {
  morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening',
};

export function createLifeBoardPanel(notify: (text: string) => void) {
  let state: LifeBoardState = parseLifeBoard(null);
  let storageOk = true;
  try { state = parseLifeBoard(localStorage.getItem(KEY)); }
  catch { storageOk = false; }
  const persist = () => {
    try {
      localStorage.setItem(KEY, serializeLifeBoard(state));
      storageOk = true;
    } catch { storageOk = false; }
    storageNote.hidden = storageOk;
  };
  const today = () => dateKey(new Date());
  const uid = () =>
    (globalThis.crypto?.randomUUID?.() ??
      `id-${Date.now()}-${Math.floor(Math.random() * 1e9)}`);

  const storageNote = h('p', { class: 'hint', hidden: true, text:
    'Storage is unavailable here, so changes will not survive closing ' +
    'the app. Nothing was sent anywhere.' });
  storageNote.hidden = storageOk;
  const body = h('div', { class: 'life-board-body' });

  const openFolds = new Set<string>();
  const drafts = new Map<string, string>();
  const fold = (key: string, label: string, ...children: Node[]) => {
    const el = h('details', { class: 'life-board-fold' },
      h('summary', { class: 'life-board-summary', text: label }),
      ...children);
    el.open = openFolds.has(key);
    el.addEventListener('toggle', () => {
      if (el.open) openFolds.add(key); else openFolds.delete(key);
    });
    return el;
  };
  // Unsaved input text survives re-renders (check-offs etc.).
  const keepDraft = (key: string, input: HTMLInputElement | HTMLTextAreaElement) => {
    input.value = drafts.get(key) ?? input.value;
    input.addEventListener('input', () => drafts.set(key, input.value));
    return input;
  };

  function render() {
    const day = today();
    const stats = todayStats(state, day);
    const energy = energyStats(state, day);
    const nowSlot = slotForHour(new Date().getHours());
    body.replaceChildren();

    // --- primary: vision ---
    const visionInput = h('input', {
      type: 'text', maxlength: 280, value: state.vision,
      'aria-label': 'Your vision line for the year',
      placeholder: 'One line for the year you are building…',
      class: 'life-board-vision-input',
    });
    visionInput.addEventListener('change', () => {
      state.vision = visionInput.value.trim().slice(0, 280);
      persist(); render();
    });
    body.append(h('div', { class: 'life-board-vision' },
      state.vision
        ? h('p', { class: 'life-board-vision-line', text: state.vision })
        : h('p', { class: 'hint', text:
            'No vision line yet. Write the year in one line — it sits ' +
            'above today, where resolutions used to.' }),
      visionInput));

    // --- primary: energy slider ---
    const energyValue = h('span', { class: 'life-board-energy-value',
      text: energy.today === null ? '—' : `${energy.today}%` });
    const energyHint = h('p', { class: 'hint', 'aria-live': 'polite', text:
      energy.today === null
        ? 'How much is in the tank today? Slide to record it.'
        : energyLine(energy.today) });
    const slider = h('input', {
      type: 'range', min: 0, max: 100, step: 5,
      value: energy.today ?? 50,
      'aria-label': 'Energy today, percent',
      class: 'life-board-slider',
    });
    slider.addEventListener('input', () => {
      const v = Number(slider.value);
      energyValue.textContent = `${v}%`;
      energyHint.textContent = energyLine(v);
    });
    slider.addEventListener('change', () => {
      state.energy[day] = Number(slider.value);
      persist(); render();
      notify(`Energy recorded: ${slider.value}% for today.`);
    });
    const energyMeta = [
      energy.weekAverage !== null ? `Week average ${energy.weekAverage}%` : '',
      energy.yearAverage !== null ? `Year average ${energy.yearAverage}%` : '',
      energy.bestDay
        ? `Best this week: ${new Date(energy.bestDay + 'T12:00:00')
            .toLocaleDateString(undefined, { weekday: 'short' })}`
        : '',
    ].filter(Boolean).join(' · ');
    body.append(h('div', { class: 'life-board-card' },
      h('div', { class: 'life-board-card-head' },
        h('h4', { text: 'Energy today' }), energyValue),
      slider, energyHint,
      energyMeta ? h('p', { class: 'hint', text: energyMeta }) : ''));

    // --- primary: today's habits ---
    const habitList = h('div', { class: 'life-board-checks' });
    if (!state.habits.length) {
      habitList.append(h('p', { class: 'hint', text:
        'No habits yet. Add the few that carry the year — checking them ' +
        'here is what fills the week grid and the balance wheel.' }));
    }
    for (const habit of state.habits) {
      const box = h('input', { type: 'checkbox',
        'aria-label': `${habit.label} today` });
      box.checked = checkedOn(state, day, habit.id);
      box.addEventListener('change', () => {
        toggleCheck(state, day, habit.id);
        persist(); render();
      });
      const removeHabit = h('button', { type: 'button', text: 'Remove',
        class: 'life-board-btn life-board-btn-quiet',
        'aria-label': `Remove habit ${habit.label}` });
      removeHabit.addEventListener('click', () => {
        state.habits = state.habits.filter((x) => x.id !== habit.id);
        for (const row of Object.values(state.checks)) delete row[habit.id];
        persist(); render();
      });
      habitList.append(h('div', { class: 'life-board-task' },
        h('label', { class: 'life-board-check' }, box,
          h('span', { text: habit.label }),
          h('span', { class: 'life-board-area', text: habit.area })),
        removeHabit));
    }
    const habitName = keepDraft('habit', h('input', { type: 'text', maxlength: 80,
      placeholder: 'New habit, e.g. Read 10 pages',
      'aria-label': 'New habit name', class: 'life-board-text' }));
    const habitArea = areaSelect('Habit area');
    const addHabit = h('button', { type: 'button', text: 'Add habit',
      class: 'life-board-btn' });
    addHabit.addEventListener('click', () => {
      const label = habitName.value.trim();
      if (!label) { notify('Name the habit first.'); return; }
      state.habits.push({ id: uid(), label,
        area: habitArea.value as LifeArea, created: day });
      drafts.delete('habit');
      persist(); render();
    });
    body.append(h('div', { class: 'life-board-card' },
      h('div', { class: 'life-board-card-head' },
        h('h4', { text: "Today's habits" }),
        h('span', { class: 'life-board-count',
          text: `${stats.habitsDone}/${stats.habitsTotal}` })),
      habitList,
      h('div', { class: 'life-board-add' }, habitName, habitArea, addHabit)));

    // --- primary: today's tasks by part of day ---
    const taskCard = h('div', { class: 'life-board-card' },
      h('div', { class: 'life-board-card-head' },
        h('h4', { text: 'Today' }),
        h('span', { class: 'life-board-count',
          text: `${stats.tasksDone}/${stats.tasksTotal} done` })));
    for (const slotName of DAY_SLOTS) {
      const rows = state.tasks.filter(
        (t) => t.date === day && t.slot === slotName);
      taskCard.append(h('div', { class: 'life-board-slot' },
        h('span', { text: SLOT_LABEL[slotName] }),
        slotName === nowSlot
          ? h('span', { class: 'life-board-now', text: 'Now' }) : ''));
      if (!rows.length)
        taskCard.append(h('p', { class: 'hint life-board-empty',
          text: 'Nothing here yet.' }));
      for (const task of rows) {
        const box = h('input', { type: 'checkbox',
          'aria-label': task.text });
        box.checked = task.done;
        box.addEventListener('change', () => {
          task.done = box.checked;
          persist(); render();
        });
        const remove = h('button', { type: 'button', text: 'Remove',
          class: 'life-board-btn life-board-btn-quiet',
          'aria-label': `Remove task ${task.text}` });
        remove.addEventListener('click', () => {
          state.tasks = state.tasks.filter((t) => t.id !== task.id);
          persist(); render();
        });
        taskCard.append(h('div', { class: 'life-board-task' },
          h('label', { class: 'life-board-check' }, box,
            h('span', { class: task.done ? 'life-board-done' : '',
              text: task.text }),
            h('span', { class: 'life-board-area', text: task.area })),
          remove));
      }
    }
    const taskName = keepDraft('task', h('input', { type: 'text', maxlength: 160,
      placeholder: 'Add a task for today',
      'aria-label': 'New task', class: 'life-board-text' }));
    const taskSlot = h('select', { 'aria-label': 'Part of day',
      class: 'life-board-select' },
      ...DAY_SLOTS.map((s) => h('option', { value: s,
        text: SLOT_LABEL[s] })));
    taskSlot.value = nowSlot;
    const taskArea = areaSelect('Task area');
    const addTask = h('button', { type: 'button', text: 'Add task',
      class: 'life-board-btn' });
    addTask.addEventListener('click', () => {
      const label = taskName.value.trim();
      if (!label) { notify('Write the task first.'); return; }
      state.tasks.push({ id: uid(), text: label,
        slot: taskSlot.value as DaySlot,
        area: taskArea.value as LifeArea, date: day, done: false });
      drafts.delete('task');
      persist(); render();
    });
    taskCard.append(h('div', { class: 'life-board-add' },
      taskName, taskSlot, taskArea, addTask));
    const earlier = state.tasks.filter((t) => !t.done && t.date < day);
    if (earlier.length) {
      taskCard.append(h('div', { class: 'life-board-slot' },
        h('span', { text: `Earlier, still open · ${earlier.length}` })));
      for (const task of earlier) {
        const box = h('input', { type: 'checkbox',
          'aria-label': `Finish earlier task ${task.text}` });
        box.addEventListener('change', () => {
          task.done = true; persist(); render();
        });
        const remove = h('button', { type: 'button', text: 'Remove',
          class: 'life-board-btn life-board-btn-quiet',
          'aria-label': `Remove earlier task ${task.text}` });
        remove.addEventListener('click', () => {
          state.tasks = state.tasks.filter((t) => t.id !== task.id);
          persist(); render();
        });
        taskCard.append(h('div', { class: 'life-board-task' },
          h('label', { class: 'life-board-check' }, box,
            h('span', { text: `${task.text} · ${task.date}` }),
            h('span', { class: 'life-board-area', text: task.area })),
          remove));
      }
    }
    body.append(taskCard);

    // --- secondary, folded: week ---
    const counts = weekHabitCounts(state, day);
    const rate = weekRate(state, day);
    const weekGrid = h('div', { class: 'life-board-week' });
    const dayNames = weekKeys(day).map((k) =>
      new Date(k + 'T12:00:00')
        .toLocaleDateString(undefined, { weekday: 'narrow' }));
    weekGrid.append(h('div', { class: 'life-board-week-row life-board-week-head' },
      h('span', { text: '' }),
      ...dayNames.map((d) => h('span', { text: d }))));
    for (const habit of state.habits) {
      weekGrid.append(h('div', { class: 'life-board-week-row' },
        h('span', { class: 'life-board-week-label',
          text: `${habit.label} · ${counts.get(habit.id) ?? 0}/7` }),
        ...weekKeys(day).map((k) => h('span', {
          class: 'life-board-dot' +
            (checkedOn(state, k, habit.id) ? ' life-board-dot-on' : ''),
          'aria-label': `${habit.label} ${k} ` +
            (checkedOn(state, k, habit.id) ? 'done' : 'not done'),
        }))));
    }
    body.append(fold('week',
      `This week${rate === null ? '' : ` · ${rate}% of habit-days so far`}`,
      state.habits.length ? weekGrid
        : h('p', { class: 'hint', text: 'Add a habit above and its week appears here.' })));

    // --- secondary, folded: year goals ---
    const goalList = h('div', {});
    if (!state.goals.some((g) => g.year === Number(day.slice(0, 4))))
      goalList.append(h('p', { class: 'hint', text:
        'No goals for this year yet. A goal with a number — pages, savings, ' +
        'sessions — beats a resolution with none.' }));
    for (const goal of state.goals.filter((g) => g.year === Number(day.slice(0, 4)))) {
      const pct = Math.round(goal.progress / goal.target * 100);
      const step = (delta: number) => {
        goal.progress = Math.min(goal.target,
          Math.max(0, goal.progress + delta));
        persist(); render();
      };
      const minus = h('button', { type: 'button', text: '−1',
        class: 'life-board-btn',
        'aria-label': `Decrease progress on ${goal.text}` });
      minus.addEventListener('click', () => step(-1));
      const plus = h('button', { type: 'button', text: '+1',
        class: 'life-board-btn',
        'aria-label': `Increase progress on ${goal.text}` });
      plus.addEventListener('click', () => step(1));
      const removeGoal = h('button', { type: 'button', text: 'Remove',
        class: 'life-board-btn life-board-btn-quiet',
        'aria-label': `Remove goal ${goal.text}` });
      removeGoal.addEventListener('click', () => {
        state.goals = state.goals.filter((x) => x.id !== goal.id);
        persist(); render();
      });
      goalList.append(h('div', { class: 'life-board-goal' },
        h('div', { class: 'life-board-card-head' },
          h('span', { text: goal.text }),
          h('span', { class: 'life-board-count',
            text: `${goal.progress}/${goal.target} · ${pct}%` })),
        h('progress', { max: goal.target, value: goal.progress,
          'aria-label': `${goal.text} progress`,
          class: 'life-board-progress' }),
        h('div', { class: 'life-board-add' },
          h('span', { class: 'life-board-area', text: goal.area }),
          minus, plus, removeGoal)));
    }
    const goalName = keepDraft('goal', h('input', { type: 'text', maxlength: 160,
      placeholder: 'Year goal, e.g. Books finished',
      'aria-label': 'New goal', class: 'life-board-text' }));
    const goalTarget = h('input', { type: 'number', min: 1, value: 12,
      'aria-label': 'Goal target number', class: 'life-board-number' });
    const goalArea = areaSelect('Goal area');
    const addGoal = h('button', { type: 'button', text: 'Add goal',
      class: 'life-board-btn' });
    addGoal.addEventListener('click', () => {
      const label = goalName.value.trim();
      const target = Math.max(1, Math.floor(Number(goalTarget.value) || 0));
      if (!label) { notify('Name the goal first.'); return; }
      state.goals.push({ id: uid(), text: label,
        area: goalArea.value as LifeArea, target, progress: 0,
        year: Number(day.slice(0, 4)) });
      drafts.delete('goal');
      persist(); render();
    });
    body.append(fold('goals', `Goals of the year · ${state.goals.filter((g) => g.year === Number(day.slice(0, 4))).length}`,
      goalList,
      h('div', { class: 'life-board-add' },
        goalName, goalTarget, goalArea, addGoal)));

    // --- secondary, folded: balance wheel + year weeks ---
    const balance = areaBalance(state, day);
    const withData = balance.filter((b) => b.percent !== null);
    const wheel = h('div', { class: 'life-board-wheel-wrap' });
    if (withData.length) {
      const slice = 360 / LIFE_AREAS.length;
      const stops = balance.map((b, i) => {
        const color = AREA_COLORS[b.area];
        const alpha = b.percent === null ? '22'
          : Math.round(40 + (b.percent / 100) * 215)
              .toString(16).padStart(2, '0');
        return `${color}${alpha} ${i * slice}deg ${(i + 1) * slice}deg`;
      }).join(', ');
      wheel.append(h('div', { class: 'life-board-wheel',
        role: 'img',
        'aria-label': 'Life balance wheel: ' + balance.map((b) =>
          `${b.area} ${b.percent === null ? 'no data' : b.percent + '%'}`)
          .join(', '),
        style: `background:conic-gradient(${stops})` }));
    } else {
      wheel.append(h('p', { class: 'hint', text:
        'The wheel fills in from real checks and goal progress — ' +
        'nothing to show until habits or goals exist.' }));
    }
    const legend = h('div', { class: 'life-board-legend' },
      ...balance.map((b) => h('div', { class: 'life-board-legend-row' },
        h('span', { class: 'life-board-swatch',
          style: `background:${AREA_COLORS[b.area]}` }),
        h('span', { text: b.area }),
        h('span', { class: 'life-board-count',
          text: b.percent === null ? 'no data yet'
            : `${b.percent}% · ${b.basis}` }))));
    const weeks = yearWeeks(state, day);
    const weekCells = h('div', { class: 'life-board-yearweeks',
      'aria-label': 'Weeks of the year, shaded by average energy' },
      ...weeks.map((v, i) => h('span', {
        class: 'life-board-weekcell',
        title: `Week ${i + 1}${v === null ? '' : ` · energy ${v}%`}`,
        style: v === null ? ''
          : `background:rgba(127,201,127,${0.15 + v / 100 * 0.85})`,
      })));
    body.append(fold('balance',
      `Life balance · ${weeksLeftInYear(day)} weeks left this year`,
      wheel, legend,
      h('p', { class: 'hint', text:
        'Each slice is computed from goal progress, or habit checks ' +
        'over the last 28 days. Pale means little data, not failure. ' +
        'Week cells shade by that week’s average energy.' }),
      weekCells));

    // --- secondary, folded: year in numbers ---
    const numbers = yearNumbers(state, day);
    const tiles: [string, string][] = [
      [String(numbers.tasksDone), 'tasks done'],
      [String(numbers.goalsReached), 'goals reached'],
      [String(numbers.habitChecks), 'habit checks'],
      [String(numbers.journalDays), 'days journaled'],
      [String(numbers.goodEnergyDays), 'good-energy days'],
      [numbers.bestHabit ?? '—', 'most-checked habit'],
    ];
    body.append(fold('numbers', `${day.slice(0, 4)} in numbers`,
      h('div', { class: 'life-board-tiles' },
        ...tiles.map(([value, label]) => h('div',
          { class: 'life-board-tile' },
          h('strong', { text: value }),
          h('span', { text: label }))))));

    // --- secondary, folded: journal ---
    const entry = keepDraft('journal', h('textarea', { maxlength: 8000, rows: 4,
      'aria-label': "Today's journal entry",
      placeholder: 'A few honest lines about today…',
      class: 'life-board-journal' }));
    if (!drafts.has('journal')) entry.value = state.journal[day] ?? '';
    const saveEntry = h('button', { type: 'button',
      text: 'Save today’s entry', class: 'life-board-btn' });
    saveEntry.addEventListener('click', () => {
      const value = entry.value.trim();
      drafts.delete('journal');
      if (value) state.journal[day] = value;
      else delete state.journal[day];
      persist(); render();
      notify(value ? 'Journal entry saved on this device.'
        : 'Journal entry cleared.');
    });
    const past = Object.keys(state.journal)
      .filter((k) => k !== day).sort().reverse().slice(0, 7);
    body.append(fold('journal',
      `Journal · ${Object.keys(state.journal).length} ` +
      `day${Object.keys(state.journal).length === 1 ? '' : 's'}`,
      entry, saveEntry,
      ...past.map((k) => h('article', { class: 'life-board-past' },
        h('h5', { text: new Date(k + 'T12:00:00')
          .toLocaleDateString(undefined,
            { weekday: 'short', month: 'short', day: 'numeric' }) }),
        h('p', { text: state.journal[k] })))));
  }

  function areaSelect(label: string) {
    return h('select', { 'aria-label': label, class: 'life-board-select' },
      ...LIFE_AREAS.map((a) => h('option', { value: a, text: a })));
  }

  render();
  const root = h('article', { class: 'callout life-board' },
    h('h3', { text: 'Life Board' }),
    h('p', { class: 'hint', text:
      'The year, steered from today: vision, energy, habits and tasks ' +
      'up top; week, goals, balance, numbers and journal folded below. ' +
      'Everything is stored only on this device.' }),
    storageNote, body);
  return root;
}
