import {h} from '../views/dom';
import {
  CHANTS, READING_PROMPT, SILENCE_SECONDS, STUDY_OPENING_HONESTY,
  formatClock, openingReceipt, silenceRemaining, type Chant,
} from '../../../shared/domain/study-opening';
import veniCreatorUrl from '../assets/chant/veni-creator-spiritus.ogg';
import veniSancteUrl from '../assets/chant/veni-sancte-spiritus.ogg';
import oSapientiaUrl from '../assets/chant/o-sapientia.ogg';
import salveReginaUrl from '../assets/chant/salve-regina.ogg';

const AUDIO_URLS: Record<string, string> = {
  'veni-creator-spiritus': veniCreatorUrl,
  'veni-sancte-spiritus': veniSancteUrl,
  'o-sapientia': oSapientiaUrl,
  'salve-regina': salveReginaUrl,
};

// Study Opening shelf: chant (bundled, plays in-app one tap, offline) ->
// one minute of silence (real timer, audio paused) -> reading prompt.
// Every control does the work it names; the receipt states what happened.
export function createStudyOpeningPanel(
  capture: (markdown: string) => Promise<void>,
  notify: (message: string) => void,
) {
  const status = h('p', {class: 'hint', role: 'status',
    text: 'Pick a chant and tap Play. It plays here, offline — already in the app, no site, no download wait.'});
  const audio = h('audio', {controls: true, preload: 'none',
    'aria-label': 'Chant player'}) as HTMLAudioElement;
  audio.style.width = '100%';
  let current: Chant = CHANTS[0];
  let loadedId = '';
  let listened = 0;
  let lastTick = 0;
  let generation = 0;
  let receiptSavedFor = '';

  const silenceOut = h('p', {'aria-live': 'off',
    text: `Silence: ${formatClock(SILENCE_SECONDS)} ready. Keep the app open for the minute.`});
  const silenceAnnounce = h('p', {class: 'hint', role: 'status'});
  const readingOut = h('p', {hidden: true});
  let silenceTimer: ReturnType<typeof setTimeout> | undefined;
  let silenceStarted = 0;
  let silenceDone = false;

  const stopSilenceTimer = () => {
    if (silenceTimer) clearTimeout(silenceTimer);
    silenceTimer = undefined;
  };
  const resetSilence = (message: string) => {
    stopSilenceTimer();
    silenceDone = false;
    readingOut.hidden = true;
    silenceOut.textContent = message;
  };
  const startSilence = () => {
    audio.pause();
    stopSilenceTimer();
    silenceDone = false;
    readingOut.hidden = true;
    silenceStarted = Date.now();
    silenceAnnounce.textContent = 'One minute of silence started.';
    const tick = () => {
      const left = silenceRemaining(silenceStarted, Date.now());
      if (left > 0) {
        silenceOut.textContent = `Silence: ${formatClock(left)} remaining. Breathe, let the chant settle.`;
        silenceTimer = setTimeout(tick, 500);
        return;
      }
      silenceTimer = undefined;
      silenceDone = true;
      silenceOut.textContent = 'Silence complete. One minute kept.';
      silenceAnnounce.textContent = 'Silence complete — now read.';
      readingOut.hidden = false;
      readingOut.textContent = READING_PROMPT;
      notify('Silence complete — now read.');
    };
    tick();
  };

  audio.addEventListener('timeupdate', () => {
    const now = audio.currentTime;
    if (lastTick && now > lastTick && now - lastTick < 2) listened += now - lastTick;
    lastTick = now;
  });
  audio.addEventListener('playing', () => {
    if (silenceTimer) resetSilence('Silence cancelled — chant is playing.');
    status.textContent = `Playing ${current.title} in-app (${formatClock(current.durationSeconds)}). ${current.recordingNote}`;
  });
  audio.addEventListener('ended', () => {
    status.textContent = `${current.title} finished (${Math.round(listened)}s heard). Begin the minute of silence.`;
    startSilence();
  });
  audio.addEventListener('error', () => {
    if (loadedId) status.textContent = `Could not play ${current.title} on this device. The text below still works; try another chant.`;
  });

  const select = (chant: Chant, autoplay: boolean) => {
    const gen = ++generation;
    if (chant.id !== current.id || (autoplay && (audio.ended || audio.currentTime === 0))) {
      // New chant, or replaying the same chant from the start: fresh
      // session, so silence/listened never carry across plays.
      resetSilence(`Silence: ${formatClock(SILENCE_SECONDS)} ready. Keep the app open for the minute.`);
      listened = 0;
      lastTick = 0;
      receiptSavedFor = '';
    }
    current = chant;
    audio.setAttribute('aria-label', `Chant player — ${chant.title}`);
    if (loadedId !== chant.id) {
      loadedId = chant.id;
      audio.src = AUDIO_URLS[chant.id];
    }
    status.textContent = `${chant.title} ready (${formatClock(chant.durationSeconds)}). ${chant.recordingNote}`;
    if (autoplay) void audio.play().catch((e: unknown) => {
      if (gen !== generation) return;
      const name = (e as {name?: string})?.name;
      status.textContent = name === 'NotAllowedError'
        ? `Tap Play on the player to hear ${chant.title} (this device blocked autoplay).`
        : `Could not start ${chant.title} on this device. The text below still works.`;
    });
  };

  const cards = h('div', {});
  for (const chant of CHANTS) {
    const latin = h('div', {});
    chant.latin.forEach((line, i) => {
      latin.append(h('p', {lang: 'la'}, h('em', {text: line})),
        h('p', {class: 'hint', text: chant.english[i]}));
    });
    cards.append(h('article', {class: 'callout'},
      h('h4', {text: `${chant.title} · ${formatClock(chant.durationSeconds)}`}),
      h('p', {text: chant.intention}),
      h('p', {class: 'hint', text: chant.recordingNote}),
      h('div', {class: 'row'},
        h('button', {type: 'button', text: `▶ Play ${chant.title}`,
          'aria-label': `Play ${chant.title}`,
          onclick: () => select(chant, true)}),
      ),
      h('details', {}, h('summary', {text: `Latin + English — ${chant.title}`}), latin),
      h('p', {class: 'hint', style: 'overflow-wrap:anywhere',
        text: `Recording: ${chant.performer}. Licence: ${chant.licence}. ` +
          `Source: ${chant.sourcePage} · SHA-256 ${chant.sha256.slice(0, 12)}… · ` +
          `${(chant.bytes / 1048576).toFixed(2)} MiB, bundled unmodified in the app.`}),
    ));
  }

  const receiptButton = h('button', {type: 'button',
    text: 'Save opening receipt to today’s log', onclick: () => {
      const key = `${current.id}:${Math.round(listened)}:${silenceDone}`;
      if (receiptSavedFor === key) { notify('That receipt is already saved.'); return; }
      void capture(openingReceipt(current.title, listened, silenceDone))
        .then(() => { receiptSavedFor = key; notify('Study Opening receipt saved to today’s log.'); })
        .catch((e) => notify(String(e).replace(/^Error: /, '')));
    }});

  const body = h('div', {},
    h('p', {text: STUDY_OPENING_HONESTY}),
    audio,
    status,
    h('div', {class: 'row'},
      h('button', {type: 'button', text: 'Pause', onclick: () => audio.pause()}),
      h('button', {type: 'button', text: 'Stop', onclick: () => {
        audio.pause(); audio.currentTime = 0; lastTick = 0;
        status.textContent = `${current.title} stopped (${Math.round(listened)}s heard).`;
      }}),
      h('button', {type: 'button', text: 'Start 1-minute silence', onclick: startSilence}),
      h('button', {type: 'button', text: 'Cancel silence', onclick: () =>
        resetSilence('Silence cancelled. Start again when ready.')} ),
    ),
    silenceOut,
    silenceAnnounce,
    readingOut,
    h('div', {class: 'row'}, receiptButton),
    cards,
  );
  select(CHANTS[0], false);
  return h('article', {class: 'callout study-opening'},
    h('h3', {text: 'Study Opening — chant, silence, then read'}),
    body);
}
