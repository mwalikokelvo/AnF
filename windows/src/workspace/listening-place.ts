/**
 * Listening Place — local-first competitor-watch slices (original code):
 * Selfie Sing recording, mood personas, share cards (PNG/GIF), offline
 * playlist editing + file sync, timestamp-linked comments, headphone EQ
 * presets (generic profiles + user-imported AutoEQ-style parametric text),
 * year-in-review story, and home-feed Remove / Not interested controls.
 * No social backend exists in AnF: sharing uses the device share sheet or a
 * download, sync is an exported file, and every label in the panel says so.
 */
import { audioDsp } from './audio-dsp.js';

export type Gains = [number, number, number, number, number];
export const EQ_BAND_HZ: Gains = [60, 250, 1000, 4000, 12000];
export const clampDb = (n: number): number => (!Number.isFinite(n) ? 0 : Math.max(-12, Math.min(12, n)));

/* ---- Mood personas ---------------------------------------------------- */
export interface Persona { id: string; label: string; blurb: string; tags: string[]; gains: Gains }
export const PERSONAS: Persona[] = [
  { id: 'focus', label: 'Deep Focus', blurb: 'Low rumble cut, presence up — for reading and work.', tags: ['instrumental', 'ambient', 'classical', 'lofi'], gains: [-4, -2, 2, 3, 0] },
  { id: 'calm', label: 'Calm Evening', blurb: 'Warm lows, soft top — wind down without dullness.', tags: ['acoustic', 'soul', 'jazz', 'gospel'], gains: [2, 2, 0, -1, -3] },
  { id: 'energy', label: 'Full Energy', blurb: 'Bass and sparkle up — movement and celebration.', tags: ['afrobeats', 'amapiano', 'gengetone', 'dance'], gains: [6, 3, -1, 2, 4] },
  { id: 'voices', label: 'Voices First', blurb: 'Mid-forward for lyrics, preaching and podcasts.', tags: ['gospel', 'podcast', 'spoken', 'choir'], gains: [-5, -2, 4, 5, 0] },
  { id: 'night', label: 'Night Drive', blurb: 'Smooth curve, nothing harsh at low volume.', tags: ['rhumba', 'mugithi', 'bongo', 'rnb'], gains: [3, 1, 0, 1, 2] },
];
export function personaQueue<T extends { title: string; artist: string; tags?: string[] }>(tracks: T[], persona: Persona): T[] {
  const score = (t: T) => (t.tags ?? []).filter(tag => persona.tags.includes(tag.toLowerCase())).length;
  return [...tracks].sort((a, b) => score(b) - score(a) || a.title.localeCompare(b.title));
}

