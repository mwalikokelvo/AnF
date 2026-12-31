/**
 * Review & compass panel (dashboard): weekly review wins-first, quarterly
 * compass with last quarter sealed until fresh scores are in, goal tree
 * validation (annual → monthly → weekly), and a brag/work log built from
 * pasted LOCAL git/PR output. No token is asked for, stored, or sent.
 */
import { h } from '../views/dom';
import {
  buildWeeklyReview, CompassSession, compassToMarkdown, COMPASS_AREAS,
  validateGoalTree, goalTreeLines, quarterLabel, compassBaseline, recordCompassScores,
  type Goal, type GoalLevel, type CompassStore,
} from './review-compass';
import { parseLocalWorkLog, workLogToMarkdown } from './brag-document';

const lines = (t: HTMLTextAreaElement) => t.value.split('\n');
const area = (label: string, placeholder: string) =>
  h('textarea', { 'aria-label': label, placeholder, rows: 3, class: 'review-input' });

export function parseGoalLines(text: string): Goal[] {
  return parseGoalLinesChecked(text).goals;
}

export function parseGoalLinesChecked(text: string): { goals: Goal[]; errors: string[] } {
  const errors: string[] = [];
  // One per line:  level period | title | parent title
  // e.g. annual 2027 | Grow in reading
  //      monthly 2027-03 | Finish one book | Grow in reading
  //      weekly 2027-W10 | Read 20 pages | Finish one book
  const goals: Goal[] = [];
  const byTitle = new Map<string, string>();
  text.split('\n').forEach((raw, i) => {
    if (!raw.trim()) return;
    const parts = raw.split('|').map((s) => s.trim());
    const [head, title, parentTitle] = parts;
    const words = (head ?? '').split(/\s+/);
    const [level, period] = words;
    if (parts.length < 2 || parts.length > 3 || words.length !== 2 || !title || !period ||
        !['annual', 'monthly', 'weekly'].includes(level)) {
      errors.push(`Line ${i + 1} is not "level period | title | parent title": ${raw.trim()}`);
      return;
    }
    const id = `g${goals.length + 1}`;
    if (byTitle.has(title.toLowerCase())) {
      errors.push(`Line ${i + 1} repeats a goal title; use distinct titles for parent references.`);
      return;
    }
    goals.push({
      id, title, level: level as GoalLevel, period,
      parentId: parentTitle ? byTitle.get(parentTitle.toLowerCase()) ?? `missing:${parentTitle}` : undefined,
    });
    byTitle.set(title.toLowerCase(), id);
  });
  return { goals, errors };
}

