import {h} from '../views/dom';
import {
  MESH_LIMITS, REGION_PACKS, ackMesh, addArticle, composeMesh,
  exportMeshBundle, importMeshBundle, librarySizeKb, libraryTags,
  loadJourneys, packExpiry, phoneBrainCheck, planMapPacks, relayMesh,
  saveJourneys, searchLibrary, sweepMesh, translateOffline,
  type JourneysState,
} from '../../../shared/domain/offline-journeys';

// The five offline pillars as working journeys inside the readiness
// kit: read/search your own library, verify the on-device AI, plan
// map region packs, translate ES<->EN, and queue mesh messages that
// relay by bundle. Everything is local; nothing downloads itself.
export function createOfflineJourneysPanel() {
  let state: JourneysState;
  try { state = loadJourneys(localStorage); } catch {
    state = {library: [], mapPacks: [], downloaded: [], places: [], mesh: []};
  }
  const today = () => new Date().toISOString().slice(0, 10);
  const now = () => new Date().toISOString();
  const persist = () => { try { saveJourneys(localStorage, state); } catch { /* full/blocked: keep in-memory */ } };
  const out = (cls: string) => h('p', {class: `hint ${cls}`, role: 'status'});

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
  const renderLibrary = () => {
    const hits = searchLibrary(state.library, libSearch.value);
    libList.replaceChildren(...hits.slice(0, 8).map((hit) =>
      h('p', {class: 'hint'}, h('strong', {text: hit.article.title}),
        ` — ${hit.snippet}`)));
    const tags = libraryTags(state.library)
      .map((t) => `${t.tag} (${t.count})`).join(', ');
    libOut.textContent = state.library.length
      ? `${state.library.length} article(s), about ${librarySizeKb(state.library)} KB on this device. Tags: ${tags || 'none'}. Reads in airplane mode.`
      : 'No articles yet. Paste guides you own (first aid, water, knots) or save pages before an outage; big Wikipedia packs stay in the planner above.';
  };
  libSearch.addEventListener('input', renderLibrary);
  const libFile = h('input', {type: 'file', accept: '.txt,.md,.markdown,text/plain',
    'aria-label': 'Import a text or markdown file into the offline library'});
  libFile.addEventListener('change', async () => {
    const file = libFile.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const r = addArticle(state.library, {
        title: file.name.replace(/\.(txt|md|markdown)$/i, ''),
        body: text, source: 'imported file'}, today());
      state.library = r.library; persist(); renderLibrary();
      libOut.textContent = r.note;
    } catch (e) { libOut.textContent = (e as Error).message; }
    libFile.value = '';
  });
  const libAdd = h('button', {type: 'button', text: 'Save to offline library',
    onclick: () => {
      try {
        const r = addArticle(state.library, {title: libTitle.value,
          body: libBody.value,
          tags: libTags.value.split(',')}, today());
        state.library = r.library; persist(); renderLibrary();
        libOut.textContent = r.note;
        if (r.added) { libTitle.value = ''; libBody.value = ''; libTags.value = ''; }
      } catch (e) { libOut.textContent = (e as Error).message; }
    }});
  renderLibrary();

  // 2. On-device AI verify (phone brain itself lives elsewhere)
  const aiModel = h('input', {type: 'checkbox', 'aria-label': 'Model downloaded on device'});
  const aiAnswered = h('input', {type: 'checkbox', 'aria-label': 'Answered in airplane mode'});
  const aiOut = out('offline-ai-out');
  const renderAi = () => {
    aiOut.textContent = phoneBrainCheck({modelName: 'local model',
      modelOnDevice: aiModel.checked, answeredOffline: aiAnswered.checked,
      freeGb: 8}).headline;
  };
  aiModel.addEventListener('change', renderAi);
  aiAnswered.addEventListener('change', renderAi);
  renderAi();

  // 3. Maps region packs
  const mapFree = h('input', {type: 'number', min: '0', step: '1', value: '32',
    'aria-label': 'Space available for map packs in gigabytes'});
  const mapOut = out('offline-maps-out');
  const mapRows = h('div', {class: 'offline-maps-packs'});
  const renderMaps = () => {
    mapOut.textContent = planMapPacks(state.mapPacks, Number(mapFree.value)).headline;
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
      state.mapPacks = box.checked
        ? [...new Set([...state.mapPacks, pack.id])]
        : state.mapPacks.filter((id) => id !== pack.id);
      persist(); renderMaps();
    });
    const done = h('button', {type: 'button', class: 'secondary',
      text: 'Mark downloaded', onclick: () => {
        state.downloaded = [...state.downloaded.filter((d) => d.packId !== pack.id),
          {packId: pack.id, downloadedAt: today()}];
        persist(); renderMaps();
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
    placeList.replaceChildren(...state.places.map((pl) =>
      h('p', {class: 'hint', text: `${pl.name}${pl.note ? ' — ' + pl.note : ''}`})));
  };
  const placeAdd = h('button', {type: 'button', class: 'secondary',
    text: 'Save place offline', onclick: () => {
      const name = placeName.value.trim();
      if (!name) return;
      state.places = [...state.places.filter((pl) => pl.name !== name),
        {name, note: placeNote.value.trim(), packId: state.mapPacks[0] ?? ''}];
      persist(); renderPlaces(); placeName.value = ''; placeNote.value = '';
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
  const trBtn = h('button', {type: 'button', text: 'Translate offline',
    onclick: () => {
      const r = translateOffline(trInput.value, trDir.value as 'es' | 'en');
      trOut.textContent = r.result ? `${r.result} — ${r.note}` : r.note;
    }});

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
    state.mesh = sweepMesh(state.mesh, now());
    meshList.replaceChildren(...state.mesh.slice(-8).map((m) => {
      const relay = h('button', {type: 'button', class: 'secondary',
        text: 'Relay', onclick: () => {
          state.mesh = relayMesh(state.mesh, m.id, now());
          persist(); renderMesh();
        }});
      const ack = h('button', {type: 'button', class: 'secondary',
        text: 'Delivered', onclick: () => {
          state.mesh = ackMesh(state.mesh, m.id); persist(); renderMesh();
        }});
      return h('div', {class: 'row'},
        h('span', {text: `${m.from} → ${m.to}: ${m.body} [${m.state}, ${m.hopsLeft} hops left]`}),
        relay, ack);
    }));
    meshOut.textContent = state.mesh.length
      ? `${state.mesh.filter((m) => m.state === 'queued' || m.state === 'relayed').length} message(s) waiting to relay. ${MESH_LIMITS}`
      : MESH_LIMITS;
  };
  const meshSend = h('button', {type: 'button', text: 'Queue mesh message',
    onclick: () => {
      try {
        const r = composeMesh(state.mesh, {from: 'me', to: meshTo.value,
          body: meshBody.value}, now());
        state.mesh = r.queue; persist(); renderMesh();
        meshOut.textContent = r.deduped
          ? 'Already queued — not duplicated.' : meshOut.textContent;
        if (!r.deduped) meshBody.value = '';
      } catch (e) { meshOut.textContent = (e as Error).message; }
    }});
  const meshExport = h('button', {type: 'button', class: 'secondary',
    text: 'Export bundle', onclick: () => {
      bundleBox.value = exportMeshBundle(state.mesh);
    }});
  const meshImport = h('button', {type: 'button', class: 'secondary',
    text: 'Import bundle', onclick: () => {
      try {
        const r = importMeshBundle(state.mesh, bundleBox.value);
        state.mesh = r.queue; persist(); renderMesh();
        meshOut.textContent = `Imported ${r.added} new message(s), skipped ${r.skipped} already seen.`;
      } catch (e) { meshOut.textContent = (e as Error).message; }
    }});
  renderMesh();

  return h('div', {class: 'offline-journeys'},
    h('h3', {text: 'Use it offline — the five journeys'}),
    h('h4', {text: '1 · Offline library (browse + search in-app)'}),
    libTitle, libTags, libBody,
    h('div', {class: 'row'}, libAdd, libFile), libSearch, libOut, libList,
    h('h4', {text: '2 · On-device AI (verify the phone brain)'}),
    h('label', {}, 'Model downloaded on this device ', aiModel),
    h('label', {}, 'It answered in airplane mode ', aiAnswered), aiOut,
    h('h4', {text: '3 · Offline maps (region packs)'}),
    h('label', {}, 'Space for map packs (GB) ', mapFree), mapRows, mapOut,
    placeName, placeNote, h('div', {class: 'row'}, placeAdd), placeList,
    h('h4', {text: '4 · Offline translate (Spanish ⇄ English)'}),
    trInput, trDir, h('div', {class: 'row'}, trBtn), trOut,
    h('h4', {text: '5 · No-signal mesh messaging (store & forward)'}),
    meshTo, meshBody, h('div', {class: 'row'}, meshSend), meshList, meshOut,
    bundleBox, h('div', {class: 'row'}, meshExport, meshImport));
}
