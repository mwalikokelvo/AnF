import {h} from '../views/dom';
import {
  CLAIM_CHECKS, RESET_90_PHASES, STUDY_TOPICS, YEAR_RESET_QUESTIONS,
  boundaryScript, buildPrompt, checklistSkeleton, completeDayWithProof,
  compoundGrowth, currentDay, emptySprint, loadSprint, planDays, saveSprint,
  sprintProgress, todayLine, topicFor, type SprintState,
} from '../../../shared/domain/study-sprint';

// Study Sprint + 90-Day Reset panel, wired into the dashboard beside the
// daily habits (the reading-culture home), not a standalone destination.
// State is on this device only; proof receipts go to today's log through
// the same capture path as quick capture. Nothing is fetched or sent.
export function createStudySprintPanel(
  capture: (markdown: string) => Promise<void>,
  notify: (message: string) => void,
) {
  let state: SprintState;
  try { state = loadSprint(localStorage); } catch { state = emptySprint(); }
  const status = h('p', {class: 'hint', role: 'status'});
  const body = h('div', {});

  const persist = () => {
    try { saveSprint(localStorage, state); }
    catch { status.textContent = 'Could not save on this device (storage full or blocked). Progress is not saved.'; }
  };

  const button = (label: string, action: () => void) =>
    h('button', {type: 'button', text: label, onclick: action});

  function render() {
    const p = sprintProgress(state);
    const day = currentDay(state);
    status.textContent =
      `${state.plan}-day sprint · ${p.done}/${p.total} days marked done · ` +
      'resumes where you left off, a missed day never resets you. ' +
      'Ten days changes what you notice; it does not transform a life.';
    body.replaceChildren();

    let armedPlan: 10 | 15 | null = null;
    const switchPlan = (plan: 10 | 15) => {
      // Restarting wipes proven days: require a deliberate second tap.
      if (p.done > 0 && armedPlan !== plan) {
        armedPlan = plan;
        notify(`Tap again to restart as a ${plan}-day sprint — ${p.done} marked day(s) will be cleared. Your log receipts stay.`);
        return;
      }
      state = emptySprint(plan); persist(); render();
    };
    const planRow = h('div', {class: 'row'},
      button('10-day sprint (7 topics)', () => switchPlan(10)),
      button('15-day variant', () => switchPlan(15)),
    );
    body.append(planRow, h('p', {text: day ? todayLine(state) : 'All days are marked done. Practice is not independently verified.'}));

    if (day) {
      const topic = topicFor(day);
      if (topic) {
        body.append(
          h('h4', {text: `Day ${day.day}: ${topic.title}`}),
          h('p', {text: topic.lesson}),
          h('p', {}, h('strong', {text: 'Practice: '}), topic.practice),
          h('p', {}, h('strong', {text: 'Journal: '}), topic.journal),
          h('p', {class: 'hint', text: `Suggested practice evidence: ${topic.proof}`}),
        );
      } else {
        body.append(
          h('h4', {text: `Day ${day.day}: ${day.title}`}),
          h('p', {text: day.focus}),
        );
      }
      const note = h('textarea', {
        'aria-label': 'Your note for today', rows: 3, maxlength: 4000,
        style: 'width:100%', placeholder: 'Optional note — what you did…',
      });
      body.append(note, h('div', {class: 'row'},
        button('Mark day done + save receipt to today’s log', () => {
          // Proof commits first; done is labelled only after it lands.
          // A rejected save keeps the previous state and says so.
          void completeDayWithProof(state, day, note.value, capture,
            (next) => saveSprint(localStorage, next))
            .then((result) => {
              state = result.state;
              notify(result.ok
                ? `Day ${day.day} marked done; receipt saved to today’s log.`
                : result.error!);
              render();
            });
        }),
      ));
    } else {
      body.append(h('p', {text: 'All days are marked done. Carry one habit into the 90-day reset below.'}));
    }

    // Whole plan, visible — nothing held behind a tap.
    const planList = h('ol', {});
    for (const d of planDays(state.plan)) {
      const done = state.doneDays.includes(d.day);
      planList.append(h('li', {text: `${done ? '✓' : '·'} Day ${d.day} — ${d.title}`}));
    }
    body.append(h('details', {}, h('summary', {text: `Full ${state.plan}-day plan`}), planList));

    // Practice tools for the money / AI / communication days.
    const moneyOut = h('p', {class: 'hint', role: 'status'});
    const principal = h('input', {type: 'number', 'aria-label': 'Starting amount', value: 100});
    const monthly = h('input', {type: 'number', 'aria-label': 'Monthly amount', value: 50});
    const rate = h('input', {type: 'number', 'aria-label': 'Annual rate percent', value: 7});
    const years = h('input', {type: 'number', 'aria-label': 'Years', value: 10});
    const promptOut = h('pre', {style: 'white-space:pre-wrap;overflow-wrap:anywhere'});
    const goal = h('input', {'aria-label': 'Prompt goal', placeholder: 'Goal', style: 'width:100%'});
    const audience = h('input', {'aria-label': 'Prompt audience', placeholder: 'Audience', style: 'width:100%'});
    const constraints = h('input', {'aria-label': 'Prompt constraints', placeholder: 'Constraints', style: 'width:100%'});
    const good = h('input', {'aria-label': 'What a good result looks like', placeholder: 'A good result looks like…', style: 'width:100%'});
    const scriptOut = h('p', {role: 'status'});
    const obs = h('input', {'aria-label': 'Observation', placeholder: 'When … (observation)', style: 'width:100%'});
    const impact = h('input', {'aria-label': 'Impact', placeholder: '…the effect on me is…', style: 'width:100%'});
    const request = h('input', {'aria-label': 'Request', placeholder: 'Could we …?', style: 'width:100%'});
    body.append(h('details', {},
      h('summary', {text: 'Practice tools: compound growth · prompt builder · boundary script'}),
      h('h4', {text: 'Compound growth (saving vs debt, same maths)'}),
      h('label', {}, 'Start ', principal), h('label', {}, ' Monthly ', monthly),
      h('label', {}, ' Rate %/yr ', rate), h('label', {}, ' Years ', years),
      button('Calculate', () => {
        const r = compoundGrowth(Number(principal.value) || 0, Number(monthly.value) || 0,
          Number(rate.value) || 0, Number(years.value) || 0);
        moneyOut.textContent =
          `Future value ${r.future.toFixed(2)} · you put in ${r.contributed.toFixed(2)} · ` +
          `growth ${r.growth.toFixed(2)}. As debt at the same rate, that growth is what you would pay.`;
      }),
      moneyOut,
      h('h4', {text: 'Prompt builder (then verify one claim yourself)'}),
      goal, audience, constraints, good,
      button('Build prompt', () => {
        promptOut.textContent = buildPrompt(goal.value, audience.value, constraints.value, good.value);
      }),
      promptOut,
      h('h4', {text: 'Boundary / request script'}),
      obs, impact, request,
      button('Build script', () => {
        scriptOut.textContent = boundaryScript(obs.value, impact.value, request.value);
      }),
      scriptOut,
    ));

    // 90-day reset + year questions + checklists + claim checks: full set.
    const resetList = h('div', {});
    for (const phase of RESET_90_PHASES) {
      const input = h('textarea', {'aria-label': phase.title, rows: 2, maxlength: 2000, style: 'width:100%'});
      resetList.append(h('label', {text: `${phase.title} — ${phase.prompt}`}), input);
    }
    resetList.append(button('Save 90-day reset to today’s log', () => {
      const lines = ['## 90-Day Reset'];
      resetList.querySelectorAll('textarea').forEach((el, i) => {
        const value = (el as HTMLTextAreaElement).value.trim();
        if (value) lines.push(`- **${RESET_90_PHASES[i].title}:** ${value}`);
      });
      if (lines.length === 1) { notify('Write at least one reset line first.'); return; }
      void capture(lines.join('\n'))
        .then(() => notify('90-day reset saved to today’s log.'))
        .catch((e) => notify(String(e).replace(/^Error: /, '')));
    }));
    body.append(h('details', {},
      h('summary', {text: '90-day reset: audit, vision, habits, growth skill, income, monthly focus, daily + weekly proof'}),
      resetList,
    ));

    const yearList = h('ol', {});
    for (const q of YEAR_RESET_QUESTIONS) yearList.append(h('li', {text: q}));
    const checklist = (total: 30 | 50) =>
      checklistSkeleton(total).map((c) => `${c.category}: ${c.slots}`).join(' · ');
    body.append(h('details', {},
      h('summary', {text: 'Year reset: 7 questions · 30/50-things checklists'}),
      yearList,
      h('p', {text: `30 things, by area — ${checklist(30)}`}),
      h('p', {text: `50 things, by area — ${checklist(50)}`}),
      h('p', {class: 'hint', text: 'Fill each slot with one concrete, dated action. A list you cannot schedule is a wish.'}),
    ));

    const claims = h('div', {});
    for (const c of CLAIM_CHECKS) {
      claims.append(h('p', {}, h('strong', {text: c.claim + ' '}), c.verdict));
    }
    body.append(h('details', {},
      h('summary', {text: 'Claim checks: the hype, named plainly'}),
      claims,
      h('p', {class: 'hint', text: `Topics in full: ${STUDY_TOPICS.map((t) => t.title).join(' · ')}.`}),
    ));
  }

  render();
  return h('article', {class: 'callout study-sprint'},
    h('h3', {text: 'Study Sprint — 10 days, 7 topics'}),
    status, body);
}
