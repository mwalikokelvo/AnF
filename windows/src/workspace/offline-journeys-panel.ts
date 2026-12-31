import {h} from '../views/dom';
import {
  AI_VERIFY_STEPS, MAP_MANUAL_STEPS, MESH_LIMITS, PHRASES, REGION_PACKS,
  STARTER_ARTICLES, ackMesh, addArticle, composeMesh, deleteArticle,
  exportLibrary, exportMeshBundle, importLibrary, importMeshBundle,
  librarySizeKb, libraryTags, openJourneysSession, packExpiry, phoneBrainCheck,
  planMapPacks, relayMesh, searchLibrary, sweepMesh,
  translateOffline, type JourneysState,
} from '../../../shared/domain/offline-journeys';

// The five offline pillars as working journeys inside the readiness
// kit: read/search your own library, verify the on-device AI, plan
// map region packs, translate ES<->EN, and queue mesh messages that
// relay by bundle. Everything is local; nothing downloads itself.
export function createOfflineJourneysPanel() {
  const session = openJourneysSession({getItem: (k) => localStorage.getItem(k),
    setItem: (k, v) => localStorage.setItem(k, v)});
  let state: JourneysState = session.state;
  const today = () => new Date().toISOString().slice(0, 10);
  const now = () => new Date().toISOString();
  const out = (cls: string) => h('p', {class: `hint ${cls}`, role: 'status'});
  const storageOut = out('offline-storage-out');
  storageOut.textContent = session.problem ?? '';
  const persist = (next: JourneysState, status: HTMLElement) => {
    if (!session.commit(next)) {
      const msg = session.problem ?? 'Not saved. Your existing saved journeys are unchanged. Retry, or reopen if another view changed the stored journeys.';
      storageOut.textContent = msg;
      status.textContent = msg;
      return false;
    }
    state = next;
    storageOut.textContent = '';
    return true;
  };

  // 1. Library
  const libTitle = h('input', {type: 'text', placeholder: 'Article title',
    'aria-label': 'Offline article title'});
  const libTags = h('input', {type: 'text', placeholder: 'tags, comma separated',
    'aria-label': 'Offline article tags'});
  const libBody = h('textarea', {rows: '3', placeholder: 'Paste an article, guide or note to keep offline…',
    'aria-label': 'Offline article text'});
  const libSearch = h('input', {type: 'search', placeholder: 'Search your offline library',
    'aria-label': 'Search offline library'});
  const libOut = out('offline-library-out');
  const libList = h('div', {class: 'offline-library-list'});
  let activeTag = '';
  const libReader = h('div', {class: 'offline-library-reader'});
  const renderLibrary = () => {
    if (session.problem) { libOut.textContent = session.problem; libList.replaceChildren(); return; }
    const hits = searchLibrary(state.library, libSearch.value, activeTag || undefined);
    libList.replaceChildren(
      ...libraryTags(state.library).map((t) => h('button', {
        type: 'button', class: 'secondary',
        text: `${activeTag === t.tag ? '✓ ' : ''}${t.tag} (${t.count})`,
        'aria-label': `Filter library by tag ${t.tag}`,
        onclick: () => { activeTag = activeTag === t.tag ? '' : t.tag; renderLibrary(); }})),
      ...hits.slice(0, 8).map((hit) => h('div', {class: 'row'},
        h('button', {type: 'button', class: 'secondary',
          text: `Read: ${hit.article.title}`,
          onclick: () => libReader.replaceChildren(
            h('h5', {text: hit.article.title}),
            h('p', {class: 'hint',
              text: `${hit.article.source} · saved ${hit.article.addedAt || 'earlier'} · tags: ${hit.article.tags.join(', ') || 'none'}`}),
            h('p', {text: hit.article.body}))}),
        h('span', {class: 'hint', text: hit.snippet}),
        h('button', {type: 'button', class: 'secondary',
          text: `Delete ${hit.article.title}`,
          onclick: () => {
            if (!persist({...state, library: deleteArticle(state.library, hit.article.id)}, libOut)) return;
            libReader.replaceChildren(); renderLibrary(); }}))));
    libOut.textContent = session.problem ?? (state.library.length
      ? `${state.library.length} article(s), about ${librarySizeKb(state.library)} KB on this device${activeTag ? `, filtered by tag "${activeTag}" (${hits.length} shown)` : ''}. Full text reads in airplane mode — tap Read.`
      : 'No articles yet. Add the original starter guides below, paste guides you own, or import a text file; big packs (Gutenberg, Wikipedia, Khan, medicine, farming) download in-app in Settings → Offline library.');
  };
  libSearch.addEventListener('input', renderLibrary);
  const libFile = h('input', {type: 'file', accept: '.txt,.md,.markdown,text/plain',
    'aria-label': 'Import a text or markdown file into the offline library'});
  let readingFile = false;
  const importFile = async () => {
    const file = libFile.files?.[0];
    if (!file) return;
    if (readingFile) { libOut.textContent = 'Another file read is still pending. Choose Retry file import when it finishes.'; return; }
    readingFile = true;
    try {
      const text = await file.text();
      if (libFile.files?.[0] !== file) {
        libOut.textContent = 'File selection changed. Select Retry file import to use the new file.';
        return;
      }
      const r = addArticle(state.library, {
        title: file.name.replace(/\.(txt|md|markdown)$/i, ''),
        body: text, source: 'imported file'}, today());
      if (!persist({...state, library: r.library}, libOut)) return;
      renderLibrary(); libOut.textContent = r.note;
      libFile.value = '';
    } catch (e) { libOut.textContent = (e as Error).message; }
    finally { readingFile = false; }
  };
  libFile.addEventListener('change', importFile);
  const libRetry = h('button', {type: 'button', class: 'secondary',
    text: 'Retry file import', onclick: () => { void importFile(); }});
  const libAdd = h('button', {type: 'button', text: 'Save to offline library',
    onclick: () => {
      try {
        const r = addArticle(state.library, {title: libTitle.value,
          body: libBody.value,
          tags: libTags.value.split(',')}, today());
        if (!persist({...state, library: r.library}, libOut)) return;
        renderLibrary();
        libOut.textContent = r.note;
        if (r.added) { libTitle.value = ''; libBody.value = ''; libTags.value = ''; }
      } catch (e) { libOut.textContent = (e as Error).message; }
    }});
  const libBundle = h('textarea', {rows: '3',
    placeholder: 'Library export appears here; paste an export to import it',
    'aria-label': 'Offline library export import'});
  const libStarter = h('button', {type: 'button', class: 'secondary',
    text: 'Add starter guides (original)', onclick: () => {
      let added = 0;
      let library = state.library;
      for (const s of STARTER_ARTICLES) {
        const r = addArticle(library, {...s, source: 'AnF starter (original)'}, today());
        library = r.library; if (r.added) added++;
      }
      if (!persist({...state, library}, libOut)) return;
      renderLibrary();
      libOut.textContent = added ? `${added} starter guide(s) saved offline.` : 'Starter guides already in your library.';
    }});
  const libExport = h('button', {type: 'button', class: 'secondary',
    text: 'Export library', onclick: () => {
      if (session.problem) { libOut.textContent = session.problem; return; }
      libBundle.value = exportLibrary(state.library); }});
  const libImport = h('button', {type: 'button', class: 'secondary',
    text: 'Import library', onclick: () => {
      try {
        const r = importLibrary(state.library, libBundle.value, today());
        if (!persist({...state, library: r.library}, libOut)) return;
        renderLibrary();
        libOut.textContent = `Imported ${r.added} article(s), skipped ${r.skipped}.`;
      } catch (e) { libOut.textContent = (e as Error).message; }
    }});
  renderLibrary();

  // 2. On-device AI verify (phone brain itself lives elsewhere)
  const aiModel = h('input', {type: 'checkbox', 'aria-label': 'Model downloaded on device'});
  const aiAnswered = h('input', {type: 'checkbox', 'aria-label': 'Answered in airplane mode'});
  const aiFree = h('input', {type: 'number', min: '0', step: '0.5', value: '8',
    'aria-label': 'Free space for the AI model in gigabytes'});
  const aiOut = out('offline-ai-out');
  const renderAi = () => {
    aiOut.textContent = AI_VERIFY_STEPS + ' ' + phoneBrainCheck({
      modelName: 'local model', modelOnDevice: aiModel.checked,
      answeredOffline: aiAnswered.checked,
      freeGb: Number(aiFree.value) || 0}).headline;
  };
  aiModel.addEventListener('change', renderAi);
  aiAnswered.addEventListener('change', renderAi);
  aiFree.addEventListener('input', renderAi);
  renderAi();

  // 3. Maps region packs
  const mapFree = h('input', {type: 'number', min: '0', step: '1', value: '32',
    'aria-label': 'Space available for map packs in gigabytes'});
  const mapOut = out('offline-maps-out');
  const mapRows = h('div', {class: 'offline-maps-packs'});
  const renderMaps = () => {
    if (session.problem) { mapOut.textContent = session.problem; return; }
    mapOut.textContent = MAP_MANUAL_STEPS + ' ' + planMapPacks(state.mapPacks, Number(mapFree.value)).headline;
    const expiry = packExpiry(state.downloaded, today());
    if (expiry.length) {
      mapOut.textContent += ' Downloaded: ' + expiry.map((e) =>
        `${e.packId} ${e.ageDays}d old${e.stale ? ' — STALE, refresh' : ''}`).join('; ') + '.';
    }
  };
  for (const pack of REGION_PACKS) {
    const box = h('input', {type: 'checkbox',
      'aria-label': `${pack.label} map pack`});
    box.checked = state.mapPacks.includes(pack.id);
    box.addEventListener('change', () => {
      const mapPacks = box.checked
        ? [...new Set([...state.mapPacks, pack.id])]
        : state.mapPacks.filter((id) => id !== pack.id);
      if (!persist({...state, mapPacks}, mapOut)) { box.checked = state.mapPacks.includes(pack.id); return; }
      renderMaps();
    });
    const done = h('button', {type: 'button', class: 'secondary',
      text: 'Downloaded + opened offline', onclick: () => {
        const downloaded = [...state.downloaded.filter((d) => d.packId !== pack.id),
          {packId: pack.id, downloadedAt: today(), openedOffline: true}];
        if (!persist({...state, downloaded}, mapOut)) return;
        renderMaps();
      }});
    mapRows.append(h('div', {class: 'row'}, box,
      h('span', {text: `${pack.label} (~${pack.estGb} GB est.) — ${pack.note}`}), done));
  }
  mapFree.addEventListener('input', renderMaps);
  const placeName = h('input', {type: 'text', placeholder: 'Saved place (home, clinic, hall…)',
    'aria-label': 'Saved place name'});
  const placeNote = h('input', {type: 'text', placeholder: 'Note (address, landmark, hours)',
    'aria-label': 'Saved place note'});
  const placeList = h('div', {class: 'offline-maps-places'});
  const renderPlaces = () => {
    if (session.problem) { mapOut.textContent = session.problem; placeList.replaceChildren(); return; }
    placeList.replaceChildren(...state.places.map((pl) => h('div', {class: 'row'},
      h('span', {class: 'hint', text: `${pl.name}${pl.note ? ' — ' + pl.note : ''}`}),
      h('button', {type: 'button', class: 'secondary', text: `Delete place ${pl.name}`,
        onclick: () => {
          if (!persist({...state, places: state.places.filter((x) => x.name !== pl.name)}, mapOut)) return;
          renderPlaces(); }}))));
  };
  const placeAdd = h('button', {type: 'button', class: 'secondary',
    text: 'Save place offline', onclick: () => {
      const name = placeName.value.trim();
      if (!name) return;
      const places = [...state.places.filter((pl) => pl.name !== name),
        {name, note: placeNote.value.trim(), packId: state.mapPacks[0] ?? ''}];
      if (!persist({...state, places}, mapOut)) return;
      renderPlaces(); placeName.value = ''; placeNote.value = '';
    }});
  renderPlaces();
  renderMaps();

  // 4. Translate
  const trInput = h('input', {type: 'text', placeholder: 'where is the hospital',
    'aria-label': 'Phrase to translate offline'});
  const trDir = h('select', {'aria-label': 'Translate direction'},
    h('option', {value: 'es', text: 'English → Spanish'}),
    h('option', {value: 'en', text: 'Spanish → English'}));
  const trOut = out('offline-translate-out');
  type TranslationResult = {input: string; direction: 'es' | 'en'; text: string; note: string};
  let lastTranslation: TranslationResult | null = null;
  let activeSpeech: SpeechSynthesisUtterance | null = null;
  const priorNotice = () => activeSpeech
    ? ' A previously requested local voice may finish. Wait before requesting another.' : '';
  const invalidateTranslation = () => {
    lastTranslation = null;
    trOut.textContent = 'Translate the current phrase before speaking.' + priorNotice();
  };
  trInput.addEventListener('input', invalidateTranslation);
  trDir.addEventListener('change', invalidateTranslation);
  const trBtn = h('button', {type: 'button', text: 'Translate offline',
    onclick: () => {
      const direction = trDir.value as 'es' | 'en';
      const r = translateOffline(trInput.value, direction);
      lastTranslation = !r.unknown.length && r.result
        ? {input: trInput.value, direction, text: r.result, note: r.note} : null;
      trOut.textContent = (r.result ? `${r.result} — ${r.note}` : r.note) + priorNotice();
    }});
  const trSpeak = h('button', {type: 'button', class: 'secondary',
    text: 'Speak translation', onclick: () => {
      const current = lastTranslation;
      if (!current || current.input !== trInput.value || current.direction !== trDir.value) {
        invalidateTranslation();
        return;
      }
      const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
      const receipt = (status: string) => { trOut.textContent = `${current.text} — ${current.note} ${status}`; };
      if (activeSpeech) { receipt(priorNotice().trim()); return; }
      const unavailable = 'No confirmed local device voice for this language — show the screen instead. Nothing was requested.';
      if (!synth || typeof SpeechSynthesisUtterance === 'undefined') {
        receipt(unavailable);
        return;
      }
      // Local browser-advertised voices only; prefer the phrasebook locale.
      // An unknown or network-backed voice is never selected as a fallback.
      const locale = current.direction === 'es' ? 'es-ES' : 'en-US';
      try {
        // Do not join or cancel the browser's shared speech queue.
        if (synth.speaking || synth.pending) {
          receipt('The device speech queue is busy. No new voice was requested.');
          return;
        }
        const local = synth.getVoices().filter((v) => v.localService === true);
        const voice = local.find((v) => v.lang.toLowerCase() === locale.toLowerCase());
        if (!voice) {
          receipt(unavailable);
          return;
        }
        const u = new SpeechSynthesisUtterance(current.text);
        u.lang = voice.lang;
        u.voice = voice;
        activeSpeech = u;
        const isCurrent = () => lastTranslation === current
          && current.input === trInput.value && current.direction === trDir.value;
        receipt(`Requested local device voice ${voice.name} (${voice.lang}). Playback is not yet verified.`);
        u.onstart = () => {
          if (activeSpeech === u && isCurrent()) receipt('Local voice started; offline playback is not independently verified.');
        };
        u.onend = () => {
          if (activeSpeech !== u) return;
          activeSpeech = null;
          if (isCurrent()) receipt('Local voice finished; offline playback is not independently verified.');
        };
        u.onerror = () => {
          if (activeSpeech !== u) return;
          activeSpeech = null;
          if (isCurrent()) receipt('Local voice playback failed. Show the screen instead; no fallback was requested.');
        };
        synth.speak(u);
      } catch {
        activeSpeech = null;
        receipt('Local voice request failed. Show the screen instead; no fallback was requested.');
      }
    }});
  const phraseBook = h('details', {class: 'offline-phrasebook'},
    h('summary', {text: `Browse phrasebook (${PHRASES.length} phrases, works offline)`}),
    ...PHRASES.map(([en, es]) => h('button', {type: 'button', class: 'secondary',
      text: `${en} — ${es}`, 'aria-label': `Use phrase ${en}`,
      onclick: () => { trInput.value = en; trDir.value = 'es'; trBtn.click(); }})));

  // 5. Mesh queue + bundle relay
  const meshTo = h('input', {type: 'text', placeholder: 'To (name or all)',
    'aria-label': 'Mesh message recipient'});
  const meshBody = h('input', {type: 'text', placeholder: 'Short message…',
    'aria-label': 'Mesh message text'});
  const meshOut = out('offline-mesh-out');
  const meshList = h('div', {class: 'offline-mesh-list'});
  const bundleBox = h('textarea', {rows: '3',
    placeholder: 'Mesh bundle (export here, paste a received bundle to import)',
    'aria-label': 'Mesh bundle'});
  const renderMesh = () => {
    if (session.problem) { meshOut.textContent = session.problem; meshList.replaceChildren(); return; }
    const visible = sweepMesh(state.mesh, now());
    meshList.replaceChildren(...visible.slice(-8).map((m) => {
      const relay = h('button', {type: 'button', class: 'secondary',
        text: 'Relay', onclick: () => {
          if (!persist({...state, mesh: relayMesh(state.mesh, m.id, now())}, meshOut)) return;
          renderMesh();
        }});
      const ack = h('button', {type: 'button', class: 'secondary',
        text: 'Delivered', onclick: () => {
          if (!persist({...state, mesh: ackMesh(sweepMesh(state.mesh, now()), m.id)}, meshOut)) return;
          renderMesh();
        }});
      return h('div', {class: 'row'},
        h('span', {text: `${m.from} → ${m.to}: ${m.body} [${m.state}, ${m.hopsLeft} hops left]`}),
        relay, ack);
    }));
    meshOut.textContent = session.problem ?? (visible.length
      ? `${visible.filter((m) => m.state === 'queued' || m.state === 'relayed').length} message(s) waiting to relay. ${MESH_LIMITS}`
      : MESH_LIMITS);
  };
  const meshSend = h('button', {type: 'button', text: 'Queue mesh message',
    onclick: () => {
      try {
        const r = composeMesh(sweepMesh(state.mesh, now()), {from: 'me', to: meshTo.value,
          body: meshBody.value}, now());
        if (!persist({...state, mesh: r.queue}, meshOut)) return;
        renderMesh();
        meshOut.textContent = r.deduped
          ? 'Already queued — not duplicated.' : meshOut.textContent;
        if (!r.deduped) meshBody.value = '';
      } catch (e) { meshOut.textContent = (e as Error).message; }
    }});
  const meshExport = h('button', {type: 'button', class: 'secondary',
    text: 'Export bundle', onclick: () => {
      if (session.problem) { meshOut.textContent = session.problem; return; }
      bundleBox.value = exportMeshBundle(sweepMesh(state.mesh, now()));
    }});
  const meshImport = h('button', {type: 'button', class: 'secondary',
    text: 'Import bundle', onclick: () => {
      try {
        const r = importMeshBundle(sweepMesh(state.mesh, now()), bundleBox.value, now());
        if (!persist({...state, mesh: r.queue}, meshOut)) return;
        renderMesh();
        meshOut.textContent = `Imported ${r.added} new message(s), skipped ${r.skipped} already seen.`;
      } catch (e) { meshOut.textContent = (e as Error).message; }
    }});
  renderMesh();

  return h('div', {class: 'offline-journeys'},
    h('h3', {text: 'Use it offline — the five journeys'}), storageOut,
    h('h4', {text: '1 · Offline library — works in-app (read, search, tags, export)'}),
    libTitle, libTags, libBody,
    h('div', {class: 'row'}, libAdd, libStarter, libFile, libRetry), libSearch, libOut, libList, libReader,
    libBundle, h('div', {class: 'row'}, libExport, libImport),
    h('h4', {text: '2 · On-device AI — manual verify (this panel cannot inspect the phone brain)'}),
    h('label', {}, 'Model downloaded on this device ', aiModel),
    h('label', {}, 'It answered in airplane mode ', aiAnswered),
    h('label', {}, 'Free space for the AI model (GB, your number) ', aiFree), aiOut,
    h('h4', {text: '3 · Offline maps — manual download in a maps app (AnF downloads no maps)'}),
    h('label', {}, 'Space for map packs (GB) ', mapFree), mapRows, mapOut,
    placeName, placeNote, h('div', {class: 'row'}, placeAdd), placeList,
    h('h4', {text: '4 · Offline translate — works in-app (Spanish ⇄ English phrasebook)'}),
    trInput, trDir, h('div', {class: 'row'}, trBtn, trSpeak), trOut, phraseBook,
    h('h4', {text: '5 · No-signal mesh — bundle store & forward works here; Bluetooth radio UNVERIFIED'}),
    meshTo, meshBody, h('div', {class: 'row'}, meshSend), meshList, meshOut,
    bundleBox, h('div', {class: 'row'}, meshExport, meshImport));
}