/* ---- Headphone EQ ------------------------------------------------------ */
/** Original generic profiles by headphone type — NOT measured AutoEQ data. */
export const HEADPHONE_PROFILES: { id: string; label: string; note: string; gains: Gains }[] = [
  { id: 'generic-over-ear', label: 'Over-ear (generic)', note: 'Tames typical bass bloom, lifts presence.', gains: [-3, -1, 1, 2, 1] },
  { id: 'generic-in-ear', label: 'In-ear buds (generic)', note: 'Cuts seal boom, softens treble peak.', gains: [-4, -2, 0, 1, -2] },
  { id: 'generic-open-back', label: 'Open-back (generic)', note: 'Adds low shelf open backs usually lack.', gains: [4, 2, 0, 0, 1] },
  { id: 'generic-on-ear', label: 'On-ear (generic)', note: 'Evens mid-bass hump from clamping force.', gains: [-2, -3, 1, 2, 2] },
];
export interface ParsedEq { preampDb: number; filters: { type: string; freq: number; gainDb: number; q: number }[]; gains: Gains }
/** Parse AutoEQ / Equalizer APO style parametric text the user supplies. */
export function parseParametricEq(text: string): ParsedEq {
  if (typeof text !== 'string' || text.length > 200_000) throw new Error('EQ text missing or too large.');
  let preampDb = 0;
  const filters: ParsedEq['filters'] = [];
  for (const line of text.split(/\r?\n/)) {
    const pre = line.match(/preamp:\s*(-?[\d.]+)\s*db/i);
    if (pre) preampDb = clampDb(parseFloat(pre[1]));
    const f = line.match(/filter\s*\d*\s*:\s*on\s+(\w+)\s+fc\s+([\d.]+)\s*hz\s+gain\s+(-?[\d.]+)\s*db(?:\s+q\s+([\d.]+))?/i);
    if (f) filters.push({ type: f[1].toUpperCase(), freq: parseFloat(f[2]), gainDb: parseFloat(f[3]), q: f[4] ? parseFloat(f[4]) : 1 });
  }
  if (!filters.length) throw new Error('No "Filter N: ON PK Fc … Hz Gain … dB" lines found.');
  const gains: Gains = [0, 0, 0, 0, 0];
  for (const f of filters) {
    let best = 0, bestDist = Infinity;
    EQ_BAND_HZ.forEach((hz, i) => { const d = Math.abs(Math.log2(f.freq / hz)); if (d < bestDist) { bestDist = d; best = i; } });
    gains[best] += f.gainDb;
  }
  // Preamp is broadband attenuation; adding it to each peaking band would
  // change the curve shape instead. Preserve the shape and take the
  // headroom by shifting the whole curve down so no band boosts above 0
  // when a negative preamp was supplied (no master-gain control exists).
  const peak = Math.max(...gains);
  const shift = preampDb < 0 && peak > 0 ? -peak : 0;
  return { preampDb, filters, gains: gains.map(g => clampDb(g + shift)) as Gains };
}

/* ---- Offline playlist editing + file sync ------------------------------ */
export interface SyncTrack { id: string; title: string; artist: string; tags: string[]; pos: number; updatedAt: number; deleted?: boolean }
export interface PlaylistFile { format: 'anf-listening-place-playlist-1'; name: string; exportedAt: number; tracks: SyncTrack[] }
export function visibleTracks(tracks: SyncTrack[]): SyncTrack[] {
  return tracks.filter(t => !t.deleted).sort((a, b) => a.pos - b.pos || a.title.localeCompare(b.title));
}
export function moveTrack(tracks: SyncTrack[], id: string, dir: -1 | 1, now = Date.now()): SyncTrack[] {
  const vis = visibleTracks(tracks);
  const i = vis.findIndex(t => t.id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= vis.length) return tracks;
  [vis[i], vis[j]] = [vis[j], vis[i]];
  const pos = new Map(vis.map((t, n) => [t.id, n]));
  return tracks.map(t => pos.has(t.id) ? { ...t, pos: pos.get(t.id)!, updatedAt: now } : t);
}
export function removeTrack(tracks: SyncTrack[], id: string, now = Date.now()): SyncTrack[] {
  return tracks.map(t => t.id === id ? { ...t, deleted: true, updatedAt: now } : t);
}
/** Last-write-wins per track id, tombstones honoured — safe to merge either way. */
export function mergePlaylists(a: SyncTrack[], b: SyncTrack[]): SyncTrack[] {
  const byId = new Map<string, SyncTrack>();
  for (const t of [...a, ...b]) {
    const prev = byId.get(t.id);
    // Equal timestamps resolve deterministically (same winner either merge
    // order): the lexicographically larger serialised row wins.
    if (!prev || t.updatedAt > prev.updatedAt
      || (t.updatedAt === prev.updatedAt && JSON.stringify(t) > JSON.stringify(prev))) byId.set(t.id, t);
  }
  return [...byId.values()];
}
export function parsePlaylistFile(text: string): PlaylistFile {
  const v = JSON.parse(text) as PlaylistFile;
  if (!v || v.format !== 'anf-listening-place-playlist-1' || !Array.isArray(v.tracks) || v.tracks.length > 10000) throw new Error('Not an AnF Listening Place playlist file.');
  for (const t of v.tracks) {
    if (!t || typeof t.id !== 'string' || typeof t.title !== 'string' || typeof t.artist !== 'string' || !Number.isFinite(t.updatedAt)) throw new Error('Playlist file has a damaged track row.');
    t.tags = Array.isArray(t.tags) ? t.tags.filter(x => typeof x === 'string').slice(0, 12) : [];
    t.pos = Number.isFinite(t.pos) ? t.pos : 0;
  }
  return v;
}

