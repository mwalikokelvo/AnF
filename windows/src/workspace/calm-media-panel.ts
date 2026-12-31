import {h} from '../views/dom';
import {
  CALM_MEDIA_LABEL, SHELF_SOURCES, TRANSLATION_LABEL, addNote,
  addShelfItem, isOpenableLocator, parseCalmState, recordWatch,
  remainingSeconds,
  removeShelfItem, translateCaptionOffline, usageFor,
  visibleSections,
} from '../../../shared/domain/calm-media';
import type {CalmMediaState, ShelfSource}
  from '../../../shared/domain/calm-media';

// Calm media shelf panel. Functioning, local only: the three
// hide toggles remove their section from the rendered surface
// below (absent from the DOM, not dimmed); the daily limit is
// enforced on the watch timer and the log button in this panel —
// at the limit the timer stops and further time is refused. This
// panel does not play media itself: https shelf items open at
// their source (labelled leaves app), local labels stay labels.
// The shelf persists
// in local storage with no account; caption translation runs from
// a built-in dictionary with no network. No extraction, media
// fetching, or ad skipping is offered here: shelf entries point
// at sources the user already legitimately uses.
const STORE_KEY = 'anf.calm-media.v1';

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1)
    .padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function createCalmMediaPanel() {
  let state: CalmMediaState = parseCalmState(
    (() => { try { return localStorage.getItem(STORE_KEY); }
      catch { return null; } })(), today());
  let selectedId = state.shelf[0]?.id ?? '';
  let timerRunning = false;
  let tick: ReturnType<typeof setTimeout> | undefined;

  const status = h('p', {class: 'hint', 'aria-live': 'polite'});
  const surface = h('div', {'aria-label': 'Calm media surface'});
  const shelfList = h('div', {'aria-label': 'Your local shelf'});
  const usageLine = h('p', {class: 'hint', 'aria-live': 'polite'});

  const save = () => {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
    catch { status.textContent = 'Could not save on this device.'; }
  };
  const btn = (text: string, fn: () => void) => {
    const b = h('button', {type: 'button', text,
      style: 'min-height:48px;padding:8px 14px;margin:4px 4px 4px 0'});
    b.addEventListener('click', fn);
    return b;
  };

  function renderUsage() {
    const used = usageFor(state, today());
    const left = remainingSeconds(state, today());
    usageLine.textContent =
      `Today: ${Math.floor(used / 60)} min (${used} sec) watched of ` +
      `${state.dailyLimitMinutes} min limit — ` +
      `${Math.ceil(left / 60)} min left.` +
      (left === 0 ? ' Limit reached: the watch timer will not run ' +
        'again until tomorrow, or raise the limit above.' : '');
  }

  function stopTimer(reason: string) {
    timerRunning = false;
    clearTimeout(tick);
    status.textContent = reason;
    renderUsage();
  }

  function timerTick() {
    if (!timerRunning) return;
    const r = recordWatch(state, 1, today());
    state = r.state;
    save();
    renderUsage();
    if (r.stopped) {
      stopTimer('Daily limit reached — watch timer stopped. ' +
        'That is the gentle stop doing its job.');
      return;
    }
    tick = setTimeout(timerTick, 1000);
  }

  function renderSurface() {
    surface.replaceChildren();
    const sections = visibleSections(state.toggles);
    const selected = state.shelf.find((i) => i.id === selectedId);
    surface.append(h('h4', {text: selected
      ? `Now on your shelf: ${selected.title}`
      : 'Your shelf is empty — add something below.'}));
    if (sections.includes('feed')) {
      const feed = h('section', {'aria-label': 'Feed',
        'data-section': 'feed'});
      feed.append(h('h5', {text: 'Feed'}));
      for (const item of state.shelf)
        feed.append(h('p', {text: `${item.title} (${item.source})`}));
      if (!state.shelf.length)
        feed.append(h('p', {class: 'hint',
          text: 'Nothing here yet.'}));
      surface.append(feed);
    }
    if (sections.includes('comments')) {
      const box = h('section', {'aria-label': 'Comments',
        'data-section': 'comments'});
      box.append(h('h5', {text: 'Comments (your local notes)'}));
      const notes = selected ? state.notes[selected.id] ?? [] : [];
      for (const n of notes) box.append(h('p', {text: n}));
      if (!notes.length)
        box.append(h('p', {class: 'hint',
          text: 'No local notes on this item.'}));
      const input = h('input', {type: 'text',
        'aria-label': 'Add a local note',
        placeholder: 'Add a local note…',
        style: 'min-height:48px;width:100%;box-sizing:border-box'});
      box.append(input, btn('Add note', () => {
        if (!selected) return;
        state = addNote(state, selected.id, input.value);
        save(); renderSurface();
      }));
      surface.append(box);
    }
    if (sections.includes('recommendations')) {
      const rec = h('section', {'aria-label': 'Recommendations',
        'data-section': 'recommendations'});
      rec.append(h('h5', {text: 'Recommendations'}));
      const others = state.shelf.filter((i) => i.id !== selectedId);
      for (const item of others)
        rec.append(h('p', {text: `More like this: ${item.title}`}));
      if (!others.length)
        rec.append(h('p', {class: 'hint',
          text: 'Nothing else on the shelf to suggest.'}));
      surface.append(rec);
    }
    if (!sections.length)
      surface.append(h('p', {class: 'hint',
        text: 'Calm surface: feed, comments and recommendations ' +
          'are all hidden. Only your chosen item remains.'}));
  }

  function renderShelf() {
    shelfList.replaceChildren();
    for (const item of state.shelf) {
      const row = h('p', {});
      row.append(
        h('strong', {text: item.title}),
        document.createTextNode(
          ` — ${item.source} — ${item.locator} `),
        ...(isOpenableLocator(item.locator)
          ? [h('a', {href: item.locator, target: '_blank',
              rel: 'noopener noreferrer',
              text: 'Open at source (leaves app)',
              style: 'display:inline-block;min-height:48px;' +
                'padding:12px 8px'})]
          : []),
        btn('Choose', () => {
          selectedId = item.id; renderSurface();
        }),
        btn('Remove', () => {
          state = removeShelfItem(state, item.id);
          if (selectedId === item.id)
            selectedId = state.shelf[0]?.id ?? '';
          save(); renderShelf(); renderSurface();
        }));
      shelfList.append(row);
    }
    if (!state.shelf.length)
      shelfList.append(h('p', {class: 'hint',
        text: 'Shelf empty. It lives on this device only; ' +
          'no account, nothing synced.'}));
  }

  const toggle = (label: string,
      key: 'hideFeed' | 'hideComments' | 'hideRecommendations') => {
    const box = h('input', {type: 'checkbox',
      'aria-label': label});
    box.checked = state.toggles[key];
    box.addEventListener('change', () => {
      state = {...state,
        toggles: {...state.toggles, [key]: box.checked}};
      save(); renderSurface();
      status.textContent = box.checked
        ? `${label}: hidden — removed from the surface.`
        : `${label}: shown again.`;
    });
    const wrap = h('label', {style: 'display:block;min-height:48px'});
    wrap.append(box, document.createTextNode(` ${label}`));
    return wrap;
  };

  const limitInput = h('input', {type: 'number', min: '1',
    max: '1440', 'aria-label': 'Daily limit in minutes',
    style: 'min-height:48px;width:110px'});
  limitInput.value = String(state.dailyLimitMinutes);
  limitInput.addEventListener('change', () => {
    const n = Number(limitInput.value);
    if (Number.isFinite(n) && n >= 1) {
      state = {...state,
        dailyLimitMinutes: Math.min(1440, Math.round(n))};
      save(); renderUsage();
      status.textContent =
        `Daily limit set to ${state.dailyLimitMinutes} minutes.`;
    }
  });

  const titleInput = h('input', {type: 'text',
    'aria-label': 'Shelf item title', placeholder: 'Title',
    style: 'min-height:48px;width:100%;box-sizing:border-box'});
  const sourceSel = h('select', {'aria-label': 'Shelf source',
    style: 'min-height:48px'});
  for (const s of SHELF_SOURCES)
    sourceSel.append(h('option', {value: s, text: s}));
  const locatorInput = h('input', {type: 'text',
    'aria-label': 'Shelf item locator',
    placeholder: 'https link or local library label',
    style: 'min-height:48px;width:100%;box-sizing:border-box'});

  const captionInput = h('textarea', {
    'aria-label': 'Caption text to translate offline', rows: '3',
    placeholder: 'Paste a caption line…',
    style: 'width:100%;box-sizing:border-box'});
  const directionSel = h('select', {
    'aria-label': 'Translation direction',
    style: 'min-height:48px'});
  directionSel.append(
    h('option', {value: 'es-en', text: 'Spanish to English'}),
    h('option', {value: 'en-es', text: 'English to Spanish'}));
  const captionOut = h('p', {'aria-live': 'polite',
    'aria-label': 'Translated caption'});

  const panel = h('section', {class: 'calm-media-panel'});
  panel.append(
    h('h3', {text: 'Calm media shelf'}),
    h('p', {class: 'hint', text: CALM_MEDIA_LABEL}),
    toggle('Hide feed', 'hideFeed'),
    toggle('Hide comments', 'hideComments'),
    toggle('Hide recommendations', 'hideRecommendations'),
    surface,
    h('h4', {text: 'Daily limit'}),
    h('label', {text: 'Minutes per day '}, limitInput),
    usageLine,
    btn('Start watch timer', () => {
      if (timerRunning) {
        status.textContent = 'Watch timer is already running.';
        return;
      }
      if (remainingSeconds(state, today()) === 0) {
        stopTimer('Daily limit already reached — ' +
          'the watch timer stays stopped.');
        return;
      }
      timerRunning = true;
      status.textContent = 'Watch timer running. It stops ' +
        'itself at your daily limit.';
      timerTick();
    }),
    btn('Stop timer', () => stopTimer('Watch timer stopped.')),
    btn('Log 1 minute watched', () => {
      const r = recordWatch(state, 60, today());
      state = r.state; save(); renderUsage();
      status.textContent = r.allowed === 0
        ? 'Refused: daily limit already reached.'
        : `Logged ${r.allowed} seconds.` +
          (r.stopped ? ' Limit reached — watch timer stopped.' : '');
      if (r.stopped && timerRunning)
        stopTimer('Daily limit reached — watch timer stopped.');
    }),
    h('h4', {text: 'Local shelf (no account)'}),
    shelfList,
    titleInput, sourceSel, locatorInput,
    btn('Add to shelf', () => {
      const r = addShelfItem(state, titleInput.value,
        sourceSel.value as ShelfSource, locatorInput.value,
        new Date().toISOString());
      if (r.error) { status.textContent = r.error; return; }
      state = r.state;
      selectedId = state.shelf[state.shelf.length - 1].id;
      titleInput.value = ''; locatorInput.value = '';
      save(); renderShelf(); renderSurface();
      status.textContent = 'Added to your local shelf.';
    }),
    h('h4', {text: 'Offline caption translation'}),
    h('p', {class: 'hint', text: TRANSLATION_LABEL}),
    captionInput, directionSel,
    btn('Translate offline', () => {
      const r = translateCaptionOffline(captionInput.value,
        directionSel.value as 'es-en' | 'en-es');
      captionOut.textContent = r.totalWords === 0
        ? 'Nothing to translate yet.'
        : `${r.text}  (${r.translatedWords}/${r.totalWords} ` +
          `words in the offline dictionary, ` +
          `${Math.round(r.coverage * 100)}% coverage)`;
    }),
    captionOut,
    status,
  );
  renderShelf();
  renderSurface();
  renderUsage();
  return panel;
}
