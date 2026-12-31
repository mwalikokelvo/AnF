import {habitState, type KnowledgeNote} from './knowledge-data';
import {h} from '../views/dom';
import {draftTasks,dayName,tasksToIcs} from './dashboard-data';
import {buildBragDocument} from './brag-document';
import {createReviewPanel} from './review-panel';
import {createWikiPreviewPanel} from './wiki-preview-panel';
import {createWritingIntegrityPanel} from './writing-integrity-panel';
import {createAiConsentPanel} from './ai-consent-panel';
import {createResearchLoopPanel} from './research-loop-panel';
import {createTrackerHardeningPanel} from './tracker-hardening-panel';
import {createPileTriagePanel} from './pile-triage-panel';
import {createWatchDeskPanel} from './watch-desk-panel';
import {createJustInCasePanel} from './just-in-case-panel';
import {createLegalWatchPanel} from './legal-watch-panel';
import {createEverydayToolsPanel} from './everyday-tools-panel';
import {createStrandedToolsPanel} from './stranded-tools-panel';
import {createStudySprintPanel} from './study-sprint-panel';
import {createJarvisHomePanel} from './jarvis-home-panel';
import {createKitchenPanel} from './kitchen-panel';
import {createLiveLoopPanel} from './live-loop-panel';
import {createSelfImprovePanel} from './self-improve-panel';
import {createConnectorGatewayPanel} from './connector-gateway-panel';
import {createAgentThreatPanel} from './agent-threat-panel';
import {createSessionReceiptPanel} from './session-receipt-panel';
import {createScreenContextPanel} from './screen-context-panel';
import {createComputerUsePanel} from './computer-use-panel';
import {createOfflineReadinessPanel} from './offline-readiness-panel';
import {createOfferConnectorPanel} from './offer-connector-panel';
import {createDebloatDeskPanel} from './debloat-desk-panel';
import {createVoiceStudioPanel} from './voice-studio-panel';
import {createCaptureBoundary} from './boundary-nudge';
import {createDriveSharingPanel} from './drive-sharing-panel';
import {createDesignReviewPanel} from './design-review-panel';
import {createSelfHostPanel} from './self-host-panel';
import {createSevenLayersPanel} from './seven-layers-panel';
import {createStackDeskPanel} from './stack-desk-panel';
import {createMoneyDeskPanel} from './money-desk-panel';
import {createOneMinuteResetPanel} from './one-minute-reset-panel';
import {createWritingDeskPanel} from './writing-desk-panel';
import {createMigrationZeroBillPanel} from './migration-zero-bill-panel';
import {createFreeLearningPanel} from './free-learning-panel';
import {createFreeShelfPanel} from './free-shelf-panel';
import {createBrowserPrivacyPanel} from './browser-privacy-panel';
import {createMeshPresencePanel} from './mesh-presence-panel';
import {createPhoneBrainPanel} from './phone-brain-panel';
import {createFleetHealthPanel} from './fleet-health-panel';
import {createControlRoomPanel} from './control-room-panel';
import {createWindowsQuietPanel} from './windows-quiet-panel';
import {createGatekeptShelfPanel} from './gatekept-shelf-panel';
import {createMeetingCopilotPanel} from './meeting-copilot-panel';
import {createBackgroundAgentPanel} from './background-agent-panel';
import {createModel3dPanel} from './model3d-panel';
import {createGameArenaPanel} from './game-arena-panel';
import {createWorkflowStudioPanel} from './workflow-studio-panel';
import {createDriftGatesPanel} from './drift-gates-panel';
import {createPavedPathsPanel} from './paved-paths-panel';
import {createProcessFolderPanel} from './process-folder-panel';
import {createFreshProbePanel} from './fresh-probe-panel';
import {PomodoroSession, playChime} from './pomodoro';
import {auditVaultHealth, vaultHealthToMarkdown, type VaultHealthReport} from './vault-health';
import {askCitedIndex, buildCitedIndex, compileSecondBrain, inboxItemsForNote, saveAnswerToInbox, wikiToMarkdownBundle, type CitedIndex, type CompileResult, type InstantCitedAnswer} from './second-brain';
import {SECURITY_CARDS_DECK, evaluateCardAnswer} from './security-cards';
import {ChatwootInboxManager, matchesExampleConversation, type ConversationStatus} from './chatwoot-inbox';
import {AppFlowyManager, createAppFlowyBoard} from './appflowy-workspace';
import {CalDeskManager, createCalDeskPanel} from './cal-desk';
import {createSemesterDeskPanel} from './semester-desk';
import './dashboard.css';
import {FEED_HIDDEN_KEY,parseHiddenCards,toggleHiddenCard} from './radar-core';
import {shareCardPng} from './share-card';
import {QUOTES} from './jarvis/voice/kevo-quote';

type Source=import('./reader-data').ReadingSource;
type Draft={id:string;name:string;draft:string;sources:Source[]};
type Entry={id:string;name:string};
type Adapter={current:()=>Draft;list:()=>Promise<Entry[]>;load:(id:string)=>Promise<Draft>;open:(id:string,line?:number)=>Promise<void>;capture:(text:string)=>Promise<void>;read:(source:Source)=>void;write:()=>void;notify:(text:string)=>void;allowed:()=>boolean};

