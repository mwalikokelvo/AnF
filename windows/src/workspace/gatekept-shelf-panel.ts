import {h} from '../views/dom';
import {Bridge, IS_TAURI} from '../core/bridge';
import {
  MODEL_KINDS, POINTS_PLANS, SAFETY_CHECKLIST, SHELF_CATEGORIES,
  analyzeMarket, calibration, cleanText, comparePacket, loadJournal,
  loadQueue, modelRoutes, parseMarketText, pointsMath, researchShortlist,
  saveJournal, saveQueue, shelfRoutes,
  type ModelKind, type PaperEntry, type QueueItem, type ShelfCategory,
} from '../../../shared/domain/gatekept-shelf';

// Gatekept Shelf: three "gatekept websites" in one honest place.
// Everything Shelf (legal routes for every media category), Model Shelf
// (every AI kind routed through what the user has + points math), and
// Market Check (screenshot/text in, PASS-first verdict, paper journal).
// Nothing is fetched, synced, traded, or sent anywhere by this panel.
export function createGatekeptShelfPanel() {
  const status = h('p', {class: 'hint', role: 'status',
    text: 'One shelf for everything, every AI kind, and a market check that can say PASS. Legal routes only; paper only; nothing leaves this device.'});
  const row = (...kids: (Node | string)[]) =>
    h('div', {class: 'row', style: 'display:flex;flex-wrap:wrap;gap:8px;align-items:center'}, ...kids);
  const openUrl = (url: string) => {
    if (IS_TAURI) void Bridge.openUrl(url);
    else window.open(url, '_blank', 'noopener');
  };

  // ---------------------------------------------------------- everything
  let queue: QueueItem[] = [];
  try { queue = loadQueue(localStorage); } catch { queue = []; }
  const titleInput = h('input', {'aria-label': 'Title you want', placeholder: 'Title you want (any category)', maxlength: 160, style: 'flex:1;min-width:180px'});
  const catSelect = h('select', {'aria-label': 'Category'},
    ...SHELF_CATEGORIES.map((c) => h('option', {value: c.id, text: c.label})));
  const routesBox = h('div', {});
  const queueBox = h('div', {});
  const persistQueue = () => {
    try { saveQueue(localStorage, queue); }
    catch { status.textContent = 'Could not save the queue on this device.'; }
  };
  function renderRoutes() {
    const title = cleanText(titleInput.value, 160);
    const cat = catSelect.value as ShelfCategory;
    const note = SHELF_CATEGORIES.find((c) => c.id === cat)?.note ?? '';
    routesBox.replaceChildren(h('p', {class: 'hint', text: note}));
    for (const r of shelfRoutes(title, cat)) {
      const open = h('button', {type: 'button', text: `Open ${r.name}`,
        onclick: () => {
          if (title && !r.search) void navigator.clipboard?.writeText(title).catch(() => {});
          status.textContent = `${r.step}. ${r.cost}. Offline: ${r.offline}.`;
          openUrl(r.url);
        }});
      routesBox.append(row(
        h('span', {style: 'flex:1;min-width:220px', text: `${r.name} [${r.tier}] — ${r.cost}. Offline: ${r.offline}.`}), open));
    }
  }
  function renderQueue() {
    queueBox.replaceChildren();
    if (!queue.length) {
      queueBox.append(h('p', {class: 'hint', text: 'Queue is empty. Add a title above — movies, manga, games, anything.'}));
      return;
    }
    for (const item of queue) {
      const done = h('input', {type: 'checkbox', 'aria-label': `Done ${item.title}`});
      done.checked = item.done;
      done.addEventListener('change', () => { item.done = done.checked; persistQueue(); });
      const use = h('button', {type: 'button', text: 'Find legal routes', onclick: () => {
        titleInput.value = item.title; catSelect.value = item.category; renderRoutes();
      }});
      const remove = h('button', {type: 'button', text: 'Remove', onclick: () => {
        queue = queue.filter((i) => i !== item); persistQueue(); renderQueue();
      }});
      queueBox.append(row(done,
        h('span', {style: 'flex:1;min-width:160px', text: `${item.title} (${item.category})`}), use, remove));
    }
  }
  const findBtn = h('button', {type: 'button', text: 'Find legal routes', onclick: renderRoutes});
  const addQueueBtn = h('button', {type: 'button', text: 'Add to queue', onclick: () => {
    const title = cleanText(titleInput.value, 160);
    if (!title) { status.textContent = 'Type a title first.'; return; }
    queue = [...queue, {title, category: catSelect.value as ShelfCategory, done: false}];
    persistQueue(); queue = loadQueue(localStorage); renderQueue(); renderRoutes();
  }});
  titleInput.addEventListener('keydown', (e) => {
    if ((e as KeyboardEvent).key === 'Enter') renderRoutes();
  });
  catSelect.addEventListener('change', renderRoutes);

  // -------------------------------------------------------------- models
  const kindSelect = h('select', {'aria-label': 'AI kind'},
    ...MODEL_KINDS.map((k) => h('option', {value: k.id, text: k.label})));
  const modelBox = h('div', {});
  function renderModels() {
    modelBox.replaceChildren();
    for (const r of modelRoutes(kindSelect.value as ModelKind)) {
      modelBox.append(row(h('span', {style: 'flex:1;min-width:220px',
        text: `${r.name} [${r.privacy}] — ${r.cost}. ${r.truth}`})));
    }
  }
  kindSelect.addEventListener('change', renderModels);
  const planSelect = h('select', {'aria-label': 'Aggregator plan'},
    ...POINTS_PLANS.map((p, i) => h('option', {value: String(i), text: `${p.name} — $${p.monthlyUsd}/mo`})));
  const perMsg = h('input', {'aria-label': 'Points per message', type: 'number', min: 1, value: 1000, style: 'width:120px'});
  const pointsBox = h('p', {class: 'hint', role: 'status'});
  const renderPoints = () => {
    const m = pointsMath(Number(planSelect.value), Number(perMsg.value));
    pointsBox.textContent = `${m.plan}: ${m.messagesPerPeriod} messages/${m.period}, about ${m.monthlyMessages}/month` +
      (m.costPer1000Messages ? `, $${m.costPer1000Messages.toFixed(2)} per 1,000 messages` : '') +
      `. ${m.verdict} ${m.note} Prices checked Dec 2026 — re-check the official page before paying.`;
  };
  planSelect.addEventListener('change', renderPoints);
  perMsg.addEventListener('input', renderPoints);
  const promptInput = h('textarea', {'aria-label': 'Prompt to compare', maxlength: 4000,
    placeholder: 'One prompt to compare across routes…', style: 'flex:1;min-width:220px;min-height:56px'});
  const compareBtn = h('button', {type: 'button', text: 'Copy compare packet', onclick: () => {
    const packet = comparePacket(promptInput.value, kindSelect.value as ModelKind);
    void navigator.clipboard?.writeText(packet)
      .then(() => { status.textContent = 'Compare packet copied — same prompt, every route, privacy tier labelled.'; })
      .catch(() => { status.textContent = packet; });
  }});

  // -------------------------------------------------------------- market
  let journal: PaperEntry[] = [];
  try { journal = loadJournal(localStorage); } catch { journal = []; }
  const pasteInput = h('textarea', {'aria-label': 'Paste market screenshot text', maxlength: 8000,
    placeholder: 'Paste the market text (or screenshot OCR text): question, Yes 4.9¢, No 96.5¢…',
    style: 'flex:1;min-width:220px;min-height:64px'});
  const questionInput = h('input', {'aria-label': 'Market question', placeholder: 'Market question', maxlength: 240, style: 'flex:1;min-width:200px'});
  const sideSelect = h('select', {'aria-label': 'Side'},
    h('option', {value: 'yes', text: 'Yes'}), h('option', {value: 'no', text: 'No'}));
  const priceInput = h('input', {'aria-label': 'Price in cents', type: 'number', min: 0.1, max: 99.9, step: 0.1, placeholder: '¢', style: 'width:90px'});
  const probInput = h('input', {'aria-label': 'Your probability percent', type: 'number', min: 0, max: 100, step: 1, placeholder: 'Your %', style: 'width:100px'});
  const stakeInput = h('input', {'aria-label': 'Paper stake dollars', type: 'number', min: 0, step: 1, value: 10, style: 'width:100px'});
  const feeInput = h('input', {'aria-label': 'Fee percent', type: 'number', min: 0, max: 50, step: 0.1, value: 0, style: 'width:90px'});
  const evidenceDefs = [
    ['resolutionSource', 'Resolution source known'], ['deadlineKnown', 'Deadline known'],
    ['baseRate', 'Base rate checked'], ['datedSources', 'Dated sources read'],
    ['liquidityOk', 'Liquidity / spread OK'],
  ] as const;
  const evidenceBoxes = evidenceDefs.map(([key, label]) => {
    const box = h('input', {type: 'checkbox', 'aria-label': label});
    return {key, box, el: h('label', {}, box, ` ${label}`)};
  });
  const verdictBox = h('div', {role: 'status'});
  const journalBox = h('div', {});
  const persistJournal = () => {
    try { saveJournal(localStorage, journal); }
    catch { status.textContent = 'Could not save the paper journal on this device.'; }
  };
  const currentInput = () => ({
    question: cleanText(questionInput.value, 240),
    side: sideSelect.value as 'yes' | 'no',
    priceCents: Number(priceInput.value) || 0,
    userProb: probInput.value === '' ? null : Math.max(0, Math.min(100, Number(probInput.value))) / 100,
    stake: Number(stakeInput.value) || 0,
    feePct: Number(feeInput.value) || 0,
    evidence: Object.fromEntries(evidenceBoxes.map(({key, box}) => [key, box.checked])) as
      Record<typeof evidenceDefs[number][0], boolean>,
  });
  function renderVerdict() {
    const v = analyzeMarket(currentInput());
    verdictBox.replaceChildren(
      h('p', {text: `Verdict: ${v.verdict} — market implies ${(v.impliedProb * 100).toFixed(1)}%` +
        (v.edge !== null ? `, your edge ${(v.edge * 100).toFixed(1)}pts` : '') +
        `, evidence ${v.evidenceScore}/5.`}),
      ...v.reasons.map((r) => h('p', {class: 'hint', text: r})),
      h('p', {class: 'hint', text: `Paper math: ${v.shares.toFixed(2)} shares, payout $${v.payoutIfWin.toFixed(2)}, ` +
        `profit if right $${v.profitIfWin.toFixed(2)}` +
        (v.expectedValue !== null ? `, EV $${v.expectedValue.toFixed(2)}` : '') + '.'}),
      h('p', {class: 'hint', text: 'Coach: ' + v.coachQuestions.join(' ')}));
    return v;
  }
  const parseBtn = h('button', {type: 'button', text: 'Read pasted market', onclick: () => {
    const parsed = parseMarketText(pasteInput.value);
    if (parsed.question) questionInput.value = parsed.question;
    const price = sideSelect.value === 'yes' ? parsed.yesCents : parsed.noCents;
    if (price !== null) priceInput.value = String(price);
    status.textContent = parsed.question || price !== null
      ? `Read: “${parsed.question || 'no question found'}” Yes ${parsed.yesCents ?? '?'}¢ / No ${parsed.noCents ?? '?'}¢. Check it before trusting it.`
      : 'Could not read a question or price — type them below.';
    renderVerdict();
  }});
  sideSelect.addEventListener('change', () => {
    const parsed = parseMarketText(pasteInput.value);
    const price = sideSelect.value === 'yes' ? parsed.yesCents : parsed.noCents;
    if (price !== null) priceInput.value = String(price);
  });
  const analyzeBtn = h('button', {type: 'button', text: 'Analyze (paper only)', onclick: renderVerdict});
  const paperBtn = h('button', {type: 'button', text: 'Save to paper journal', onclick: () => {
    const input = currentInput();
    if (!input.question || input.userProb === null || !(input.priceCents > 0)) {
      status.textContent = 'Paper entry needs a question, a price, and your own probability.';
      return;
    }
    journal = [...journal, {question: input.question, side: input.side,
      priceCents: input.priceCents, userProb: input.userProb, stake: input.stake,
      settled: false, won: null}];
    persistJournal(); journal = loadJournal(localStorage); renderJournal(); renderVerdict();
  }});
  function renderJournal() {
    const cal = calibration(journal);
    const shortlist = researchShortlist(journal);
    journalBox.replaceChildren(
      h('p', {class: 'hint', text: cal.note}),
      h('p', {class: 'hint', text: shortlist.length
        ? 'Research shortlist (your open paper entries by edge — research, not picks): ' +
          shortlist.map((e) => `${e.question} [${e.side} ${(e.edge * 100).toFixed(1)}pts]`).join(' · ')
        : 'Research shortlist is empty.'}));
    for (const entry of journal) {
      const label = `${entry.question} — ${entry.side} @ ${entry.priceCents}¢, your ${(entry.userProb * 100).toFixed(0)}%, paper $${entry.stake}` +
        (entry.settled ? ` — settled: ${entry.won ? 'won' : 'lost'}` : '');
      const kids: (Node | string)[] = [h('span', {style: 'flex:1;min-width:200px', text: label})];
      if (!entry.settled) {
        for (const won of [true, false]) {
          kids.push(h('button', {type: 'button', text: won ? 'Settle: won' : 'Settle: lost', onclick: () => {
            entry.settled = true; entry.won = won; persistJournal(); renderJournal();
          }}));
        }
        kids.push(h('button', {type: 'button', text: 'Paper-copy', onclick: () => {
          journal = [...journal, {...entry, settled: false, won: null}];
          persistJournal(); journal = loadJournal(localStorage); renderJournal();
          status.textContent = 'Paper-copied inside your journal. Copying real traders is not a strategy this tool sells.';
        }}));
      }
      kids.push(h('button', {type: 'button', text: 'Remove', onclick: () => {
        journal = journal.filter((e) => e !== entry); persistJournal(); renderJournal();
      }}));
      journalBox.append(row(...kids));
    }
  }

  renderRoutes(); renderQueue(); renderModels(); renderPoints(); renderJournal();
  return h('details', {class: 'gatekept-shelf-panel', open: true},
    h('summary', {text: 'GATEKEPT SHELF — everything, every AI, market check (honest version)'}),
    status,
    h('h4', {text: '1 · Everything Shelf — legal routes for every category'}),
    row(titleInput, catSelect, findBtn, addQueueBtn),
    routesBox,
    h('p', {class: 'hint', text: 'Not here, on purpose: unofficial streaming/torrent/adult destinations. Your own files and public-domain downloads are under “Your own files”.'}),
    h('h4', {text: 'My queue (this device only)'}),
    queueBox,
    h('h4', {text: 'Safety checklist'}),
    ...SAFETY_CHECKLIST.map((s) => h('p', {class: 'hint', text: '• ' + s})),
    h('h4', {text: '2 · Model Shelf — every AI kind, routed honestly'}),
    row(kindSelect),
    modelBox,
    row(planSelect, perMsg),
    pointsBox,
    row(promptInput, compareBtn),
    h('h4', {text: '3 · Market Check — screenshot in, PASS-first verdict, paper only'}),
    row(pasteInput, parseBtn),
    row(questionInput, sideSelect, priceInput, probInput, stakeInput, feeInput),
    row(...evidenceBoxes.map((e) => e.el)),
    row(analyzeBtn, paperBtn),
    verdictBox,
    h('h4', {text: 'Paper journal & calibration (this device only)'}),
    journalBox);
}
