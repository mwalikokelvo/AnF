/**
 * Semester desk — syllabus deadline mapper + screen-ask honesty check.
 *
 * Local-first and approve-first: paste a syllabus, review every proposed
 * deadline against its source line, approve only what is right. Nothing is
 * written to any calendar from here; approved deadlines can be downloaded
 * as an .ics file the user imports where they choose. Only approved rows are saved locally; draft text and pending proposals stay in memory.
 *
 * The screen section is deliberately honest about its limits: this panel
 * cannot see the screen. It checks a list of control names the user pastes
 * (as an OS accessibility list or OCR would report them) and shows exactly
 * when AnF would point, label a best guess, ask consent, or refuse.
 */
import { h } from '../views/dom';
import {
  mapSyllabus, approveProposal, rejectProposal, undoDecision,
  setProposalDate, approvedDeadlines, summarizeBook, approvedBook, mergeMappedBook,
  type DeadlineBook,
} from '../../../shared/domain/syllabus-deadlines';
import { planGuideStep, type ScreenControl } from '../../../shared/domain/screen-guide';
import './semester-desk.css';

const STORE_KEY = 'anf-semester-desk-v1';

interface DeskState {
  syllabus: string;
  semesterStart: string;
  semesterEnd: string;
  book: DeadlineBook;
}

function loadState(): DeskState {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DeskState;
      if (parsed && Array.isArray(parsed.book?.proposals)) {
        // Read legacy approved rows without rewriting the old record on load.
        return { syllabus: '', semesterStart: parsed.semesterStart ?? '', semesterEnd: parsed.semesterEnd ?? '',
          book: approvedBook(parsed.book) };
      }
    }
  } catch { /* fresh desk */ }
  return { syllabus: '', semesterStart: '', semesterEnd: '', book: { proposals: [] } };
}

