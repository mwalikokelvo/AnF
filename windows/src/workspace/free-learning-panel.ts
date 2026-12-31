import {h} from '../views/dom';
import {downloadBar} from './download-ui';
import {parseDocument} from '../../../shared/domain/document-intake';
import {
  CLAIM_TABLE_LABEL, COURSE_STEPS, COURSE_SUBJECTS, SEMANTIC_SCHOLAR_NOTE,
  ankiTsv, claimTable, extractiveSummary, flashcards, isDirectFileUrl,
  notesOutline, parsePapers, planProgress, quizQuestions, searchCourses,
  semanticScholarUrl, setStep, togglePlan, toggleShelf,
  type Paper, type PlanEntry,
} from '../../../shared/domain/free-learning';

// Free Learning Desk panel. Functioning here: catalogue search, save-to-
// plan + progress checklist (this device), lecture transcript -> outline/
// flashcards/Anki TSV/quiz (on-device), papers search via Semantic
// Scholar's public API on tap + saved shelf + abstract claim table, and
// extractive offline summary of pasted/imported text or PDF text.
// Manual, labelled in the UI: courses themselves live on provider sites
// (external links), audio-file transcription is not run here (paste or
// import a transcript), and any local-model/BYOK summary is the user's
// own route elsewhere — this panel sends text nowhere except a papers
// query to Semantic Scholar on an explicit Search tap. No trackers.
const PLAN_KEY = 'anf.freeLearning.plan.v1';
const SHELF_KEY = 'anf.freeLearning.shelf.v1';
function load<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(key) ?? '') as T; }
  catch { return fallback; }
}
function save(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* full/blocked: session still works */ }
}
function downloadText(name: string, text: string) {
  const a = h('a', {href: URL.createObjectURL(new Blob([text], {type: 'text/plain'})),
    download: name});
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export function createFreeLearningPanel() {
  const section = (title: string, honesty: string, ...kids: (Node | string)[]) =>
    h('details', {class: 'free-learning-section'}, h('summary', {text: title}),
      h('p', {class: 'hint', text: honesty}), ...kids);
  const out = () => h('pre', {style: 'white-space:pre-wrap;overflow-wrap:anywhere'});

  // One-click in-app download of a direct file (course material / open-
  // access PDF). Progress shown; if the host blocks cross-origin reads
  // (CORS) that is said plainly and the external link remains the manual
  // route — never a silent reroute.
  const fileDownload = (label: string, url: string) => {
    const bar = downloadBar(label);
    const status = h('span', {class: 'hint'});
    const btn = h('button', {type: 'button', text: label, onclick: async () => {
      btn.disabled = true; status.textContent = 'Downloading in AnF…';
      try {
        const res = await fetch(url, {signal: AbortSignal.timeout(180000)});
        if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
        const total = Number(res.headers.get('content-length')) || 0;
        const reader = res.body.getReader(); const chunks: Uint8Array[] = [];
        let done = 0;
        for (;;) {
          const {done: end, value} = await reader.read();
          if (end) break;
          chunks.push(value); done += value.length; bar.set(done, total);
        }
        const name = decodeURIComponent(new URL(url).pathname.split('/').pop() || 'download');
        const a = h('a', {href: URL.createObjectURL(new Blob(chunks as BlobPart[])),
          download: name});
        document.body.append(a); a.click(); a.remove();
        status.textContent = `Downloaded ${name} in-app (${done} bytes).`;
      } catch (e) {
        status.textContent = `In-app download blocked (${e instanceof Error ? e.message : 'network error'}). ` +
          'Manual route: use the external link — the host would not let AnF read the file directly.';
      } finally { btn.disabled = false; bar.hide(); }
    }});
    return h('span', {}, btn, ' ', status, bar.root);
  };

  // ---- 1. Courses catalogue ----
  let plan = load<PlanEntry[]>(PLAN_KEY, []);
  const courseQuery = h('input', {type: 'search', 'aria-label': 'Search courses',
    placeholder: 'Search title, provider, subject…'});
  const subjectSel = h('select', {'aria-label': 'Subject'},
    h('option', {value: '', text: 'All subjects'}),
    ...COURSE_SUBJECTS.map((s) => h('option', {value: s, text: s})));
  const courseList = h('div', {});
  const planOut = out();
  const directUrl = h('input', {type: 'url', 'aria-label': 'Direct course-material file URL',
    placeholder: 'Paste a direct file link (PDF/ZIP/MP3…) from a course page'});
  const directSlot = h('div', {});
  const renderCourses = () => {
    courseList.replaceChildren();
    const found = searchCourses(courseQuery.value, subjectSel.value);
    if (!found.length) courseList.append(h('p', {class: 'hint',
      text: 'No catalogue entry matches — try a broader word, or a provider catalogue link above.'}));
    for (const c of found) {
      const saved = plan.some((p) => p.courseId === c.id);
      courseList.append(h('div', {class: 'free-learning-course'},
        h('strong', {text: `${c.title} `}),
        h('span', {class: 'hint', text: `${c.provider} · ${c.subject} · ${c.level}`}),
        h('div', {class: 'hint', text: `${c.freeTruth} Licence: ${c.licence}`}),
        h('a', {href: c.url, target: '_blank', rel: 'noopener noreferrer',
          text: 'Open course page (external — the course lives there)'}),
        ' ',
        h('button', {type: 'button', text: saved ? 'Remove from my plan' : 'Save to my plan',
          onclick: () => { plan = togglePlan(plan, c.id); save(PLAN_KEY, plan); renderCourses(); }}),
      ));
    }
    const prog = planProgress(plan);
    planOut.textContent = plan.length
      ? `My plan (saved on this device): ${plan.length} course(s), ` +
        `${prog.done}/${prog.total} checklist steps ticked. Tick honestly — nobody grades this but you.`
      : 'My plan is empty — save a course and its progress checklist appears here.';
    for (const entry of plan) {
      const c = searchCourses('').find((x) => x.id === entry.courseId);
      if (!c) continue;
      const box = h('div', {}, h('strong', {text: c.title}));
      COURSE_STEPS.forEach((step, i) => {
        const cb = h('input', {type: 'checkbox', 'aria-label': `${c.title}: ${step}`});
        cb.checked = !!entry.done[i];
        cb.addEventListener('change', () => {
          plan = setStep(plan, c.id, i, cb.checked); save(PLAN_KEY, plan); renderCourses();
        });
        box.append(h('label', {}, cb, ` ${step}`), h('br', {}));
      });
      courseList.append(box);
    }
  };
  courseQuery.addEventListener('input', renderCourses);
  subjectSel.addEventListener('change', renderCourses);
  directUrl.addEventListener('input', () => {
    directSlot.replaceChildren();
    const url = directUrl.value.trim();
    if (!url) return;
    directSlot.append(isDirectFileUrl(url)
      ? fileDownload('Download this file in AnF', url)
      : h('span', {class: 'hint',
          text: 'That is not an https direct-file link — open it as an external course page instead.'}));
  });
  renderCourses();

  // ---- 2. Lecture notes (local) ----
  const transcript = h('textarea', {'aria-label': 'Lecture transcript',
    rows: 8, style: 'width:100%',
    placeholder: 'Paste a lecture transcript, or import a .txt/.md transcript below. It stays on this device.'});
  const lectureOut = out();
  const audioNote = h('p', {class: 'hint'});
  const transcriptFile = h('input', {type: 'file', accept: '.txt,.md,.markdown',
    'aria-label': 'Import transcript text file'});
  transcriptFile.addEventListener('change', async () => {
    const f = transcriptFile.files?.[0]; if (!f) return;
    transcript.value = await f.text();
    lectureOut.textContent = `Imported transcript "${f.name}" (${transcript.value.length} characters) — on this device only.`;
  });
  const audioFile = h('input', {type: 'file', accept: 'audio/*',
    'aria-label': 'Import lecture audio (manual transcription)'});
  audioFile.addEventListener('change', () => {
    const f = audioFile.files?.[0]; if (!f) return;
    audioNote.textContent = `Audio "${f.name}" noted (${f.size} bytes). Manual step, labelled: ` +
      'file transcription is not run in this panel and nothing was uploaded. ' +
      'Transcribe it with your own tool or the live ears/dictation route, then paste/import the transcript above.';
  });
  let lastCards = flashcards('');
  const lectureBtn = (label: string, fn: () => string) =>
    h('button', {type: 'button', text: label, onclick: () => {
      lectureOut.textContent = transcript.value.trim().length < 80
        ? 'Paste or import a longer transcript first (a few sentences at least).' : fn();
    }});

  // ---- 3. Papers search ----
  let shelf = load<Paper[]>(SHELF_KEY, []);
  const paperQuery = h('input', {type: 'search', 'aria-label': 'Search papers',
    placeholder: 'Paper topic, e.g. spaced repetition memory'});
  const paperOut = h('div', {});
  const shelfOut = out();
  const renderShelf = () => {
    shelfOut.textContent = shelf.length
      ? 'Saved shelf (this device):\n' + shelf.map((p) =>
          `- ${p.title}${p.year ? ` (${p.year})` : ''} · ${p.citations} citations`).join('\n') +
        `\n\n${CLAIM_TABLE_LABEL}\n` + claimTable(shelf).map((r) =>
          `• ${r.paper}${r.year ? ` (${r.year})` : ''} [${r.citations} citations]: ${r.claim}`).join('\n')
      : 'Saved shelf is empty — search, then Save a paper to build the claim table.';
  };
  let lastPapers: Paper[] = [];
  const renderPapers = () => {
    const papers = lastPapers;
    paperOut.replaceChildren();
    if (!papers.length) paperOut.append(h('p', {class: 'hint',
      text: 'No papers returned for that query — try fewer or different words.'}));
    for (const p of papers) {
      const onShelf = shelf.some((s) => s.id === p.id);
      paperOut.append(h('div', {class: 'free-learning-paper'},
        h('strong', {text: p.title}),
        h('div', {class: 'hint', text:
          `${p.authors.slice(0, 4).join(', ')}${p.authors.length > 4 ? ' et al.' : ''}` +
          `${p.year ? ` \u00b7 ${p.year}` : ''} \u00b7 ${p.citations} citations`}),
        h('p', {text: p.abstract
          ? (p.abstract.length > 600 ? p.abstract.slice(0, 600) + '\u2026' : p.abstract)
          : 'No abstract returned.'}),
        p.url ? h('a', {href: p.url, target: '_blank', rel: 'noopener noreferrer',
          text: 'Open on Semantic Scholar (external)'}) : '',
        ' ',
        h('button', {type: 'button', text: onShelf ? 'Remove from shelf' : 'Save to shelf',
          onclick: () => { shelf = toggleShelf(shelf, p); save(SHELF_KEY, shelf);
            renderShelf(); renderPapers(); }}),
        p.pdfUrl ? h('span', {}, ' ', fileDownload('Download open-access PDF in AnF', p.pdfUrl)) : '',
      ));
    }
    if (papers.length) paperOut.append(h('pre', {
      style: 'white-space:pre-wrap;overflow-wrap:anywhere',
      text: `${CLAIM_TABLE_LABEL}\n` + claimTable(papers).map((r) =>
        `\u2022 ${r.paper}${r.year ? ` (${r.year})` : ''} [${r.citations} citations]: ${r.claim}`).join('\n')}));
  };
  const searchPapers = async () => {
    const q = paperQuery.value.trim();
    if (!q) { paperOut.replaceChildren(h('p', {class: 'hint', text: 'Type a topic first.'})); return; }
    paperOut.replaceChildren(h('p', {class: 'hint',
      text: 'Asking Semantic Scholar (public API, no key)\u2026'}));
    try {
      const res = await fetch(semanticScholarUrl(q), {signal: AbortSignal.timeout(30000)});
      if (res.status === 429) {
        paperOut.replaceChildren(h('p', {class: 'hint', text:
          'Rate-limited (429): the shared keyless pool is busy. Nothing is broken — wait a little and tap Search again.'}));
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      lastPapers = parsePapers(await res.json());
      renderPapers();
    } catch (e) {
      paperOut.replaceChildren(h('p', {class: 'hint', text:
        `Papers search failed (${e instanceof Error ? e.message : 'network error'}). ` +
        'Check the connection and tap Search again — no query is retried automatically.'}));
    }
  };
  renderShelf();

  // ---- 4. Summarize (local brain) ----
  const sumText = h('textarea', {'aria-label': 'Text to summarize', rows: 8,
    style: 'width:100%',
    placeholder: 'Paste text, or import a .txt/.md/.pdf — PDF text is extracted on this device.'});
  const sumOut = out();
  const sumFile = h('input', {type: 'file', accept: '.txt,.md,.markdown,.pdf',
    'aria-label': 'Import text or PDF to summarize'});
  sumFile.addEventListener('change', async () => {
    const f = sumFile.files?.[0]; if (!f) return;
    try {
      const doc = await parseDocument(f.name, new Uint8Array(await f.arrayBuffer()));
      sumText.value = doc.text;
      sumOut.textContent = `Imported "${f.name}" (${doc.format}, ${doc.chars} characters of text) — extracted on this device.`;
    } catch (e) {
      sumOut.textContent = `Could not read "${f.name}" (${e instanceof Error ? e.message : 'parse error'}). ` +
        'Manual route: paste the text instead.';
    }
  });

  return h('details', {class: 'free-learning-panel'},
    h('summary', {text: 'Free Learning Desk — courses, lecture notes, papers, summarize'}),
    h('p', {class: 'hint', text:
      'Original local tools. Functioning on this device: catalogue search, plan + checklist, ' +
      'transcript notes/cards/quiz, abstract claim table, extractive summary. ' +
      'Manual/external, labelled: the courses themselves, audio-file transcription, ' +
      'and any model-written summary. No trackers; nothing uploads except a papers query you tap for.'}),
    section('1 · Free courses catalogue',
      'Curated links to MIT OCW, Harvard, Yale, OpenLearn and Khan Academy. Courses live on ' +
      'those sites (external); AnF hosts and scrapes nothing and needs no account. ' +
      'Licence/free truth is per provider — the course page is the final word. ' +
      'Direct course-material files download in-app below.',
      courseQuery, ' ', subjectSel, courseList, planOut,
      h('div', {}, directUrl, directSlot)),
    section('2 · Lecture notes → cards (local)',
      'Otter/Turbolearn/Coconote-style notes without the upload: transcript handling, outline, ' +
      'flashcards and quiz all run on this device from text you paste/import. ' +
      'Audio import is manual-labelled — file transcription is not run here.',
      transcript,
      h('div', {}, 'Import transcript: ', transcriptFile),
      h('div', {}, 'Import audio (manual transcription): ', audioFile, audioNote),
      h('div', {},
        lectureBtn('Make notes outline', () => notesOutline(transcript.value)), ' ',
        lectureBtn('Make flashcards', () => {
          lastCards = flashcards(transcript.value);
          return lastCards.length
            ? lastCards.map((c, i) => `${i + 1}. ${c.front}\n   → ${c.back}`).join('\n')
            : 'No definition or key-term sentences found to card — try a fuller transcript.';
        }), ' ',
        h('button', {type: 'button', text: 'Export flashcards (Anki TSV)', onclick: () => {
          lastCards = flashcards(transcript.value);
          if (!lastCards.length) {
            lectureOut.textContent = 'No flashcards to export yet — add a transcript first.';
            return;
          }
          downloadText('lecture-flashcards.tsv', ankiTsv(lastCards));
          lectureOut.textContent = `Exported ${lastCards.length} card(s) as Anki TSV (front<TAB>back, one per line).`;
        }}), ' ',
        lectureBtn('Make quiz (extractive)', () => {
          const quiz = quizQuestions(transcript.value);
          return quiz.length
            ? 'Extractive quiz — questions and answers are copied from your transcript:\n' +
              quiz.map((q, i) => `${i + 1}. ${q.question}\n   Answer: ${q.answer}`).join('\n')
            : 'No quiz questions could be extracted — try a fuller transcript.';
        })),
      lectureOut),
    section('3 · Papers search',
      `Elicit/Consensus-style search and claim table. ${SEMANTIC_SCHOLAR_NOTE} ${CLAIM_TABLE_LABEL}`,
      paperQuery, ' ',
      h('button', {type: 'button', text: 'Search papers', onclick: () => void searchPapers()}),
      paperOut, shelfOut),
    section('4 · Summarize (local brain)',
      'ChatPDF/Recall/Humata-style summary that stays home: extractive and offline by default — ' +
      'sentences are picked from your text, never rewritten, and nothing is sent anywhere. ' +
      'Optional manual route: a local model or bring-your-own-key provider can rewrite a summary ' +
      'elsewhere in AnF; that is labelled there and is not what this button does.',
      sumText,
      h('div', {}, 'Import text/PDF: ', sumFile),
      h('button', {type: 'button', text: 'Summarize offline (extractive)', onclick: () => {
        if (sumText.value.trim().length < 200) {
          sumOut.textContent = 'Paste or import more text first (a few paragraphs).';
          return;
        }
        const s = extractiveSummary(sumText.value, 5);
        sumOut.textContent = `${s.text}\n\n— ${s.picked} of ${s.ofSentences} sentences picked. ${s.method}`;
      }}),
      sumOut),
  );
}