export function createReviewPanel(save: (md: string) => Promise<void>, notify: (t: string) => void) {
  const status = h('p', { role: 'status', class: 'hint' });
  const out = h('pre', { class: 'review-output', hidden: true });
  let lastMd = '';
  let generation = 0;
  let savedGeneration = -1;
  let saving = false;
  let workLogPreview = false;
  const updateSave = () => { saveBtn.disabled = saving || !lastMd || savedGeneration === generation; };
  const show = (md: string, workLog = false) => {
    generation++; lastMd = md; workLogPreview = workLog;
    out.textContent = md; out.hidden = false; updateSave();
  };
  const clearPreview = () => {
    generation++; lastMd = ''; workLogPreview = false;
    out.textContent = ''; out.hidden = true; updateSave();
  };
  const saveBtn = h('button', { text: 'Save to today’s log', type: 'button', disabled: true, onclick: () => {
    if (!lastMd || saving || savedGeneration === generation) return;
    const revision = generation;
    const snapshot = lastMd;
    saving = true; updateSave();
    void (async () => {
      try {
        await save('\n\n' + snapshot);
        if (revision === generation) {
          savedGeneration = revision;
          notify('Saved to today’s log.');
        }
      } catch (e) {
        if (revision === generation) status.textContent = String(e);
      } finally {
        saving = false; updateSave();
      }
    })();
  } });

  // Weekly review — wins field first in the form, wins section first out.
  const wins = area('Wins this week, one per line', 'Wins first — one per line');
  const lessons = area('Lessons', 'Lessons — one per line');
  const misses = area('Misses', 'Misses — after the wins');
  const next = area('Next week focus', 'Next week — one focus per line');
  const weeklyBtn = h('button', { text: 'Build weekly review (wins first)', type: 'button', onclick: () => {
    show(buildWeeklyReview({ weekLabel: new Date().toISOString().slice(0, 10),
      wins: lines(wins), lessons: lines(lessons), misses: lines(misses), nextWeek: lines(next) }));
    status.textContent = 'Wins lead, by construction.';
  } });

  // Quarterly compass — previous scores live in localStorage but are never
  // rendered (not even as placeholders) until fresh scores are submitted.
  const scoreInputs = COMPASS_AREAS.map((a) => {
    const input = h('input', { type: 'number', min: 1, max: 10, step: 1,
      'aria-label': `${a.label} score 1 to 10`, class: 'compass-score' });
    return { area: a, input, row: h('label', { class: 'compass-row' }, a.label, input) };
  });
  const compassBtn = h('button', { text: 'Score fresh, then reveal last quarter', type: 'button', onclick: () => {
    try {
      const fresh: Record<string, number> = {};
      for (const s of scoreInputs) fresh[s.area.id] = Number(s.input.value);
      // Resolve the date and latest store at submission, not panel mount.
      const thisQuarter = quarterLabel();
      let store: CompassStore = {};
      let legacyUndated = false;
      let canStore = true;
      try {
        const stored = JSON.parse(localStorage.getItem('anf-compass-by-quarter') || '{}');
        if (!stored || typeof stored !== 'object' || Array.isArray(stored)) throw new Error('Invalid score history');
        store = stored;
        legacyUndated = localStorage.getItem('anf-compass-previous') !== null;
      } catch { canStore = false; }
      const rows = new CompassSession(compassBaseline(store, thisQuarter)).submitFresh(fresh);
      try {
        if (canStore) localStorage.setItem('anf-compass-by-quarter', JSON.stringify(recordCompassScores(store, thisQuarter, fresh)));
      } catch { canStore = false; }
      show(compassToMarkdown(thisQuarter, rows, legacyUndated));
      status.textContent = (rows.some(r => r.previous !== null) ? 'Fresh scores locked in first — last quarter shown only now.' : 'Fresh scores locked in — no dated comparison for last quarter.') +
        (canStore ? '' : ' Score history could not be saved.');
    } catch (e) {
      clearPreview();
      status.textContent = String(e).replace(/^Error: /, '');
    }
  } });

  // Goals.
  const goalsText = area('Goals, one per line: level period, title, parent title',
    'annual 2027 | Grow in reading\nmonthly 2027-03 | Finish one book | Grow in reading\nweekly 2027-W10 | Read 20 pages | Finish one book');
  goalsText.rows = 4;
  const goalsBtn = h('button', { text: 'Check goal tree', type: 'button', onclick: () => {
    const parsed = parseGoalLinesChecked(goalsText.value);
    const goals = parsed.goals;
    const errors = [...parsed.errors, ...(goals.length ? validateGoalTree(goals) : ['No goals parsed — add one line per goal.'])];
    show(errors.length
      ? '# Goal tree needs fixing\n\n' + errors.map((e) => `- ${e}`).join('\n') + '\n'
      : '# Goal tree · annual → monthly → weekly\n\n' + goalTreeLines(goals).join('\n') + '\n');
    if (errors.length) { lastMd = ''; updateSave(); } // Invalid tree is diagnostic only; it cannot be saved.
    status.textContent = errors.length ? `${errors.length} problem(s) named above.` : 'Every weekly goal hangs from a monthly, every monthly from an annual.';
  } });

  // Brag / work log from local data only.
  const repoInput = h('input', { type: 'text', maxlength: 80, 'aria-label': 'Repository label',
    placeholder: 'Repo label (e.g. AnF)', class: 'review-input' });
  const paste = area('Paste local git log or PR JSON export',
    'Paste local output — no token needed; omit credentials:\ngit log --since="4 weeks ago" --format="%ad %h %s" --date=short\nor: gh pr list --state merged --json number,title,mergedAt');
  paste.rows = 5;
  const invalidateWorkLog = () => {
    if (!workLogPreview) return;
    clearPreview();
    status.textContent = 'Work log input changed. Build again before saving.';
  };
  paste.addEventListener('input', invalidateWorkLog);
  repoInput.addEventListener('input', invalidateWorkLog);
  const bragBtn = h('button', { text: 'Build work log from local data', type: 'button', onclick: () => {
    // A rejected build must not leave an earlier document available to Save.
    clearPreview();
    const result = parseLocalWorkLog(paste.value, repoInput.value.trim() || undefined);
    paste.value = '';
    if (result.repoRejected) {
      repoInput.value = '';
      status.textContent = 'Repository label looked like a credential and was cleared. Build again with a safe label.';
      return;
    }
    if (result.invalidExport) {
      status.textContent = 'Invalid PR JSON export. Nothing is available to save.';
      return;
    }
    const { entries, droppedSecrets, skippedUnmerged, skippedInvalidPrIds } = result;
    if (entries.length) show(workLogToMarkdown(entries, new Date().toISOString().slice(0, 10)), true);
    status.textContent = `${entries.length} item(s) parsed locally.` +
      (droppedSecrets ? ` ${droppedSecrets} credential-looking item(s) skipped.` : '') +
      (skippedUnmerged ? ` ${skippedUnmerged} PR(s) without confirmed merge skipped.` : '') +
      (skippedInvalidPrIds ? ` ${skippedInvalidPrIds} PR(s) with invalid IDs skipped.` : '') +
      (entries.length ? ' Review before saving.' : ' Nothing is available to save.');
  } });

  return h('details', { class: 'dashboard-task-drawer review-panel' },
    h('summary', { text: 'Review & compass — wins first, fresh scores first' }),
    h('h3', { text: 'Weekly review' }), wins, lessons, misses, next, weeklyBtn,
    h('h3', { text: 'Quarterly compass (1–10, scored fresh)' }),
    h('p', { class: 'hint', text: 'Last quarter stays sealed until every fresh score is in — no anchoring.' }),
    ...scoreInputs.map((s) => s.row), compassBtn,
    h('h3', { text: 'Goals · annual → monthly → weekly' }), goalsText, goalsBtn,
    h('h3', { text: 'Brag / work log · local git & PR data only' }),
    h('p', { class: 'hint', text: 'Least privilege: read-only local commands, your paste, parsed on this device. Do not paste credentials. Common credential shapes are filtered, not all secrets. Review before saving.' }),
    repoInput, paste, bragBtn,
    h('div', { class: 'row' }, saveBtn), status, out);
}
