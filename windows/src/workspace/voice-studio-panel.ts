import {h} from '../views/dom';
import {
  JOB_LIMITS, SERVICE_TRUTH, STYLE_PRESETS,
  addHistory, applyPronunciations, buildSrt, chunkScript, designBrief,
  estimateScript, extractImportText, filterVoices, jobPacket,
  licenceReceipt, loadFavourites, loadHistory, playbackStep,
  resolveLocalVoice, snapshotQueue, toggleFavourite,
  validateCloneSample, voiceLanguages,
  type JobKind, type ScriptChunk, type UtteranceOutcome,
} from '../../../shared/domain/voice-studio';

// Voice Studio: the honest local version of the free cloud TTS tools.
// Paste a long script, it chunks itself (pause tags + dialogue honoured),
// plays through a device voice you searched/filtered/previewed, and exports
// a packet (chunks + estimated SRT + licence receipt). Device voices are
// stock synthetic voices — never the voice pack. Clone/design/dub/music
// are consent-checked job packets; no engine is faked and nothing uploads.
export function createVoiceStudioPanel() {
  const status = h('p', {class: 'hint', role: 'status',
    text: 'Local voice studio: long scripts chunk and play on this device. Stock device voice — not your voice pack. Nothing is uploaded: only on-device voices ever speak here; network voices may be listed but are never used.'});
  const row = (...kids: (Node | string)[]) =>
    h('div', {class: 'row', style: 'display:flex;flex-wrap:wrap;gap:8px;align-items:center'}, ...kids);
  const synth = () => (typeof speechSynthesis !== 'undefined' ? speechSynthesis : null);
  let favourites: string[] = [];
  try { favourites = loadFavourites(localStorage); } catch { favourites = []; }
  let selectedVoiceName = '';
  let chunks: ScriptChunk[] = [];
  let playing = false;
  let playToken = 0;

  const titleInput = h('input', {'aria-label': 'Script title', placeholder: 'Title (for history + receipt)', maxlength: 120, style: 'flex:1;min-width:180px'});
  const scriptInput = h('textarea', {'aria-label': 'Script to speak', rows: 7,
    placeholder: 'Paste or write the script. Long is fine — it chunks itself. Use [break 2s] for pauses, and "Ana: line" for dialogue.',
    style: 'width:100%'});
  const pronInput = h('textarea', {'aria-label': 'Pronunciations, one per line as word = respelling', rows: 2,
    placeholder: 'Pronunciations, one per line:  Meinrad = mine-rad', style: 'width:100%'});
  const estimateBox = h('p', {class: 'hint', role: 'status'});
  const chunkBox = h('div', {});

  const fileInput = h('input', {type: 'file', accept: '.txt,.md,.srt,.vtt,.html,.htm', 'aria-label': 'Import script file'});
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    const result = extractImportText(file.name, await file.text());
    if (result.error) { status.textContent = result.error; return; }
    scriptInput.value = result.text;
    if (!titleInput.value) titleInput.value = file.name.replace(/\.[^.]+$/, '');
    refresh();
    status.textContent = `Imported ${file.name}: ${result.text.length} characters, ready to chunk and play.`;
  });

  // ------------------------------------------------------------- voices
  const voiceSearch = h('input', {'aria-label': 'Search voices', placeholder: 'Search voices…', style: 'flex:1;min-width:140px'});
  const langSelect = h('select', {'aria-label': 'Voice language'});
  const localOnly = h('input', {type: 'checkbox', checked: true, 'aria-label': 'On-device voices only'});
  const voiceBox = h('div', {});
  const previewText = () => (scriptInput.value.trim().slice(0, 120) || 'Hello. This is how I sound reading your script.');

  // Every utterance re-resolves its voice at speak time: only a known
  // on-device (localService) voice may speak under the nothing-uploaded
  // promise — the local-only filter governs synthesis, not just display,
  // and there is no silent fallback to a network/browser-default voice.
  function speakOnce(text: string, voiceName: string, rate: number, pitch: number,
    onDone: (outcome: UtteranceOutcome, reason?: string) => void) {
    const s = synth();
    if (!s) {
      const reason = 'No speech voices in this WebView — nothing was spoken. Export the packet instead.';
      status.textContent = reason;
      onDone('error', reason); return;
    }
    const resolved = resolveLocalVoice(s.getVoices(), voiceName);
    if (!resolved.voice) { status.textContent = resolved.error; onDone('error', resolved.error); return; }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = resolved.voice;
    utterance.lang = resolved.voice.lang;
    utterance.rate = rate;
    utterance.pitch = pitch;
    let done = false;
    const finish = (outcome: UtteranceOutcome) => { if (!done) { done = true; onDone(outcome); } };
    utterance.onend = () => finish('ended');
    utterance.onerror = () => finish('error');
    s.speak(utterance);
  }

  function renderVoices() {
    const s = synth();
    const all = s ? s.getVoices() : [];
    const langs = voiceLanguages(all);
    const current = langSelect.value;
    langSelect.replaceChildren(
      h('option', {value: '', text: 'All languages'}),
      ...langs.map((l) => h('option', {value: l, text: l === 'es' ? 'es — Spanish' : l})));
    langSelect.value = langs.includes(current) ? current : '';
    const shown = filterVoices(all, {
      query: voiceSearch.value, lang: langSelect.value,
      localOnly: localOnly.checked, favourites,
    }).slice(0, 40);
    voiceBox.replaceChildren(h('p', {class: 'hint', text: all.length
      ? `${all.length} device voices, ${langs.length} languages. Showing ${shown.length}. Favourites first; choice persists.`
      : 'No device voices reported yet — they can arrive a moment after opening. Export still works.'}));
    for (const voice of shown) {
      const fav = favourites.includes(voice.name);
      voiceBox.append(row(
        h('span', {style: 'flex:1;min-width:200px',
          text: `${fav ? '★ ' : ''}${voice.name} · ${voice.lang}${voice.localService ? ' · on-device' : ' · network voice — never used here (nothing uploaded)'}${selectedVoiceName === voice.name ? ' · selected' : ''}`}),
        h('button', {type: 'button', text: 'Preview', onclick: () => {
          playToken++; playing = false;
          synth()?.cancel();
          speakOnce(previewText(), voice.name, rateValue(), pitchValue(), (outcome, reason) => {
            if (outcome === 'error' && !reason) {
              status.textContent = `Preview with ${voice.name} stopped with an error. Try another on-device voice.`;
            }
          });
        }}),
        h('button', {type: 'button', text: 'Use', onclick: () => {
          if (!voice.localService) {
            status.textContent = `“${voice.name}” is a network voice — it stays listed for reference but is never used here, so your script cannot be sent off this device. Pick an on-device voice.`;
            return;
          }
          selectedVoiceName = voice.name;
          try { localStorage.setItem('anf.voice-studio.voice.v1', voice.name); } catch { /* session only */ }
          renderVoices();
          status.textContent = `Voice set: ${voice.name} (${voice.lang}). Stock synthetic voice, not your pack.`;
        }}),
        h('button', {type: 'button', text: fav ? 'Unfavourite' : 'Favourite', onclick: () => {
          try { favourites = toggleFavourite(localStorage, voice.name); } catch { /* session only */ }
          renderVoices();
        }}),
      ));
    }
  }
  voiceSearch.addEventListener('input', renderVoices);
  langSelect.addEventListener('change', renderVoices);
  localOnly.addEventListener('change', renderVoices);
  try { selectedVoiceName = localStorage.getItem('anf.voice-studio.voice.v1') ?? ''; } catch { selectedVoiceName = ''; }
  synth()?.addEventListener?.('voiceschanged', renderVoices);

  // ------------------------------------------------------------ prosody
  const styleSelect = h('select', {'aria-label': 'Speaking style'},
    ...STYLE_PRESETS.map((s) => h('option', {value: s.id, text: s.label})));
  const rateInput = h('input', {type: 'range', min: '0.5', max: '2', step: '0.05', value: '1', 'aria-label': 'Speed'});
  const pitchInput = h('input', {type: 'range', min: '0.5', max: '1.5', step: '0.05', value: '1', 'aria-label': 'Pitch'});
  const rateValue = () => Number(rateInput.value) || 1;
  const pitchValue = () => Number(pitchInput.value) || 1;
  styleSelect.addEventListener('change', () => {
    const preset = STYLE_PRESETS.find((s) => s.id === styleSelect.value);
    if (preset) { rateInput.value = String(preset.rate); pitchInput.value = String(preset.pitch); refresh(); }
  });
  rateInput.addEventListener('input', refresh);
  pitchInput.addEventListener('input', refresh);

  const pauseBtn = (label: string, tag: string) => h('button', {type: 'button', text: label, onclick: () => {
    const at = scriptInput.selectionStart ?? scriptInput.value.length;
    scriptInput.value = `${scriptInput.value.slice(0, at)} ${tag} ${scriptInput.value.slice(at)}`;
    refresh();
  }});

  // ------------------------------------------------------------- playing
  function refresh() {
    const spoken = applyPronunciations(scriptInput.value, pronInput.value);
    chunks = chunkScript(spoken, 1800);
    const est = estimateScript(spoken, rateValue());
    estimateBox.textContent = est.characters
      ? `${est.characters} characters · ${est.words} words · about ${est.minutes.toFixed(1)} min at this speed · ${chunks.length} chunk(s) here (cloud caps would need ${est.chunksAt2000}×2,000-char or ${est.chunksAt1000}×1,000-char conversions; Lovevoice ≈ ${est.lovevoiceCredits} credits, NaturalReader commercial ≈ ${est.naturalReaderCredits[0]}-${est.naturalReaderCredits[1]} credits).`
      : 'Write or import a script — length, time, chunks and cloud-credit cost appear here before anything plays.';
    chunkBox.replaceChildren(...chunks.slice(0, 12).map((c) =>
      h('p', {class: 'hint', 'data-chunk': String(c.index),
        text: `${c.index + 1}. ${c.speaker ? `${c.speaker}: ` : ''}${c.text.slice(0, 160)}${c.text.length > 160 ? '…' : ''}${c.pauseAfterMs ? ` [pause ${(c.pauseAfterMs / 1000).toFixed(1)}s]` : ''}`})));
    if (chunks.length > 12) chunkBox.append(h('p', {class: 'hint', text: `…and ${chunks.length - 12} more chunks in the queue.`}));
  }
  scriptInput.addEventListener('input', refresh);
  pronInput.addEventListener('input', refresh);

  const historyBox = h('div', {});
  function renderHistory() {
    let entries: ReturnType<typeof loadHistory> = [];
    try { entries = loadHistory(localStorage); } catch { entries = []; }
    historyBox.replaceChildren(h('p', {class: 'hint', text: entries.length
      ? 'History (this device only): ' + entries.slice(0, 8)
          .map((e) => `${e.title || 'untitled'} · ${e.characters} chars · ${e.voice || 'on-device voice'} · ${e.at.slice(0, 10)}`).join(' | ')
      : 'No voice history yet — played scripts land here, on this device only.'}));
  }

  // Playback runs on the snapshot approved at Play time (queue + voice +
  // rate/pitch): editing, importing or re-picking a voice mid-run changes
  // the preview, never what remains to be spoken. Only a clean utterance
  // end advances; an error stops the queue truthfully where it is.
  function playFrom(index: number, token: number, queue: readonly ScriptChunk[],
    voiceName: string, rate: number, pitch: number) {
    if (token !== playToken) return;
    const chunk = queue[index];
    if (!chunk) return;
    status.textContent = `Playing chunk ${index + 1} of ${queue.length} with on-device voice ${voiceName}${chunk.speaker ? ` (${chunk.speaker})` : ''}…`;
    speakOnce(chunk.text, voiceName, rate, pitch, (outcome, reason) => {
      if (token !== playToken) return;
      const step = playbackStep(index, queue.length, outcome);
      if (step.action === 'stopped-error') {
        playing = false;
        status.textContent = reason
          ? `${reason} Queue stopped at chunk ${index + 1} of ${queue.length} — it did not finish.`
          : `The voice stopped with an error at chunk ${index + 1} of ${queue.length} — the queue did not finish. Try another on-device voice, then play again.`;
        return;
      }
      if (step.action === 'finished') {
        playing = false;
        status.textContent = `Finished ${queue.length} chunk(s). Export the packet to keep script, subtitles and receipt together.`;
        return;
      }
      if (chunk.pauseAfterMs > 0) {
        setTimeout(() => playFrom(step.index, token, queue, voiceName, rate, pitch), chunk.pauseAfterMs);
      } else playFrom(step.index, token, queue, voiceName, rate, pitch);
    });
  }

  const playBtn = h('button', {type: 'button', text: 'Play queue', onclick: () => {
    refresh();
    if (!chunks.length) { status.textContent = 'Write or import a script first.'; return; }
    const s = synth();
    if (!s) { status.textContent = 'No speech voices in this WebView — nothing was spoken. Export the packet instead.'; return; }
    const resolved = resolveLocalVoice(s.getVoices(), selectedVoiceName);
    if (!resolved.voice) { status.textContent = resolved.error; return; }
    const queue = snapshotQueue(chunks);
    const voiceName = resolved.voice.name;
    const rate = rateValue();
    const pitch = pitchValue();
    synth()?.cancel();
    playing = true;
    const token = ++playToken;
    try {
      addHistory(localStorage, {
        title: titleInput.value.trim(), characters: scriptInput.value.length,
        voice: voiceName, at: new Date().toISOString(),
      });
      renderHistory();
    } catch { /* history is best-effort */ }
    playFrom(0, token, queue, voiceName, rate, pitch);
  }});
  const pauseBtnEl = h('button', {type: 'button', text: 'Pause', onclick: () => { synth()?.pause(); status.textContent = 'Paused.'; }});
  const resumeBtn = h('button', {type: 'button', text: 'Resume', onclick: () => { synth()?.resume(); status.textContent = playing ? 'Resumed.' : 'Nothing playing to resume.'; }});
  const stopBtn = h('button', {type: 'button', text: 'Stop', onclick: () => {
    playToken++; playing = false; synth()?.cancel(); status.textContent = 'Stopped.';
  }});

  function download(name: string, text: string) {
    const url = URL.createObjectURL(new Blob([text], {type: 'text/plain;charset=utf-8'}));
    const a = h('a', {href: url, download: name});
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  const exportBtn = h('button', {type: 'button', text: 'Export packet (.md + .srt)', onclick: () => {
    refresh();
    if (!chunks.length) { status.textContent = 'Write or import a script first.'; return; }
    const title = titleInput.value.trim() || 'voice-script';
    const packet = [
      licenceReceipt({
        title, voiceName: (() => {
          const s = synth();
          const resolved = s ? resolveLocalVoice(s.getVoices(), selectedVoiceName) : null;
          return resolved?.voice ? resolved.voice.name : 'none spoken here — no on-device voice resolved';
        })(), source: 'device',
        characters: scriptInput.value.length, dateIso: new Date().toISOString(),
      }),
      '', '## Chunks',
      ...chunks.map((c) => `${c.index + 1}. ${c.speaker ? `${c.speaker}: ` : ''}${c.text}${c.pauseAfterMs ? ` [break ${c.pauseAfterMs}ms]` : ''}`),
      '', '## Script', scriptInput.value.trim(),
    ].join('\n');
    download(`${title.replace(/[^\w-]+/g, '-')}.voice-packet.md`, packet);
    download(`${title.replace(/[^\w-]+/g, '-')}.srt`, buildSrt(chunks, rateValue()));
    status.textContent = 'Packet exported: receipt + chunks + script, plus estimated-timing subtitles. No audio file is claimed — device speech cannot be saved as MP3 here.';
  }});

  // ------------------------------------------------- clone/design/jobs
  const consentBox = h('input', {type: 'checkbox', 'aria-label': 'I consent to cloning this voice'});
  const ownBox = h('input', {type: 'checkbox', 'aria-label': 'This is my own voice or I hold written permission'});
  const cloneLang = h('input', {'aria-label': 'Clone language or accent', placeholder: 'Language/accent, e.g. English (US)', style: 'min-width:180px'});
  const sampleInput = h('input', {type: 'file', accept: 'audio/*', 'aria-label': 'Voice sample file'});
  const cloneBox = h('p', {class: 'hint', role: 'status', text: 'Clone gate: consent + own voice + a clear 5-30s sample. The sample stays on this device; this writes a job packet, it does not render a clone.'});
  let sampleSeconds: number | undefined;
  sampleInput.addEventListener('change', () => {
    const file = sampleInput.files?.[0];
    sampleSeconds = undefined;
    if (!file) return;
    const audio = new Audio(URL.createObjectURL(file));
    audio.addEventListener('loadedmetadata', () => {
      sampleSeconds = Number.isFinite(audio.duration) ? audio.duration : undefined;
      cloneBox.textContent = `Sample ${file.name}: ${sampleSeconds?.toFixed(1) ?? '?'}s, ${(file.size / 1024).toFixed(0)} KB. Now tick consent and check.`;
    });
    audio.addEventListener('error', () => { cloneBox.textContent = 'Could not read that sample length — try MP3/WAV.'; });
  });
  const cloneBtn = h('button', {type: 'button', text: 'Check clone gate + packet', onclick: () => {
    const check = validateCloneSample({
      seconds: sampleSeconds, sizeBytes: sampleInput.files?.[0]?.size,
      consent: consentBox.checked, ownVoice: ownBox.checked, language: cloneLang.value,
    });
    if (!check.ok) { cloneBox.textContent = `Blocked: ${check.errors.join(' ')}`; return; }
    cloneBox.textContent = `Gate passed${check.warnings.length ? ` (${check.warnings.join(' ')})` : ''}. Packet downloaded — render only with a local engine or snapshotted terms, label synthetic.`;
    download('voice-clone-job.md', jobPacket('clone', {
      language: cloneLang.value, sampleSeconds: sampleSeconds?.toFixed(1) ?? 'unknown',
      consent: 'recorded in panel', script: scriptInput.value.trim().slice(0, 1000),
    }) + '\n\n' + licenceReceipt({
      title: titleInput.value.trim() || 'clone job', voiceName: 'own voice (clone)',
      source: 'clone', characters: scriptInput.value.length, dateIso: new Date().toISOString(),
    }));
  }});

  const designInput = h('input', {'aria-label': 'Designed voice description', placeholder: 'Design a voice: warm, deep, Kenyan English, calm narrator…', style: 'flex:1;min-width:220px'});
  const designBtn = h('button', {type: 'button', text: 'Download design brief', onclick: () => {
    download('voice-design-brief.md', designBrief({
      tone: designInput.value, language: cloneLang.value || 'English', script: scriptInput.value,
    }));
    status.textContent = 'Design brief downloaded. Original voice only — no real person imitated.';
  }});

  const jobSelect = h('select', {'aria-label': 'Job kind'},
    ...(Object.keys(JOB_LIMITS) as JobKind[]).map((k) => h('option', {value: k, text: k})));
  const jobNotes = h('input', {'aria-label': 'Job details', placeholder: 'Job details (source, target language, style…)', style: 'flex:1;min-width:220px'});
  const jobBtn = h('button', {type: 'button', text: 'Download job packet', onclick: () => {
    const kind = jobSelect.value as JobKind;
    download(`voice-job-${kind}.md`, jobPacket(kind, {details: jobNotes.value, script: scriptInput.value.trim().slice(0, 2000)}));
    status.textContent = `${kind} packet downloaded. ${JOB_LIMITS[kind]} No engine ran here.`;
  }});

  refresh(); renderVoices(); renderHistory();
  return h('details', {class: 'voice-studio-panel', open: true},
    h('summary', {text: 'VOICE STUDIO — long scripts, device voices, honest free-TTS truth'}),
    status,
    h('h4', {text: '1 · Script (paste, write, or import a file)'}),
    row(titleInput, fileInput),
    scriptInput,
    pronInput,
    row(pauseBtn('Insert short pause', '[break 1s]'), pauseBtn('Insert long pause', '[break 3s]')),
    estimateBox,
    chunkBox,
    h('h4', {text: '2 · Voice (search, language, preview, favourite)'}),
    row(voiceSearch, langSelect, h('label', {}, localOnly, ' on-device only')),
    voiceBox,
    h('h4', {text: '3 · Style and playback'}),
    row(styleSelect, h('label', {}, 'Speed ', rateInput), h('label', {}, 'Pitch ', pitchInput)),
    row(playBtn, pauseBtnEl, resumeBtn, stopBtn, exportBtn),
    historyBox,
    h('h4', {text: '4 · Own-voice clone gate, voice design, other voice jobs'}),
    row(h('label', {}, consentBox, ' I consent'), h('label', {}, ownBox, ' my own voice / written permission'), cloneLang, sampleInput, cloneBtn),
    cloneBox,
    row(designInput, designBtn),
    row(jobSelect, jobNotes, jobBtn),
    h('h4', {text: '5 · “Free unlimited” truth check (studied reel vs primary pages)'}),
    ...SERVICE_TRUTH.map((s) => h('p', {class: 'hint',
      text: `${s.name} [${s.verdict}] — reel: ${s.videoClaim}. Checked: ${s.checked} Limits: ${s.limits}`})),
    h('p', {class: 'hint', text: 'Spanish listening: filter voices to “es”, paste your own sentences, play slow. Books: stock voices stay labelled stock, never your pack. No comment-for-links, no sign-up, no captcha-solving, no spending in this panel.'}));
}