export function createDashboard(a:Adapter){
  const habits=h('div',{class:'habit-matrix','aria-label':'Daily habits'});
  const jump=h('div',{class:'resume-grid'}),tasks=h('div',{class:'dashboard-tasks'}),taskCount=h('p',{class:'hint'}),scratch=h('textarea',{'aria-label':'Quick capture',maxlength:8000,placeholder:'A thought, a reminder, a starting point…'}),state=h('p',{role:'status',class:'hint'});
  const kanban=h('div',{class:'dashboard-kanban',hidden:true});
  const colTodo=h('div',{class:'kanban-col'},h('div',{class:'kanban-col-head'},h('span',{text:'To Do'}),h('span',{class:'kanban-badge',text:'0'})),h('div',{class:'kanban-cards'}));
  const colProgress=h('div',{class:'kanban-col'},h('div',{class:'kanban-col-head'},h('span',{text:'In Progress'}),h('span',{class:'kanban-badge',text:'0'})),h('div',{class:'kanban-cards'}));
  const colDone=h('div',{class:'kanban-col'},h('div',{class:'kanban-col-head'},h('span',{text:'Done'}),h('span',{class:'kanban-badge',text:'0'})),h('div',{class:'kanban-cards'}));
  kanban.append(colTodo,colProgress,colDone);
  const button=(text:string,fn:()=>void)=>h('button',{text,type:'button',onclick:fn});
  let kanbanMode=false;
  const toggleView=button('Kanban Board',()=>{
    kanbanMode=!kanbanMode;
    tasks.hidden=kanbanMode;
    kanban.hidden=!kanbanMode;
    toggleView.textContent=kanbanMode?'List View':'Kanban Board';
  });
  let working=false,epoch=0,currentOpenTasks:{text:string;source:string}[]=[];
  let allOpenTasks:{text:string;source:string;status:string}[]=[],allDoneTasks:{text:string;source:string}[]=[];
  let scanState:'idle'|'scanning'|'complete'|'failed'='idle',scanCoverage='';

  const exportIcs=button('Export tasks (.ics)',()=>{
    if(scanState==='scanning'||scanState==='idle'){state.textContent='Task scan has not finished — export waits for the finished scan, so a partial list is never exported as complete. Refresh tasks first.';return;}
    if(scanState==='failed'){state.textContent='Task scan failed — nothing exported from a partial list. Refresh tasks and try again.';return;}
    if(!currentOpenTasks.length){state.textContent='No open tasks to export.';return;}
    const ics=tasksToIcs(currentOpenTasks);
    const blob=new Blob([ics],{type:'text/calendar;charset=utf-8'});
    const url=URL.createObjectURL(blob);
    const downloadLink=h('a',{href:url,download:'anf-tasks-'+new Date().toISOString().slice(0,10)+'.ics'});
    downloadLink.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
    state.textContent=`Exported ${currentOpenTasks.length} of ${allOpenTasks.length} open tasks found in the drafts scanned, as iCalendar (.ics) — a file download only, nothing was sent or synced.`;
  });

  const exportBrag=button('Brag Doc',()=>{
    if(scanState==='scanning'||scanState==='idle'){state.textContent='Task scan has not finished — brag export waits for the finished scan. Refresh tasks first.';return;}
    if(scanState==='failed'){state.textContent='Task scan failed — no brag document from a partial list. Refresh tasks and try again.';return;}
    // Full lists from the scan, not the capped kanban cards on screen.
    const doneTasks = allDoneTasks;
    const inProgress = allOpenTasks.filter(t => t.status === 'in-progress');
    if (!doneTasks.length && !inProgress.length) {
      state.textContent = 'Nothing to export yet — no completed or in-progress tasks in the drafts scanned. No example accomplishments are invented.';
      return;
    }
    const doc = buildBragDocument({
      completedTasks: doneTasks,
      inProgressTasks: inProgress.map(t => ({text:t.text, source:t.source})),
      coverageNote: scanCoverage || undefined,
    });
    const blob=new Blob([doc],{type:'text/markdown;charset=utf-8'});
    const url=URL.createObjectURL(blob);
    const link=h('a',{href:url,download:'brag-document-'+new Date().toISOString().slice(0,10)+'.md'});
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
    state.textContent=`Generated Brag Document from ${doneTasks.length} completed and ${inProgress.length} in-progress task(s) in the drafts scanned.`;
  });

  // --- Pomodoro Focus Widget ---
  const pomodoro = new PomodoroSession();
  const pomoDigits = h('span',{class:'pomodoro-digits',text:'25:00'});
  const pomoStateBadge = h('span',{class:'pomodoro-badge',text:'IDLE'});
  const pomoStart = button('Start', () => {
    pomodoro.start();
    try { playChime(undefined, 'start'); } catch {}
  });
  const pomoPause = button('Pause', () => pomodoro.pause());
  const pomoReset = button('Reset', () => pomodoro.reset());
  const pomoLogSession = button('Log Session to Daily Note', () => {
    if (!a.allowed()) return;
    const md = pomodoro.formatSessionMarkdown('Dashboard Focus');
    void a.capture(md).then(() => {
      a.notify('Pomodoro session logged to daily note.');
      state.textContent = 'Pomodoro session captured in today’s log.';
      void refresh();
    }).catch(e => a.notify(String(e)));
  });

  const pomoModeChips = h('div',{class:'pomodoro-chips'},
    button('Focus (25m)', () => { pomodoro.setMode('focus', 'Deep Work'); }),
    button('Short Break (5m)', () => { pomodoro.setMode('short-break', 'Rest'); }),
    button('Long Break (15m)', () => { pomodoro.setMode('long-break', 'Recharge'); })
  );

  pomodoro.subscribe(status => {
    const mins = Math.floor(status.remaining / 60);
    const secs = String(status.remaining % 60).padStart(2, '0');
    pomoDigits.textContent = `${mins}:${secs}`;
    pomoStateBadge.textContent = status.state.toUpperCase();
    pomoStart.disabled = status.state === 'running';
    pomoPause.disabled = status.state !== 'running';
    if (status.state === 'completed') {
      try { playChime(undefined, 'complete'); } catch {}
      a.notify(`Pomodoro ${status.mode} session completed! Take a break or log your focus.`);
    }
  });

  setInterval(() => {
    if (pomodoro.getStatus().state === 'running') {
      pomodoro.tick();
    }
  }, 1000);

  const pomodoroCard = h('div',{class:'pomodoro-widget'},
    h('div',{class:'pomodoro-header'},
      h('span',{class:'eyebrow',text:'FOCUS TIMER'}),
      pomoStateBadge
    ),
    h('div',{class:'pomodoro-display'}, pomoDigits),
    pomoModeChips,
    h('div',{class:'row pomodoro-controls'}, pomoStart, pomoPause, pomoReset, pomoLogSession)
  );

  // --- Vault Health Diagnostics Widget ---
  const vaultScoreBadge = h('span',{class:'vault-score-badge',text:'Not Audited'});
  const vaultSummaryText = h('p',{class:'hint',text:'Check your vault for broken wikilinks, orphan notes, and knowledge graph density.'});
  let lastVaultReport: VaultHealthReport | null = null;

  const exportVaultReportBtn = button('Export Report (.md)', () => {
    if (!lastVaultReport) {
      state.textContent = 'Run an audit first before exporting.';
      return;
    }
    const md = vaultHealthToMarkdown(lastVaultReport);
    const blob = new Blob([md], {type:'text/markdown;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const link = h('a', {href:url, download:`vault-health-${new Date().toISOString().slice(0,10)}.md`});
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    state.textContent = 'Exported Vault Health Audit report.';
  });
  exportVaultReportBtn.hidden = true;

  const runVaultAuditBtn = button('Run Vault Audit', async () => {
    if (!a.allowed()) return;
    vaultSummaryText.textContent = 'Auditing vault links and knowledge notes…';
    runVaultAuditBtn.disabled = true;
    try {
      const entries = await a.list();
      const notes: KnowledgeNote[] = [];
      for (const entry of entries) {
        const doc = await a.load(entry.id);
        notes.push({id: doc.id, name: doc.name, draft: doc.draft, sources: doc.sources || []});
      }
      const report = auditVaultHealth(notes);
      lastVaultReport = report;
      vaultScoreBadge.textContent = report.totalNotes ? `Score: ${report.healthScore}/100` : 'No notes — no score';
      if(report.totalNotes)vaultScoreBadge.setAttribute('data-score', String(report.healthScore));else vaultScoreBadge.removeAttribute('data-score');
      vaultSummaryText.textContent = report.totalNotes
        ? `${report.totalNotes} notes, ${report.totalWikilinks} links · ${report.brokenLinks.length} broken links · ${report.orphanNotes.length} orphans · density ${(report.graphDensity * 100).toFixed(1)}%`
        : 'No notes to audit yet — an empty vault earns no score.';
      exportVaultReportBtn.hidden = false;
      a.notify(report.totalNotes ? `Vault Audit complete: ${report.healthScore}/100 health score.` : 'Vault audit: no notes yet, no score.');
    } catch (e) {
      vaultSummaryText.textContent = 'Vault audit error: ' + String(e);
    } finally {
      runVaultAuditBtn.disabled = false;
    }
  });

  const viewGraphBtn = button('View Knowledge Graph', async () => {
    if (!a.allowed()) return;
    try {
      const entries = await a.list();
      const notes: KnowledgeNote[] = [];
      for (const entry of entries) {
        const doc = await a.load(entry.id);
        notes.push({ id: doc.id, name: doc.name, draft: doc.draft, sources: doc.sources || [] });
      }
      const { openVaultGraphModal } = await import('./vault-graph');
      openVaultGraphModal(notes, {
        onSelectNote: (noteName) => {
          document.dispatchEvent(new CustomEvent('coucou-open-note', { detail: noteName }));
        },
        notify: a.notify,
      });
    } catch (e) {
      a.notify('Failed to load notes for knowledge graph: ' + String(e));
    }
  });

  // Second-brain compile loop (#375 thin slice): your notes are the inbox;
  // compile builds a local Markdown wiki with backlinks/provenance + lint.
  // Nothing leaves the device and a fresh install compiles to empty.
  let lastCompile: CompileResult | null = null;
  let citedIndex: CitedIndex | null = null;
  const exportWikiBtn = button('Export Wiki (.md)', () => {
    if (!lastCompile) { state.textContent = 'Compile your second brain first.'; return; }
    const blob = new Blob([wikiToMarkdownBundle(lastCompile)], {type:'text/markdown;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const link = h('a', {href:url, download:`second-brain-${new Date().toISOString().slice(0,10)}.md`});
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    state.textContent = 'Exported your compiled second-brain wiki.';
  });
  exportWikiBtn.hidden = true;
  // Compile once and pre-compute the cited-answer index with it, so asking
  // a question later is retrieval only — the local model never runs.
  const ensureBrain = async (): Promise<boolean> => {
    if (citedIndex) return true;
    try {
      const entries = await a.list();
      const items = [];
      for (const entry of entries) {
        const doc = await a.load(entry.id);
        // Frontmatter status/sensitivity/approved carried through;
        // attachments inherit it, so a draft can never leak via a source.
        items.push(...inboxItemsForNote(doc.name, doc.draft || '', doc.sources || []));
      }
      lastCompile = compileSecondBrain(items);
      citedIndex = buildCitedIndex(lastCompile.pages);
      const linked = lastCompile.pages.filter((p) => p.backlinks.length).length;
      vaultSummaryText.textContent = lastCompile.pages.length
        ? `Second brain: ${lastCompile.pages.length} page(s) compiled locally, ${linked} with backlinks, ${lastCompile.lint.length} lint issue(s)${lastCompile.lint.length ? ' — ' + lastCompile.lint.slice(0, 3).map((i) => `${i.kind} in ${i.page}`).join('; ') : ''}.`
        : 'Second brain is empty — add a note, then compile. Nothing is pre-loaded.';
      exportWikiBtn.hidden = !lastCompile.pages.length;
      return true;
    } catch (e) {
      vaultSummaryText.textContent = 'Second-brain compile error: ' + String(e);
      return false;
    }
  };
  const compileBrainBtn = button('Compile Second Brain', async () => {
    if (!a.allowed()) return;
    compileBrainBtn.disabled = true;
    citedIndex = null; // an explicit compile always re-reads the notes
    try {
      if (await ensureBrain() && lastCompile) {
        a.notify(`Second brain compiled: ${lastCompile.pages.length} page(s), ${lastCompile.lint.length} lint issue(s). Ask it anything below.`);
      }
    } finally {
      compileBrainBtn.disabled = false;
    }
  });

  // Instant cited answers (Dec 20): a question about your own notes is
  // answered from the pre-computed sentence index in milliseconds, verbatim
  // and cited, or refused plainly. No model call — that is the slow path
  // this exists to avoid on a small laptop. Note text renders as text only.
  const askInput = h('input', {class:'second-brain-ask-input', type:'text', maxlength:300,
    'aria-label':'Ask your notes', placeholder:'Ask your notes — cited, instant, no model…'});
  const askResult = h('div', {class:'second-brain-answer', role:'status', hidden:true});
  let lastAnswer: InstantCitedAnswer | null = null;
  let lastQuestion = '';
  const saveAnswerBtn = button("Save answer to today's note", () => {
    if (!lastAnswer || lastAnswer.status !== 'answered' || !a.allowed()) return;
    void a.capture(saveAnswerToInbox(lastQuestion, lastAnswer).text).then(() => {
      citedIndex = null; // notes changed; the next ask recompiles first
      saveAnswerBtn.hidden = true;
      a.notify("Answer saved to today's note. It joins the second brain on the next compile.");
    }).catch(e => a.notify(String(e)));
  });
  saveAnswerBtn.hidden = true;
  const askBrain = async () => {
    const question = askInput.value.trim();
    if (!question || !a.allowed()) return;
    askBrainBtn.disabled = true;
    try {
      const wasCompiled = !!citedIndex;
      if (!await ensureBrain() || !citedIndex) return;
      const answer = askCitedIndex(citedIndex, question);
      lastAnswer = answer;
      lastQuestion = question;
      askResult.replaceChildren();
      askResult.hidden = false;
      askResult.setAttribute('data-status', answer.status);
      if (answer.status === 'answered') {
        askResult.append(h('p', {class:'second-brain-answer-meta', text:
          `Answered from your notes in ${Math.max(1, Math.round(answer.elapsedMs))} ms — no model ran${wasCompiled ? '' : ' (compiled first, once)'}. ` +
          `${answer.confidence === 'strong' ? 'Your notes cover this.' : 'Partial cover — see what is missing.'}` +
          (answer.concepts.length ? ` Concepts: ${answer.concepts.join(', ')}.` : '')}));
        for (const c of answer.citations) {
          askResult.append(h('blockquote', {class:'second-brain-citation'},
            h('p', {text:c.excerpt}),
            h('footer', {text:`${c.title} — source: ${c.sources.join(', ')}`})));
        }
        if (answer.missingTerms.length) {
          askResult.append(h('p', {class:'hint', text:`Not covered by your notes: ${answer.missingTerms.join(', ')}.`}));
        }
        saveAnswerBtn.hidden = false;
      } else {
        askResult.append(h('p', {class:'second-brain-refused', text:answer.text}));
        saveAnswerBtn.hidden = true;
      }
    } finally {
      askBrainBtn.disabled = false;
    }
  };
  const askBrainBtn = button('Ask my notes', () => { void askBrain(); });
  askInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') void askBrain(); });
  const askRow = h('div', {class:'second-brain-ask'}, askInput, askBrainBtn, saveAnswerBtn);

  const vaultHealthCard = h('div',{class:'vault-health-widget'},
    h('div',{class:'vault-health-header'},
      h('span',{class:'eyebrow',text:'VAULT HEALTH & LINKS'}),
      vaultScoreBadge
    ),
    vaultSummaryText,
    h('div',{class:'row'}, runVaultAuditBtn, viewGraphBtn, exportVaultReportBtn, compileBrainBtn, exportWikiBtn),
    askRow,
    askResult,
    createWikiPreviewPanel(a)
  );

  // --- Security Challenge Modal ---
  function openSecurityModal() {
    const dialog = h('dialog', {class:'music-dialog security-dialog', 'aria-label':'Clouds Against Humanity'});
    let currentIndex = 0;
    let score = 0;
    const deck = [...SECURITY_CARDS_DECK];

    const cardCategory = h('span', {class:'eyebrow', text: deck[0].category.toUpperCase()});
    const cardTitle = h('h3', {text: deck[0].title});
    const cardScenario = h('p', {class:'security-scenario', text: deck[0].scenario});
    const optionsContainer = h('div', {class:'security-options'});
    const feedbackBox = h('div', {class:'security-feedback', hidden: true});
    const nextBtn = button('Next Challenge', () => {
      currentIndex++;
      if (currentIndex < deck.length) {
        renderCard(deck[currentIndex]);
      } else {
        showFinished();
      }
    });
    nextBtn.hidden = true;
    const closeBtn = button('Close', () => {
      dialog.close();
      dialog.remove();
    });

    function renderCard(card: typeof deck[0]) {
      cardCategory.textContent = card.category.toUpperCase();
      cardTitle.textContent = card.title;
      cardScenario.textContent = card.scenario;
      feedbackBox.hidden = true;
      feedbackBox.replaceChildren();
      nextBtn.hidden = true;
      optionsContainer.replaceChildren();

      for (const opt of card.options) {
        const btn = button(opt.text, () => {
          const res = evaluateCardAnswer(card.id, opt.id);
          if (res.isCorrect) score++;
          feedbackBox.hidden = false;
          feedbackBox.className = `security-feedback ${res.isCorrect ? 'feedback-correct' : 'feedback-incorrect'}`;
          feedbackBox.replaceChildren(
            h('strong', {text: res.isCorrect ? '✓ Correct! ' : '✗ Incorrect. '}),
            h('span', {text: res.explanation})
          );
          for (const child of Array.from(optionsContainer.querySelectorAll('button'))) {
            child.disabled = true;
          }
          nextBtn.hidden = false;
        });
        btn.className = 'security-option-btn';
        optionsContainer.append(btn);
      }
    }

    function showFinished() {
      cardCategory.textContent = 'SESSION COMPLETED';
      cardTitle.textContent = `Security Challenge Score: ${score} / ${deck.length}`;
      cardScenario.textContent = score >= 3 ? 'Outstanding! High cloud resilience and zero-trust posture.' : 'Good review of secure offline architecture.';
      optionsContainer.replaceChildren();
      feedbackBox.hidden = true;
      nextBtn.hidden = true;
    }

    renderCard(deck[0]);
    dialog.append(
      h('div', {class:'dialog-header'}, h('h2', {text:'Clouds Against Humanity · Security Challenge'})),
      cardCategory,
      cardTitle,
      cardScenario,
      optionsContainer,
      feedbackBox,
      h('div', {class:'row'}, nextBtn, closeBtn)
    );
    dialog.addEventListener('cancel', () => dialog.remove());
    document.body.append(dialog);
    dialog.showModal();
  }

  // --- Chatwoot Community & Support Modal ---
  function openChatwootModal() {
    const dialog = h('dialog', {class:'music-dialog chatwoot-dialog', 'aria-label':'Local support inbox (not connected to Chatwoot)'});
    const cw = new ChatwootInboxManager();
    let currentFilter: ConversationStatus | undefined = undefined;

    const listContainer = h('div', {class:'chatwoot-list'});
    const threadView = h('div', {class:'chatwoot-thread-view', hidden: true});

    function renderList() {
      listContainer.replaceChildren();
      cw.retryLoad();
      if (cw.storageState === 'unreadable') {
        // Not an empty inbox: saved threads are preserved unread, and
        // claiming none exist would be false.
        listContainer.append(h('p', {class:'hint', role:'alert', text: cw.storageError ?? 'Your saved threads could not be read; changes are blocked so nothing overwrites them.'}));
        return;
      }
      const convos = cw.listConversations(currentFilter);
      if (!convos.length) {
        listContainer.append(h('p', {class:'hint', text:'No conversations here yet. Nothing example is shown in their place.'}));
        return;
      }
      for (const c of convos) {
        const item = h('div', {class:'chatwoot-item', onclick: () => showThread(c.id)},
          h('div', {class:'chatwoot-item-header'},
            h('strong', {text: c.subject}),
            h('span', {class:`badge badge-${c.status}`, text: c.status.toUpperCase()})
          ),
          h('p', {class:'hint', text: `${c.contactName} · channel: ${c.channel} · ${c.messages.length} messages${matchesExampleConversation(c) ? ' · matches an example thread from an older build — kept, not deleted' : ''}`})
        );
        listContainer.append(item);
      }
    }

    function showThread(id: string) {
      const c = cw.getConversation(id);
      if (!c) return;
      listContainer.hidden = true;
      threadView.hidden = false;
      threadView.replaceChildren();

      const backBtn = button('← Back to Inbox', () => {
        threadView.hidden = true;
        listContainer.hidden = false;
        renderList();
      });

      const exportThreadBtn = button('Export Thread (.md)', () => {
        if (!cw.retryLoad()) { a.notify(cw.storageError ?? 'Saved threads could not be read; nothing was exported.'); renderList(); return; }
        let md: string;
        try { md = cw.exportToMarkdown(id); } catch (e) { a.notify(e instanceof Error ? e.message : 'Thread could not be exported.'); showThread(id); return; }
        const blob = new Blob([md], {type:'text/markdown;charset=utf-8'});
        const url = URL.createObjectURL(blob);
        const link = h('a', {href:url, download:`local-support-${c.id}.md`});
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        a.notify('Exported local support thread to Markdown. Nothing was sent.');
      });

      const deleteBtn = button('Delete thread', () => {
        if (!confirm('Delete this thread from this device? This cannot be undone.')) return;
        if (cw.deleteConversation(id)) {
          threadView.hidden = true; listContainer.hidden = false; renderList();
          a.notify(cw.storageState === 'session-only'
            ? 'Thread removed for this session — inbox storage is unavailable, so nothing was saved.'
            : 'Thread deleted from this device.');
        } else {
          a.notify(cw.storageError ?? 'Thread could not be deleted or saved; it is still here.');
          showThread(id);
        }
      });
      const resolveBtn = button(c.status === 'resolved' ? 'Re-open' : 'Mark Resolved', () => {
        try {
          if (!cw.updateStatus(id, c.status === 'resolved' ? 'open' : 'resolved')) {
            a.notify(cw.storageError ?? 'Status could not be saved; it stays as it was.');
          } else if (cw.storageState === 'session-only') {
            a.notify('Status changed for this session only — inbox storage is unavailable, so it is not saved.');
          }
        } catch (e) { a.notify(e instanceof Error ? e.message : 'Status could not be changed.'); }
        showThread(id);
      });

      const msgsDiv = h('div', {class:'chatwoot-messages'});
      for (const m of c.messages) {
        const msgDiv = h('div', {class:`chatwoot-msg chatwoot-msg-${m.sender}`},
          h('strong', {text: `${m.senderName} (${m.sender}): `}),
          h('span', {text: m.text}),
          h('div', {class:'chatwoot-msg-time', text: new Date(m.timestamp).toLocaleTimeString()})
        );
        msgsDiv.append(msgDiv);
      }

      const replyInput = h('input', {type:'text', placeholder:'Add a local reply note (not sent to the contact)…', 'aria-label':'Local reply note', class:'chatwoot-reply-input'}) as HTMLInputElement;
      const sendReplyBtn = button('Add local reply (not sent)', () => {
        const val = replyInput.value.trim();
        if (!val) return;
        try {
          cw.replyToConversation(id, val);
        } catch (e) {
          // Keep the typed reply in the box; it was not kept or sent.
          a.notify(e instanceof Error ? e.message : 'Reply could not be saved; it was not kept.');
          return;
        }
        replyInput.value = '';
        if (cw.storageState === 'session-only') a.notify('Local reply added for this session only — inbox storage is unavailable, so it is not saved and was not sent.');
        showThread(id);
      });

      replyInput.addEventListener('keydown', e => {
        if (e.key === 'Enter') sendReplyBtn.click();
      });

      threadView.append(
        h('div', {class:'row'}, backBtn, resolveBtn, exportThreadBtn, deleteBtn),
        h('h3', {text: c.subject}),
        h('p', {class:'hint', text: `From: ${c.contactName || '(no name recorded)'}${c.contactEmail ? ` (${c.contactEmail})` : ''} · Status: ${c.status} · Local only — replies here are notes on this device, never sent${matchesExampleConversation(c) ? ' · Matches an example thread from an older build — kept, not deleted. Delete it yourself if it is not yours.' : ''}`}),
        msgsDiv,
        h('div', {class:'row chatwoot-reply-row'}, replyInput, sendReplyBtn)
      );
    }

    // Create form: a fresh empty inbox must be usable, not a dead end.
    const newContact = h('input', {type:'text', placeholder:'Contact name (you type it)', 'aria-label':'New thread contact name'}) as HTMLInputElement;
    const newEmail = h('input', {type:'email', placeholder:'Contact email (optional, nothing is sent)', 'aria-label':'New thread contact email'}) as HTMLInputElement;
    const newSubject = h('input', {type:'text', placeholder:'Subject (you type it)', 'aria-label':'New thread subject'}) as HTMLInputElement;
    const newMessage = h('input', {type:'text', placeholder:'First message as recorded by you', 'aria-label':'New thread first message'}) as HTMLInputElement;
    const createBtn = button('Add local thread (not sent)', () => {
      try {
        const created = cw.createConversation({
          contactName: newContact.value, contactEmail: newEmail.value || undefined,
          subject: newSubject.value, initialMessage: newMessage.value,
        });
        newContact.value = ''; newEmail.value = ''; newSubject.value = ''; newMessage.value = '';
        currentFilter = undefined;
        renderList();
        a.notify(cw.storageState === 'session-only'
          ? 'Thread added for this session only — inbox storage is unavailable, so it is not saved and nothing was sent.'
          : `Local thread added: ${created.subject}. Nothing was sent.`);
      } catch (e) {
        // Typed text stays in the boxes; nothing was created or sent.
        a.notify(e instanceof Error ? e.message : 'Thread could not be created; it was not kept.');
        renderList();
      }
    });
    const createForm = h('div', {class:'chatwoot-create'},
      h('h3', {text:'Add a local thread'}),
      h('p', {class:'hint', text:'Record a conversation you already have. Nothing is sent to the contact.'}),
      newContact, newEmail, newSubject, newMessage,
      h('div', {class:'row'}, createBtn));

    const filterAll = button('All', () => { currentFilter = undefined; renderList(); });
    const filterOpen = button('Open', () => { currentFilter = 'open'; renderList(); });
    const filterPending = button('Pending', () => { currentFilter = 'pending'; renderList(); });
    const filterResolved = button('Resolved', () => { currentFilter = 'resolved'; renderList(); });
    const closeDialog = button('Close', () => { dialog.close(); dialog.remove(); });

    renderList();

    dialog.append(
      h('div', {class:'dialog-header'}, h('h2', {text:'Local support inbox'})),
      h('p', {class:'hint', text:'Local only — not connected to Chatwoot. A fresh install starts empty; a stored thread matching an older example is labelled and kept until you delete it.'}),
      ...(cw.storageState === 'session-only' ? [h('p', {class:'hint', role:'alert', text: cw.storageError ?? 'Inbox storage is unavailable; threads are not saved.'})] : []),
      h('div', {class:'row filter-row'}, filterAll, filterOpen, filterPending, filterResolved),
      createForm,
      listContainer,
      threadView,
      h('div', {class:'row'}, closeDialog)
    );
    dialog.addEventListener('cancel', () => dialog.remove());
    document.body.append(dialog);
    dialog.showModal();
  }

  // --- AppFlowy Workspace Modal ---
  function openAppFlowyModal() {
    const dialog = h('dialog', {class:'music-dialog appflowy-dialog', 'aria-label':'Local board (not connected to AppFlowy)'});
    const mgr = new AppFlowyManager();
    const board = createAppFlowyBoard(mgr, a.notify);
    const closeDialog = button('Close', () => { dialog.close(); dialog.remove(); });
    dialog.append(
      board,
      h('div', {class:'row', style:'margin-top: 16px;'}, closeDialog)
    );
    dialog.addEventListener('cancel', () => dialog.remove());
    document.body.append(dialog);
    dialog.showModal();
  }

  // --- Cal.com Scheduling Desk Modal ---
  function openCalDeskModal() {
    const dialog = h('dialog', {class:'music-dialog caldesk-dialog', 'aria-label':'Local scheduling desk (not connected to Cal.com)'});
    const mgr = new CalDeskManager();
    const desk = createCalDeskPanel(mgr, a.notify);
    const closeDialog = button('Close', () => { dialog.close(); dialog.remove(); });
    dialog.append(
      desk,
      h('div', {class:'row', style:'margin-top: 16px;'}, closeDialog)
    );
    dialog.addEventListener('cancel', () => dialog.remove());
    document.body.append(dialog);
    dialog.showModal();
  }

  function openSemesterDeskModal() {
    const dialog = h('dialog', {class:'music-dialog semester-dialog', 'aria-label':'Semester desk'});
    const desk = createSemesterDeskPanel(a.notify);
    const closeDialog = button('Close', () => { dialog.close(); dialog.remove(); });
    dialog.append(desk, h('div', {class:'row', style:'margin-top: 16px;'}, closeDialog));
    dialog.addEventListener('cancel', () => dialog.remove());
    document.body.append(dialog);
    dialog.showModal();
  }
  document.addEventListener('anf-open-semester', () => openSemesterDeskModal());
  document.addEventListener('anf-open-appflowy', () => openAppFlowyModal());
  document.addEventListener('anf-open-calcom', () => openCalDeskModal());
  document.addEventListener('anf-open-chatwoot', () => openChatwootModal());
  document.addEventListener('anf-open-security', () => openSecurityModal());
  document.addEventListener('anf-open-swarm', () => launchSwarm.click());

  // --- Productivity & Companion Studio Card ---
  const launchSwarm = button('Swarm Review', async () => {
    const cur = a.current();
    const context = cur.draft || scratch.value;
    if (!cur.name || !context.trim()) {
      a.notify('Open or write a draft first — the swarm simulation reviews your own words, and no topic or context is invented for it.');
      return;
    }
    const { openSwarmDialog } = await import('./swarm-dialog');
    openSwarmDialog({
      topic: cur.name,
      context,
      onAppend: (md) => {
        void a.capture('\n\n' + md).then(() => a.notify('Swarm review appended to daily note.'))
          .catch(e => a.notify('Swarm review could not be saved to the daily note: ' + String(e).replace(/^Error: /, '')));
      },
      notify: a.notify
    });
  });

  // Home keeps a compact Focus + Vault strip; AppFlowy, Cal.com, Swarm Review, Security Challenge and
  // Community Support live in the Ctrl+K palette (main.ts dispatches their anf-open-* events).
  const companionStudioCard = h('div',{class:'bento-strip','aria-label':'Focus timer and vault health'}, pomodoroCard, vaultHealthCard, button('Semester desk', () => openSemesterDeskModal()));

  // A failed scratchpad read is not an empty scratchpad: autosave stays
  // blocked until the stored text is known, so typing cannot overwrite
  // a saved thought that merely failed to load.
  let scratchStoredKnown = true;
  try { scratch.value = localStorage.getItem('coucou-quick-capture') || ''; }
  catch { scratchStoredKnown = false; }
  const capture=button('Save to today’s log',()=>{if(working||!a.allowed())return;if(!scratch.value.trim()){state.textContent='Type a thought first — an empty scratchpad is not saved as a log entry.';return;}working=true;capture.disabled=true;const value=scratch.value;void a.capture(value).then(()=>{let keptCopy=false;if(scratch.value===value){scratch.value='';try{if(localStorage.getItem('coucou-quick-capture')===value){localStorage.removeItem('coucou-quick-capture');scratchStoredKnown=true;}else{keptCopy=!scratchStoredKnown;}}catch{keptCopy=true;}}state.textContent='Saved in '+dayName()+'.'+(keptCopy?' An earlier scratchpad copy could not be read, so it was kept rather than deleted.':'');void refresh();}).catch(e=>state.textContent=String(e).replace(/^Error: /,'')).finally(()=>{working=false;capture.disabled=false;});});
  scratch.addEventListener('input',()=>{
    if (!scratchStoredKnown) {
      try {
        const stored = localStorage.getItem('coucou-quick-capture');
        if (stored) { state.textContent='An earlier scratchpad thought could not be loaded, so autosave is paused rather than overwriting it; use Save to today’s log for what you typed.'; return; }
        scratchStoredKnown = true;
      } catch { state.textContent='Scratchpad cannot be read or saved automatically here; use Save to today’s log.'; return; }
    }
    try{localStorage.setItem('coucou-quick-capture',scratch.value);}catch{state.textContent='Scratchpad cannot be saved automatically here; use Save to today’s log.';}
  });
  let nudgeStorage:Storage|null=null;try{nudgeStorage=localStorage;}catch{}
  const captureCard=createCaptureBoundary({scratch,state,storage:nudgeStorage,allowed:a.allowed,capture:a.capture,list:a.list,open:a.open,notify:a.notify,dayName,refresh});
  const taskDrawer=h('details',{class:'dashboard-task-drawer'},h('summary',{text:'Tasks across your drafts'}),taskCount,h('div',{class:'row'},button('Refresh tasks',()=>void refresh()),toggleView,exportIcs,exportBrag),tasks,kanban);
  // Real local notes for the watch desk / piles: the user's own drafts,
  // attached sources and daily-log history, exactly as stored here.
  const loadLocalNotes=async()=>{
    const listed=await a.list(),current=a.current(),notes:{id:string;name:string;draft:string;sources:{name:string}[]}[]=[];
    const seen=new Set(),entries=[];
    for(const entry of listed){if(seen.has(entry.id))continue;seen.add(entry.id);entries.push(entry);}
    for(const entry of entries.slice(0,200)){
      const p=entry.id===current.id?current:await a.load(entry.id);
      if(notes.some(n=>n.id===p.id))continue;
      notes.push({id:p.id,name:p.name,draft:p.draft,sources:(p.sources||[]).map(s=>({name:s.name}))});
    }
    if(!notes.some(n=>n.id===current.id))notes.unshift({id:current.id,name:current.name,draft:current.draft,sources:(current.sources||[]).map(s=>({name:s.name}))});
    // Honest coverage: panels say when only the first 200 were scanned.
    // Attached source names are counted by panels; source text is not passed.
    return {notes,totalNotes:Math.max(entries.length,notes.length)};
  };
  const hiddenCards=()=>parseHiddenCards((()=>{try{return localStorage.getItem(FEED_HIDDEN_KEY);}catch{return null;}})());
  const setHidden=(id:string,hide:boolean)=>{try{localStorage.setItem(FEED_HIDDEN_KEY,JSON.stringify(toggleHiddenCard(hiddenCards(),id,hide)));}catch{}void refresh();};
  const quoteDay=Math.floor(Date.UTC(new Date().getFullYear(),new Date().getMonth(),new Date().getDate())/86400000);
  const quote=QUOTES[quoteDay%QUOTES.length];
  const quoteCard=h('article',{class:'resume-card quote-card'},h('span',{class:'eyebrow',text:'QUOTE OF THE DAY'}),h('h3',{text:'“'+quote.text+'”'}),h('p',{text:'— '+quote.from}),button('Share quote card',()=>{void shareCardPng({eyebrow:'Quote of the day',title:quote.text,lines:['— '+quote.from],footer:'Made locally in AnF',fileName:'anf-quote-card.png'}).then(how=>a.notify(how==='shared'?'Quote card shared.':'Quote card downloaded as a PNG.')).catch(e=>a.notify(String(e)));}),button('Not interested',()=>setHidden('quote',true)));
  const feedControls=h('div',{class:'row'});
  const paintFeedControls=()=>{const hidden=hiddenCards();feedControls.replaceChildren(...(hidden.length?[button('Show hidden home cards ('+hidden.length+')',()=>{try{localStorage.removeItem(FEED_HIDDEN_KEY);}catch{}void refresh();})]:[]));quoteCard.hidden=hidden.includes('quote');};
  const root=h('div',{class:'dashboard'},
    h('div',{class:'dashboard-heading'},
      h('p',{class:'eyebrow',text:'YOUR DAY, YOUR SPACE'}),
      h('h2',{text:'A little space.\nA lot of possibility.'}),
      h('p',{class:'dashboard-subtitle',text:'Read, write and make something yours. Your ideas stay on your devices.'})
    ),
    quoteCard,
    feedControls,
    jump,
    companionStudioCard,
    captureCard,
    h('h3',{text:'Daily habits · last seven days'}),
    habits,
    createReviewPanel((md)=>a.capture(md),a.notify),
    createWritingIntegrityPanel((md)=>a.capture(md),a.notify),
    createAiConsentPanel((md)=>a.capture(md),a.notify),
    createResearchLoopPanel((md)=>a.capture(md),a.notify),
    createPileTriagePanel((md)=>a.capture(md),a.notify,loadLocalNotes),
    createWatchDeskPanel((md)=>a.capture(md),a.notify,loadLocalNotes),
    createStudySprintPanel((md)=>a.capture(md),a.notify),
    createJustInCasePanel(),
    createLegalWatchPanel(),
    createEverydayToolsPanel(),
    createStrandedToolsPanel(),
    createJarvisHomePanel(),
    createKitchenPanel((md)=>a.capture(md),a.notify),
    createLiveLoopPanel((md)=>a.capture(md),a.notify),
    createSelfImprovePanel(a.notify),
    createConnectorGatewayPanel(),
    createAgentThreatPanel(),
    createSessionReceiptPanel(),
    createScreenContextPanel(),
    createComputerUsePanel((md)=>a.capture(md),a.notify),
    createOfflineReadinessPanel(),
    createOfferConnectorPanel((md)=>a.capture(md),a.notify),
    createDebloatDeskPanel((md)=>a.capture(md),a.notify),
    createVoiceStudioPanel(),
    createDriveSharingPanel(),
    createTrackerHardeningPanel((md)=>a.capture(md),a.notify),
    createDesignReviewPanel((md)=>a.capture(md),a.notify),
    createSelfHostPanel((md)=>a.capture(md),a.notify),
    createSevenLayersPanel(),
    createStackDeskPanel(),
    createMoneyDeskPanel(),
    createOneMinuteResetPanel(),
    createWritingDeskPanel(),
    createMigrationZeroBillPanel(),
    createFreeLearningPanel(),
    createFreeShelfPanel(),
    createBrowserPrivacyPanel((md)=>a.capture(md),a.notify),
    createMeshPresencePanel((md)=>a.capture(md),a.notify),
    createPileTriagePanel((md)=>a.capture(md),a.notify),
    createWatchDeskPanel((md)=>a.capture(md),a.notify),
    createPhoneBrainPanel(),
    createFleetHealthPanel((md)=>a.capture(md),a.notify),
    createControlRoomPanel((md)=>a.capture(md),a.notify),
    createWindowsQuietPanel((md)=>a.capture(md),a.notify),
    createGatekeptShelfPanel(),
    createMeetingCopilotPanel((md)=>a.capture(md),a.notify),
    createBackgroundAgentPanel(a.notify),
    createModel3dPanel(),
    createGameArenaPanel((md)=>a.capture(md),a.notify),
    createWorkflowStudioPanel(),
    createDriftGatesPanel(a.notify),
    createPavedPathsPanel(a.notify),
    createProcessFolderPanel(a.notify),
    createFreshProbePanel(a.notify),
    taskDrawer
  );

  async function refresh(){const request=++epoch;const current=a.current(),source=current.sources[0];paintFeedControls();const hiddenNow=hiddenCards();jump.replaceChildren(...(hiddenNow.includes('reading')?[]:[h('article',{class:'resume-card'},h('span',{class:'eyebrow',text:'READING'}),h('h3',{text:source?.name||'No document open'}),source?h('progress',{max:Math.max(1,source.text.length),value:source.reading?.offset||0,'aria-label':'Saved reading progress'}):h('p',{text:'Add a document in Documents.'}),...(source?[button('Resume reading',()=>a.read(source))]:[]),button('Remove',()=>setHidden('reading',true)),button('Not interested',()=>setHidden('reading',true)))]),...(hiddenNow.includes('writing')?[]:[h('article',{class:'resume-card'},h('span',{class:'eyebrow',text:'WRITING'}),h('h3',{text:current.name}),h('p',{class:'draft-snippet',text:current.draft.slice(0,180).replace(/^#{1,6} /gm,'').replace(/\*\*/g,'')||'Empty draft'}),button('Continue writing',a.write),button('Remove',()=>setHidden('writing',true)),button('Not interested',()=>setHidden('writing',true)))]));
    scanState='scanning';scanCoverage='';taskCount.textContent='Reading saved drafts…';tasks.replaceChildren();currentOpenTasks=[];allOpenTasks=[];allDoneTasks=[];let count=0,scanned=0;const daily=new Map<string,Record<string,boolean>>();
    const cardsTodo=colTodo.querySelector('.kanban-cards')!,cardsProgress=colProgress.querySelector('.kanban-cards')!,cardsDone=colDone.querySelector('.kanban-cards')!;
    cardsTodo.replaceChildren();cardsProgress.replaceChildren();cardsDone.replaceChildren();
    let todoN=0,progressN=0,doneN=0;
    try{const entries=await a.list();for(const entry of entries.slice(0,200)){if(request!==epoch)return;const p=entry.id===current.id?current:await a.load(entry.id);scanned++;if(p.name.startsWith('Daily · '))daily.set(p.name,habitState(p.draft));
      for(const task of draftTasks(p.draft)){
        if(task.status==='todo'){
          todoN++;allOpenTasks.push({text:task.text,source:p.name,status:task.status});
          if(count<200){currentOpenTasks.push({text:task.text,source:p.name});const row=button(task.text+' — '+p.name,()=>{if(a.allowed())void a.open(p.id,task.line).catch(e=>a.notify(String(e)));});row.className='dashboard-task';tasks.append(row);count++;}
          if(cardsTodo.childNodes.length<40){const card=h('article',{class:'kanban-card',onclick:()=>{if(a.allowed())void a.open(p.id,task.line).catch(e=>a.notify(String(e)));}},h('span',{class:'kanban-card-title',text:task.text}),h('span',{class:'kanban-card-source',text:p.name}));cardsTodo.append(card);}
        }else if(task.status==='in-progress'){
          progressN++;allOpenTasks.push({text:task.text,source:p.name,status:task.status});
          if(count<200){currentOpenTasks.push({text:task.text,source:p.name});const row=button('⏳ '+task.text+' — '+p.name,()=>{if(a.allowed())void a.open(p.id,task.line).catch(e=>a.notify(String(e)));});row.className='dashboard-task';tasks.append(row);count++;}
          if(cardsProgress.childNodes.length<40){const card=h('article',{class:'kanban-card',onclick:()=>{if(a.allowed())void a.open(p.id,task.line).catch(e=>a.notify(String(e)));}},h('span',{class:'kanban-card-title',text:task.text}),h('span',{class:'kanban-card-source',text:p.name}));cardsProgress.append(card);}
        }else if(task.status==='done'){
          doneN++;allDoneTasks.push({text:task.text,source:p.name});
          if(cardsDone.childNodes.length<30){const card=h('article',{class:'kanban-card kanban-card-done',onclick:()=>{if(a.allowed())void a.open(p.id,task.line).catch(e=>a.notify(String(e)));}},h('span',{class:'kanban-card-title',text:task.text}),h('span',{class:'kanban-card-source',text:p.name}));cardsDone.append(card);}
        }
      }
    }
    colTodo.querySelector('.kanban-badge')!.textContent=String(todoN);
    colProgress.querySelector('.kanban-badge')!.textContent=String(progressN);
    colDone.querySelector('.kanban-badge')!.textContent=String(doneN);
    if(request===epoch){habits.replaceChildren();for(let ago=6;ago>=0;ago--){const date=new Date();date.setDate(date.getDate()-ago);const name=dayName(date),state=daily.get(name)||{},column=h('div',{},h('span',{text:date.toLocaleDateString(undefined,{weekday:'short'})}));for(const key of ['read','write','reflect']){const input=h('input',{type:'checkbox','aria-label':key+' '+name});input.checked=!!state[key];input.disabled=ago!==0;input.addEventListener('change',()=>{if(!a.allowed()){input.checked=!input.checked;return;}input.disabled=true;void a.capture('- ['+(input.checked?'x':' ')+'] #habit/'+key).then(()=>refresh()).catch(e=>{input.checked=!input.checked;input.disabled=false;a.notify(String(e));});});column.append(h('label',{},input,key));}habits.append(column);}}
    if(request===epoch){scanState='complete';scanCoverage=entries.length>scanned?`only ${scanned} of ${entries.length} drafts were scanned; the rest are not in this document`:'';} if(request===epoch)taskCount.textContent=`${allOpenTasks.length} open tasks in the drafts scanned (showing ${count}) · ${scanned} of ${entries.length} drafts checked${entries.length>scanned?' — coverage incomplete, the rest were not scanned':''}. Kanban cards are capped per column; badges show the scanned totals. Select a task to edit its source.`;
    }catch(e){if(request===epoch){habits.replaceChildren();for(let ago=6;ago>=0;ago--){const date=new Date();date.setDate(date.getDate()-ago);const name=dayName(date),state=daily.get(name)||{},column=h('div',{},h('span',{text:date.toLocaleDateString(undefined,{weekday:'short'})}));for(const key of ['read','write','reflect']){const input=h('input',{type:'checkbox','aria-label':key+' '+name});input.checked=!!state[key];input.disabled=ago!==0;input.addEventListener('change',()=>{if(!a.allowed()){input.checked=!input.checked;return;}input.disabled=true;void a.capture('- ['+(input.checked?'x':' ')+'] #habit/'+key).then(()=>refresh()).catch(e=>{input.checked=!input.checked;input.disabled=false;a.notify(String(e));});});column.append(h('label',{},input,key));}habits.append(column);}}
    if(request===epoch){scanState='failed';taskCount.textContent='Could not load tasks: '+String(e);}}
  }
  return{root,refresh};
}

export function foldGuidance(root:HTMLElement){for(const panel of Array.from(root.querySelectorAll<HTMLElement>('.workspace-panel,.panel'))){if(['Home','Settings'].includes(panel.getAttribute('aria-label')||''))continue;const copy=Array.from(panel.querySelectorAll<HTMLElement>(':scope > p.hint,:scope > p.muted')).filter(p=>!p.hasAttribute('role'));if(!copy.length)continue;const help=h('details',{class:'view-help'},h('summary',{text:'About this view'}),...copy);panel.append(help);}}