/* ---- Timestamp-linked comments ----------------------------------------- */
export interface TimedComment { id: string; atSeconds: number; text: string; createdAt: number; fileKey?: string }
export function parseTimestamp(text: string): number | null {
  const m = text.trim().match(/^(?:(\d+):)?([0-5]?\d)$/);
  if (!m) return null;
  return (m[1] ? parseInt(m[1], 10) * 60 : 0) + parseInt(m[2], 10);
}
export const formatTimestamp = (s: number): string => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
export function addComment(list: TimedComment[], atSeconds: number, text: string, now = Date.now(), fileKey = ''): TimedComment[] {
  const clean = text.trim().slice(0, 500);
  if (!clean || !Number.isFinite(atSeconds) || atSeconds < 0) throw new Error('Comment needs text and a valid time.');
  return [...list, { id: `c${now}-${list.length}`, atSeconds: Math.floor(atSeconds), text: clean, createdAt: now, fileKey }]
    .sort((a, b) => a.atSeconds - b.atSeconds || a.createdAt - b.createdAt);
}

/* ---- Home-feed controls ------------------------------------------------- */
export interface FeedItem { id: string; title: string; artist: string; tags: string[] }
export interface FeedState { removedIds: string[]; mutedArtists: string[]; mutedTags: string[] }
export const emptyFeedState = (): FeedState => ({ removedIds: [], mutedArtists: [], mutedTags: [] });
export function dismissFeedItem(state: FeedState, item: FeedItem, kind: 'remove' | 'not-interested'): FeedState {
  if (kind === 'remove') return { ...state, removedIds: [...new Set([...state.removedIds, item.id])] };
  return {
    removedIds: [...new Set([...state.removedIds, item.id])],
    mutedArtists: [...new Set([...state.mutedArtists, item.artist.toLowerCase()])],
    mutedTags: [...new Set([...state.mutedTags, ...item.tags.map(t => t.toLowerCase())])],
  };
}
export function visibleFeed(items: FeedItem[], state: FeedState): FeedItem[] {
  return items.filter(i => !state.removedIds.includes(i.id)
    && !state.mutedArtists.includes(i.artist.toLowerCase())
    && !i.tags.some(t => state.mutedTags.includes(t.toLowerCase())));
}

/* ---- Year in review ----------------------------------------------------- */
export interface PlayEntry { title: string; artist: string; seconds: number; at: number }
export interface Wrapped { year: number; totalSeconds: number; plays: number; activeDays: number; topTrack: string; topArtist: string; style: string; slides: string[] }
export function computeWrapped(entries: PlayEntry[], year: number): Wrapped | null {
  const inYear = entries.filter(e => new Date(e.at).getFullYear() === year && e.seconds > 0);
  if (!inYear.length) return null;
  const sum = (key: (e: PlayEntry) => string) => {
    const m = new Map<string, number>();
    for (const e of inYear) m.set(key(e), (m.get(key(e)) ?? 0) + e.seconds);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };
  const totalSeconds = inYear.reduce((n, e) => n + e.seconds, 0);
  // Track identity is title + artist: same-title songs by different
  // artists never merge into one top track.
  const topTrack = sum(e => `${e.title} \u2014 ${e.artist}`)[0][0];
  const topArtist = sum(e => e.artist)[0][0];
  const distinct = new Set(inYear.map(e => `${e.title.toLowerCase()}|${e.artist.toLowerCase()}`)).size;
  const repeatRatio = inYear.length / Math.max(1, distinct);
  const style = repeatRatio >= 2 ? 'Loyal repeater — favourites on loop' : distinct >= 50 ? 'Wide explorer — always something new' : 'Balanced listener — new finds, kept favourites';
  const activeDays = new Set(inYear.map(e => new Date(e.at).toDateString())).size;
  const minutes = Math.round(totalSeconds / 60);
  return {
    year, totalSeconds, plays: inYear.length, activeDays, topTrack, topArtist, style,
    slides: [
      `Your ${year} in listening`,
      `${minutes.toLocaleString()} minutes · ${inYear.length} plays · ${activeDays} active days`,
      `Top track: ${topTrack}`,
      `Top artist: ${topArtist}`,
      `Listening style: ${style}`,
    ],
  };
}
export const shareCardLines = (w: Wrapped): string[] => w.slides;