function todayIso(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function icsFor(book: DeadlineBook): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//AnF//Semester Desk//EN'];
  for (const d of approvedDeadlines(book, todayIso())) {
    const stamp = d.date.replace(/-/g, '');
    lines.push(
      'BEGIN:VEVENT',
      `UID:${d.id}@anf.local`,
      d.time
        ? `DTSTART:${stamp}T${d.time.replace(':', '')}00`
        : `DTSTART;VALUE=DATE:${stamp}`,
      `SUMMARY:${d.title.replace(/[,;]/g, ' ')}`,
      `DESCRIPTION:Approved from syllabus line: ${d.sourceLine.replace(/[,;]/g, ' ')}`,
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function createSemesterDeskPanel(notify?: (msg: string) => void): HTMLElement {
  let state = loadState();
  let confirmedBounds = { semesterStart: state.semesterStart, semesterEnd: state.semesterEnd };
  const saveApproved = () => {
    const book = approvedBook(state.book);
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ ...confirmedBounds, book })); } catch { /* private mode */ }
  };
  const say = (msg: string) => { status.textContent = msg; notify?.(msg); };

  const status = h('p', { class: 'semester-status', role: 'status' });
  const syllabusBox = h('textarea', {
    class: 'semester-syllabus', rows: 8,
    'aria-label': 'Paste your syllabus or course outline',
    placeholder: 'Paste your syllabus here — one obligation per line works best.\nArticle review due January 6, 2027 at 4pm\nHomily presentation Jan 12\nFinal exam TBA',
  }) as HTMLTextAreaElement;
  syllabusBox.value = state.syllabus;
  const startInput = h('input', { type: 'date', 'aria-label': 'Semester start' }) as HTMLInputElement;
  const endInput = h('input', { type: 'date', 'aria-label': 'Semester end' }) as HTMLInputElement;
  startInput.value = state.semesterStart;
  endInput.value = state.semesterEnd;

  const proposalsEl = h('div', { class: 'semester-proposals' });
  const approvedEl = h('div', { class: 'semester-approved' });

  function render() {
    proposalsEl.replaceChildren();
    approvedEl.replaceChildren();
    const summary = h('p', { class: 'semester-summary', text: summarizeBook(state.book) });
    proposalsEl.append(summary);
    for (const p of state.book.proposals) {
      const card = h('article', { class: `semester-card is-${p.status}` });
      const when = p.date ? `${p.date}${p.time ? ` · ${p.time}` : ''}` : 'no date yet';
      card.append(
        h('div', { class: 'semester-card-head' },
          h('strong', { text: p.title }),
          h('span', { class: `semester-chip conf-${p.confidence}`, text: p.confidence }),
          h('span', { class: 'semester-chip', text: p.status }),
        ),
        h('p', { class: 'semester-when', text: `${p.kind} · ${when}${p.yearInferred ? ' · year inferred' : ''}` }),
        h('p', { class: 'semester-source', text: `“${p.sourceLine}”` }),
      );
      if (p.flags.length) {
        card.append(h('p', { class: 'semester-flags', text: p.flags.join(' · ') }));
      }
      const actions = h('div', { class: 'semester-actions' });
      if (p.status === 'pending') {
        if (!p.date || p.confidence === 'low') {
          const dateInput = h('input', { type: 'date', 'aria-label': `Date for ${p.title}` }) as HTMLInputElement;
          if (p.date) dateInput.value = p.date;
          actions.append(dateInput, h('button', {
            type: 'button', text: 'Set date',
            onclick: () => {
              const result = setProposalDate(state.book, p.id, dateInput.value);
              state = { ...state, book: result.book }; say(result.reason); render();
            },
          }));
        }
        actions.append(
          h('button', {
            type: 'button', class: 'semester-approve',
            text: p.date && p.flags.some(f => f.includes('time unresolved')) ? 'Approve date only' : p.confidence === 'low' && p.date ? 'Approve — date confirmed' : 'Approve',
            onclick: () => {
              const result = approveProposal(state.book, p.id, { confirmAmbiguous: p.confidence === 'low' });
              state = { ...state, book: result.book };
              if (result.ok) {
                confirmedBounds = { semesterStart: state.semesterStart, semesterEnd: state.semesterEnd };
                saveApproved();
              }
              say(result.reason); render();
            },
          }),
          h('button', {
            type: 'button', text: 'Reject',
            onclick: () => {
              const result = rejectProposal(state.book, p.id);
              state = { ...state, book: result.book }; say(result.reason); render();
            },
          }),
        );
      } else {
        actions.append(h('button', {
          type: 'button', text: 'Undo',
          onclick: () => {
            const result = undoDecision(state.book, p.id);
            state = { ...state, book: result.book };
            if (result.ok && p.status === 'approved') saveApproved();
            say(result.reason); render();
          },
        }));
      }
      card.append(actions);
      proposalsEl.append(card);
    }

    const approved = approvedDeadlines(state.book, todayIso(), state.semesterStart || undefined);
    approvedEl.append(h('h3', { text: 'Approved deadlines' }));
    if (!approved.length) {
      approvedEl.append(h('p', { class: 'semester-empty', text: 'None yet. Approved deadlines land here, in date order.' }));
    }
    for (const d of approved) {
      const bits = [d.date, d.time ?? '', d.week ? `week ${d.week}` : '',
        d.overdue ? 'overdue' : d.daysFromToday === 0 ? 'today' : `in ${d.daysFromToday}d`,
        d.clustered ? 'busy week — 3+ close together' : ''].filter(Boolean);
      approvedEl.append(h('p', { class: `semester-approved-row${d.overdue ? ' is-overdue' : ''}`, text: `${d.title} — ${bits.join(' · ')}` }));
    }
    if (approved.length) {
      approvedEl.append(h('button', {
        type: 'button', text: 'Download approved as .ics',
        onclick: () => {
          const blob = new Blob([icsFor(state.book)], { type: 'text/calendar' });
          const url = URL.createObjectURL(blob);
          const a = h('a', { href: url, download: 'anf-deadlines.ics' });
          document.body.append(a); a.click(); a.remove();
          URL.revokeObjectURL(url);
          say('Downloaded. Import it into the calendar you choose — nothing was sent anywhere.');
        },
      }));
    }
  }

  const mapButton = h('button', {
    type: 'button', class: 'semester-approve', text: 'Map deadlines',
    onclick: () => {
      const mapped = mapSyllabus({
        text: syllabusBox.value,
        semesterStart: startInput.value || undefined,
        semesterEnd: endInput.value || undefined,
      });
      const book = mergeMappedBook(state.book, mapped);
      state = {
        syllabus: syllabusBox.value, semesterStart: startInput.value,
        semesterEnd: endInput.value, book,
      };
      render();
      say(mapped.proposals.length
        ? `Read ${mapped.proposals.length} candidate deadline${mapped.proposals.length === 1 ? '' : 's'}. Each one waits for your word.`
        : 'No deadlines read from that text. Try one obligation per line, with its date.');
    },
  });

  // --- Screen-ask honesty check ---
  const controlsBox = h('textarea', {
    class: 'semester-controls', rows: 5,
    'aria-label': 'Control names reported on screen, one per line',
    placeholder: 'Control names reported on screen, one per line:\nExport\nExport as PDF\nSend\nPassword',
  }) as HTMLTextAreaElement;
  const askInput = h('input', {
    type: 'text', 'aria-label': 'What should AnF point at?',
    placeholder: 'Point at… e.g. Export',
  }) as HTMLInputElement;
  const guideResult = h('div', { class: 'semester-guide-result', role: 'status' });
  const checkButton = h('button', {
    type: 'button', text: 'Check the point',
    onclick: () => {
      const controls: ScreenControl[] = controlsBox.value
        .split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
        .map((label, i) => ({
          id: `listed-${i}`, label,
          rect: { x: 0, y: i * 40, width: 160, height: 32 }, source: 'user-list' as const,
        }));
      const step = planGuideStep('your ask', askInput.value, controls);
      guideResult.replaceChildren(
        h('span', { class: `semester-chip guide-${step.state}`, text: step.state }),
        h('p', { text: step.spoken }),
      );
      if (step.state === 'consent-required') {
        guideResult.append(h('div', { class: 'semester-actions' },
          h('button', {
            type: 'button', class: 'semester-approve', text: 'Yes',
            onclick: () => say('Noted for this step only. This panel never clicks for you.'),
          }),
          h('button', {
            type: 'button', text: 'Not now',
            onclick: () => say('Stopped. Nothing ran.'),
          }),
        ));
      }
    },
  });

  const root = h('section', { class: 'semester-desk', 'aria-label': 'Semester desk' },
    h('h2', { text: 'Semester desk' }),
    h('p', {
      class: 'semester-lede',
      text: 'Paste a syllabus. AnF proposes the deadlines it can read — with the exact line as evidence — and drafts stay in memory. Only approved deadlines are saved on this device.',
    }),
    syllabusBox,
    h('div', { class: 'semester-bounds' },
      h('label', {}, 'Semester start ', startInput),
      h('label', {}, 'Semester end ', endInput),
      mapButton,
    ),
    status,
    proposalsEl,
    approvedEl,
    h('h3', { text: 'Screen ask — point & guide honesty' }),
    h('p', {
      class: 'semester-lede',
      text: 'This panel cannot see your screen, and it will not pretend to. Paste the control names a screen report would list, then ask for one: AnF points only at a reported control, labels a best guess, stops for consent on risky steps, and refuses rather than guessing.',
    }),
    controlsBox,
    h('div', { class: 'semester-bounds' }, askInput, checkButton),
    guideResult,
  );
  render();
  return root;
}