/* ---- Animated GIF share card (original minimal GIF89a encoder) --------- */
export function encodeGif(frames: Uint8Array[], width: number, height: number, palette: [number, number, number][], delayCs = 80): Uint8Array {
  const out: number[] = [];
  const push = (...b: number[]) => out.push(...b.map(x => x & 0xff));
  const pushStr = (s: string) => { for (const c of s) push(c.charCodeAt(0)); };
  pushStr('GIF89a'); push(width & 255, width >> 8, height & 255, height >> 8, 0xf7, 0, 0);
  for (let i = 0; i < 256; i++) { const c = palette[i] ?? [0, 0, 0]; push(c[0], c[1], c[2]); }
  push(0x21, 0xff, 11); pushStr('NETSCAPE2.0'); push(3, 1, 0, 0, 0);
  for (const frame of frames) {
    push(0x21, 0xf9, 4, 0, delayCs & 255, delayCs >> 8, 0, 0);
    push(0x2c, 0, 0, 0, 0, width & 255, width >> 8, height & 255, height >> 8, 0, 8);
    // LZW, min code size 8
    const clear = 256, eoi = 257;
    let dict = new Map<string, number>(), next = 258, codeSize = 9;
    const bytes: number[] = []; let bitBuf = 0, bitLen = 0;
    const emit = (code: number) => { bitBuf |= code << bitLen; bitLen += codeSize; while (bitLen >= 8) { bytes.push(bitBuf & 255); bitBuf >>= 8; bitLen -= 8; } };
    emit(clear);
    let prefix = String(frame[0]);
    for (let i = 1; i < frame.length; i++) {
      const k = String(frame[i]), joined = prefix + ',' + k;
      if (dict.has(joined)) { prefix = joined; continue; }
      emit(prefix.includes(',') ? dict.get(prefix)! : parseInt(prefix, 10));
      if (next < 4096) { dict.set(joined, next++); if (next > (1 << codeSize) && codeSize < 12) codeSize++; }
      else { emit(clear); dict = new Map(); next = 258; codeSize = 9; }
      prefix = k;
    }
    emit(prefix.includes(',') ? dict.get(prefix)! : parseInt(prefix, 10));
    emit(eoi);
    if (bitLen > 0) bytes.push(bitBuf & 255);
    for (let i = 0; i < bytes.length; i += 255) { const chunk = bytes.slice(i, i + 255); push(chunk.length, ...chunk); }
    push(0);
  }
  push(0x3b);
  return new Uint8Array(out);
}

/* ---- Panel -------------------------------------------------------------- */
interface Store { playlist: SyncTrack[]; comments: TimedComment[]; feed: FeedState; plays: PlayEntry[]; personaId: string }
const KEY = 'anf-listening-place-v1';
function loadStore(): Store {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { const v = JSON.parse(raw) as Partial<Store>;
      if (Array.isArray(v.playlist) && Array.isArray(v.plays)) return {
        playlist: v.playlist, plays: v.plays,
        comments: Array.isArray(v.comments) ? v.comments : [],
        feed: v.feed && Array.isArray(v.feed.removedIds) ? v.feed : emptyFeedState(),
        personaId: typeof v.personaId === 'string' && v.personaId ? v.personaId : 'calm',
      }; }
  } catch { /* fresh store below */ }
  return { playlist: [], comments: [], feed: emptyFeedState(), plays: [], personaId: 'calm' };
}

export function createListeningPlacePanel(notify: (text: string) => void): { root: HTMLElement } {
  const store = loadStore();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { notify('Could not save Listening Place data. Check device storage.'); } };
  const root = document.createElement('div'); root.className = 'listening-place';
  const h = (tag: string, text?: string) => { const el = document.createElement(tag); if (text) el.textContent = text; return el; };
  const btn = (label: string, fn: () => void) => { const b = h('button', label) as HTMLButtonElement; b.type = 'button'; b.addEventListener('click', fn); return b; };
  const input = (label: string, ph = '') => { const i = document.createElement('input'); i.setAttribute('aria-label', label); i.placeholder = ph; return i; };
  const section = (title: string, note: string) => { const s = h('section'); s.append(h('h3', title), h('p', note)); root.append(s); return s; };
  const download = (name: string, blob: Blob) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  const applyGains = (gains: Gains, label: string) => { gains.forEach((g, i) => audioDsp.setBandGain(i, g)); audioDsp.setEnabled(true); notify(`${label} applied to the Music Hub equalizer (${gains.map(g => `${g > 0 ? '+' : ''}${g}`).join(' / ')} dB).`); };

  root.append(h('h2', 'Listening Place'), h('p', 'Local-first: everything here stays on this device. Sharing uses your device share sheet or a download; playlist sync is a file you carry. There is no AnF social feed or cloud account behind this page.'));

  /* Selfie Sing */
  const sing = section('Selfie Sing', 'Record yourself singing with camera + microphone. The video is never uploaded by AnF — share or download it yourself.');
  const video = document.createElement('video'); video.setAttribute('playsinline', ''); video.muted = true; video.style.maxWidth = '320px';
  let recorder: MediaRecorder | null = null, stream: MediaStream | null = null, chunks: Blob[] = [], singBlob: Blob | null = null, singGen = 0;
  const singStatus = h('p', 'Camera off.');
  sing.append(video, singStatus,
    btn('Start camera', async () => {
      // Stop any previous capture first: a second Start must never leave
      // an orphaned camera/microphone stream running with no reference.
      stream?.getTracks().forEach(t => t.stop()); stream = null;
      const gen = ++singGen;
      try { const s = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        if (gen !== singGen) { s.getTracks().forEach(t => t.stop()); return; }
        stream = s; video.srcObject = stream; await video.play(); singStatus.textContent = 'Camera on. Press Record when ready.'; }
      catch { singStatus.textContent = 'Camera/microphone unavailable or permission denied on this device.'; }
    }),
    btn('Record', () => {
      if (!stream || typeof MediaRecorder === 'undefined') { singStatus.textContent = 'Start the camera first (recording needs MediaRecorder support).'; return; }
      chunks = []; recorder = new MediaRecorder(stream);
      recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      recorder.onstop = () => { singBlob = new Blob(chunks, { type: recorder?.mimeType || 'video/webm' }); video.srcObject = null; video.src = URL.createObjectURL(singBlob); video.muted = false; video.controls = true; singStatus.textContent = 'Recorded. Preview above — share or download below.'; };
      recorder.start(); singStatus.textContent = 'Recording… press Stop when done.';
    }),
    btn('Stop', () => { singGen++; recorder?.stop(); stream?.getTracks().forEach(t => t.stop()); stream = null; }),
    btn('Share video', async () => {
      if (!singBlob) { singStatus.textContent = 'Record something first.'; return; }
      const file = new File([singBlob], 'selfie-sing.webm', { type: singBlob.type });
      const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
      if (nav.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: 'Selfie Sing' }); return; } catch { /* fall through */ } }
      download('selfie-sing.webm', singBlob); singStatus.textContent = 'No share sheet here — downloaded instead.';
    }),
    btn('Download video', () => { if (singBlob) download('selfie-sing.webm', singBlob); else singStatus.textContent = 'Record something first.'; }));

  /* Mood personas */
  const mood = section('Mood personas', 'Pick a persona: its EQ curve is applied to the Music Hub equalizer now, and your playlist below is re-ordered to match its tags.');
  const queueList = h('ol');
  const paintQueue = () => {
    const persona = PERSONAS.find(p => p.id === store.personaId) ?? PERSONAS[0];
    queueList.replaceChildren(...personaQueue(visibleTracks(store.playlist), persona).map(t => h('li', `${t.title} — ${t.artist}`)));
    if (!queueList.children.length) queueList.append(h('li', 'Add tracks to the offline playlist below to build a persona queue.'));
  };
  for (const p of PERSONAS) mood.append(btn(`${p.label} — ${p.blurb}`, () => { store.personaId = p.id; save(); applyGains(p.gains, p.label); paintQueue(); }));
  mood.append(h('h4', 'Persona queue (from your offline playlist)'), queueList);

  /* Offline playlist + sync */
  const pl = section('Offline playlist + sync', 'Edit offline; export a sync file and import it on another device — merges keep the newest edit per track, removals included. No cloud sync.');
  const plList = h('ol');
  const paintPlaylist = () => {
    plList.replaceChildren(...visibleTracks(store.playlist).map(t => {
      const li = h('li', `${t.title} — ${t.artist}${t.tags.length ? ` [${t.tags.join(', ')}]` : ''} `);
      li.append(btn('↑', () => { store.playlist = moveTrack(store.playlist, t.id, -1); save(); paintPlaylist(); paintQueue(); paintFeed(); }),
        btn('↓', () => { store.playlist = moveTrack(store.playlist, t.id, 1); save(); paintPlaylist(); paintQueue(); paintFeed(); }),
        btn('Remove', () => { store.playlist = removeTrack(store.playlist, t.id); save(); paintPlaylist(); paintQueue(); paintFeed(); }));
      return li;
    }));
    if (!plList.children.length) plList.append(h('li', 'Playlist is empty.'));
  };
  const titleIn = input('Track title', 'Title'), artistIn = input('Artist', 'Artist'), tagsIn = input('Tags, comma separated', 'tags: gospel, calm');
  const syncFile = document.createElement('input'); syncFile.type = 'file'; syncFile.accept = '.json,application/json'; syncFile.setAttribute('aria-label', 'Import playlist sync file');
  syncFile.addEventListener('change', async () => {
    const f = syncFile.files?.[0]; if (!f) return;
    try { const parsed = parsePlaylistFile(await f.text()); store.playlist = mergePlaylists(store.playlist, parsed.tracks); save(); paintPlaylist(); paintQueue(); paintFeed(); notify(`Sync file merged: ${visibleTracks(store.playlist).length} tracks now in the playlist.`); }
    catch (e) { notify(String(e instanceof Error ? e.message : e)); }
    syncFile.value = '';
  });
  pl.append(plList, titleIn, artistIn, tagsIn,
    btn('Add track', () => {
      if (!titleIn.value.trim()) { notify('Give the track a title first.'); return; }
      store.playlist.push({ id: `t${Date.now()}-${store.playlist.length}`, title: titleIn.value.trim(), artist: artistIn.value.trim() || 'Unknown artist', tags: tagsIn.value.split(',').map(s => s.trim().toLowerCase()).filter(Boolean), pos: visibleTracks(store.playlist).length, updatedAt: Date.now() });
      titleIn.value = artistIn.value = tagsIn.value = ''; save(); paintPlaylist(); paintQueue(); paintFeed();
    }),
    btn('Export sync file', () => download('listening-place-playlist.json', new Blob([JSON.stringify({ format: 'anf-listening-place-playlist-1', name: 'Listening Place', exportedAt: Date.now(), tracks: store.playlist } satisfies PlaylistFile, null, 2)], { type: 'application/json' }))),
    h('label', 'Import / merge sync file: '), syncFile);

  /* Timestamp comments */
  const cm = section('Timestamp comments', 'Pick a local audio file, play it, and pin comments to moments. Clicking a comment seeks the player. Comments stay on this device (no shared comment feed).');
  const audio = document.createElement('audio'); audio.controls = true;
  const audioFile = document.createElement('input'); audioFile.type = 'file'; audioFile.accept = 'audio/*'; audioFile.setAttribute('aria-label', 'Choose local audio file');
  let currentFileKey = '';
  audioFile.addEventListener('change', () => { const f = audioFile.files?.[0];
    if (f) { currentFileKey = `${f.name}|${f.size}|${f.lastModified}`; audio.src = URL.createObjectURL(f); paintComments(); } });
  const cmList = h('ul');
  // Comments belong to the audio file they were pinned on: another file
  // never shows (or seeks by) the previous file's comments.
  const paintComments = () => cmList.replaceChildren(...store.comments.filter(c => (c.fileKey ?? '') === currentFileKey).map(c => {
    const li = h('li'); li.append(btn(`${formatTimestamp(c.atSeconds)} — ${c.text}`, () => { audio.currentTime = c.atSeconds; void audio.play().catch(() => notify('Choose the audio file first, then click a comment to seek.')); })); return li;
  }));
  const cmText = input('Comment text', 'This harmony at the bridge…'), cmAt = input('Timestamp m:ss (blank = player position)', '1:23');
  cm.append(audioFile, audio, cmList, cmText, cmAt, btn('Add comment', () => {
    try { if (!currentFileKey) throw new Error('Choose the audio file first, so the comment stays with that file.'); const at = cmAt.value.trim() ? parseTimestamp(cmAt.value) : Math.floor(audio.currentTime || 0); if (at === null) throw new Error('Timestamp must look like 1:23.'); store.comments = addComment(store.comments, at, cmText.value, Date.now(), currentFileKey); cmText.value = ''; save(); paintComments(); }
    catch (e) { notify(String(e instanceof Error ? e.message : e)); }
  }));
  paintComments();

  /* Headphone EQ */
  const eq = section('Headphone EQ presets', 'Bundled profiles are original generic curves by headphone type — not measured AutoEQ data. Paste your own AutoEQ / Equalizer APO parametric text to apply a measured profile, mapped onto AnF\u2019s 5 bands.');
  for (const p of HEADPHONE_PROFILES) eq.append(btn(`${p.label} — ${p.note}`, () => applyGains(p.gains, p.label)));
  const eqText = document.createElement('textarea'); eqText.setAttribute('aria-label', 'Paste parametric EQ text'); eqText.placeholder = 'Preamp: -6.0 dB\nFilter 1: ON PK Fc 105 Hz Gain -3.2 dB Q 0.70'; eqText.rows = 5;
  eq.append(eqText, btn('Apply pasted EQ profile', () => {
    try { const parsed = parseParametricEq(eqText.value); applyGains(parsed.gains, `Imported EQ (${parsed.filters.length} filters, preamp ${parsed.preampDb} dB)`); }
    catch (e) { notify(String(e instanceof Error ? e.message : e)); }
  }));

  /* Year in review + share cards */
  const yr = section('Year in review', 'Built from play entries you add or import here, on this device. Story slides advance below; share cards download as PNG or animated GIF.');
  const slide = h('p', 'Add play entries, then build your year.');
  let wrapped: Wrapped | null = null, slideIdx = 0;
  const paintSlide = () => { slide.textContent = wrapped ? wrapped.slides[slideIdx % wrapped.slides.length] : 'No plays for that year yet.'; };
  const playTitle = input('Played track title', 'Title'), playArtist = input('Played artist', 'Artist'), playMins = input('Minutes listened', 'Minutes');
  const drawCard = (lines: string[], hueShift: number): HTMLCanvasElement => {
    const c = document.createElement('canvas'); c.width = 540; c.height = 675;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = `hsl(${150 + hueShift} 45% 14%)`; ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#f5d67b'; ctx.font = 'bold 34px sans-serif';
    lines.forEach((line, i) => { ctx.font = i === 0 ? 'bold 40px sans-serif' : '26px sans-serif'; ctx.fillText(line.slice(0, 38), 36, 110 + i * 78, c.width - 72); });
    ctx.font = '20px sans-serif'; ctx.fillText('AnF Listening Place · local data', 36, c.height - 36);
    return c;
  };
  yr.append(slide,
    btn('Next slide', () => { slideIdx++; paintSlide(); }),
    playTitle, playArtist, playMins,
    btn('Add play entry', () => {
      const mins = parseFloat(playMins.value);
      if (!playTitle.value.trim() || !Number.isFinite(mins) || mins <= 0) { notify('Play entry needs a title and minutes listened.'); return; }
      store.plays.push({ title: playTitle.value.trim(), artist: playArtist.value.trim() || 'Unknown artist', seconds: Math.round(mins * 60), at: Date.now() });
      playTitle.value = playArtist.value = playMins.value = ''; save(); paintFeed(); notify('Play entry saved on this device.');
    }),
    btn('Build year in review', () => { wrapped = computeWrapped(store.plays, new Date().getFullYear()); slideIdx = 0; paintSlide(); }),
    btn('Download share card (PNG)', () => {
      if (!wrapped) { notify('Build your year in review first.'); return; }
      drawCard(shareCardLines(wrapped), 0).toBlob(b => { if (b) download('year-in-review.png', b); }, 'image/png');
    }),
    btn('Download share card (animated GIF)', () => {
      if (!wrapped) { notify('Build your year in review first.'); return; }
      const w = 270, hh = 338, palette: [number, number, number][] = [[18, 46, 34], [245, 214, 123], [240, 240, 230], [90, 160, 120]];
      const frames = [0, 1, 2].map(n => {
        const c = drawCard(shareCardLines(wrapped!), n * 30);
        const small = document.createElement('canvas'); small.width = w; small.height = hh;
        const sctx = small.getContext('2d')!; sctx.drawImage(c, 0, 0, w, hh);
        const data = sctx.getImageData(0, 0, w, hh).data, frame = new Uint8Array(w * hh);
        for (let i = 0; i < frame.length; i++) {
          const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
          let best = 0, bd = Infinity;
          palette.forEach((p, pi) => { const d = (r - p[0]) ** 2 + (g - p[1]) ** 2 + (b - p[2]) ** 2; if (d < bd) { bd = d; best = pi; } });
          frame[i] = best;
        }
        return frame;
      });
      download('year-in-review.gif', new Blob([encodeGif(frames, w, hh, palette) as BlobPart], { type: 'image/gif' }));
    }));

  /* Home-feed controls */
  const feed = section('Home feed controls', 'Local suggestions from your playlist and plays. Remove hides one card; Not interested also mutes that artist and tags. Undo restores everything.');
  const feedList = h('ul');
  function paintFeed() {
    const seen = new Map<string, FeedItem>();
    for (const t of visibleTracks(store.playlist)) seen.set(t.id, { id: t.id, title: t.title, artist: t.artist, tags: t.tags });
    for (const p of store.plays) { const id = `play:${p.title}:${p.artist}`; if (!seen.has(id)) seen.set(id, { id, title: p.title, artist: p.artist, tags: [] }); }
    const items = visibleFeed([...seen.values()], store.feed);
    feedList.replaceChildren(...items.map(item => {
      const li = h('li', `${item.title} — ${item.artist} `);
      li.append(btn('Remove', () => { store.feed = dismissFeedItem(store.feed, item, 'remove'); save(); paintFeed(); }),
        btn('Not interested', () => { store.feed = dismissFeedItem(store.feed, item, 'not-interested'); save(); paintFeed(); notify(`Muted ${item.artist}${item.tags.length ? ` and tags ${item.tags.join(', ')}` : ''} in this local feed.`); }));
      return li;
    }));
    if (!items.length) feedList.append(h('li', 'Nothing to suggest yet — add playlist tracks or play entries above.'));
  }
  feed.append(feedList, btn('Undo all feed controls', () => { store.feed = emptyFeedState(); save(); paintFeed(); }));

  paintPlaylist(); paintQueue(); paintFeed();
  return { root };
}
