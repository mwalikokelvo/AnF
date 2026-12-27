// Offline journeys: the five outage pillars as working in-app journeys,
// not just a planner. Original implementations, local only, no network:
//  1. Library (Kiwix-class): import your own articles/packs, browse by
//     tag, full-text search with snippets — reads with no internet.
//  2. On-device AI (PocketPal-class): readiness check for the phone
//     brain already in the app; this module only verifies, never dupes.
//  3. Maps: downloadable region-pack planner/browser with saved
//     places and expiry warnings (sizes are labelled estimates).
//  4. Translate: on-device ES<->EN phrase + word translation, unknown
//     words marked, never guessed silently.
//  5. Mesh messaging (bitchat-class): store-and-forward queue with
//     TTL, hop limit and dedupe; bundles relay by file/share today.
//     Honest limit: a web/Tauri shell cannot do BLE mesh by itself —
//     native Bluetooth relay is UNVERIFIED until a device build proves
//     it, so nothing here claims radio delivery it cannot do.

export const JOURNEYS_STORAGE_KEY = 'anf-offline-journeys-v1';

// ---------- 1. Offline library ----------
export interface Article {
  id: string; title: string; body: string; tags: string[];
  source: string; addedAt: string;
}

function hashId(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

export function addArticle(library: Article[], input: {
  title: string; body: string; tags?: string[]; source?: string;
}, today: string): {library: Article[]; added: boolean; note: string} {
  const title = (input.title ?? '').trim();
  const body = (input.body ?? '').trim();
  if (!title || !body) throw new Error('an article needs a title and a body');
  if (body.length > 200000) throw new Error('that article is over 200 KB of text — split it before saving offline');
  const id = hashId(title.toLowerCase() + '\n' + body.slice(0, 500));
  if (library.some((a) => a.id === id)) {
    return {library, added: false, note: 'Already in your offline library — not duplicated.'};
  }
  const article: Article = {
    id, title, body,
    tags: [...new Set((input.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean))],
    source: (input.source ?? 'added by you').trim() || 'added by you',
    addedAt: today,
  };
  return {library: [...library, article], added: true,
    note: `"${title}" saved offline (${Math.max(1, Math.round(body.length / 1024))} KB). It reads in airplane mode.`};
}

export interface SearchHit { article: Article; score: number; snippet: string }

export function searchLibrary(library: Article[], query: string): SearchHit[] {
  const terms = query.toLowerCase().split(/\W+/).filter((t) => t.length > 1);
  if (!terms.length) return library.map((article) => ({
    article, score: 0, snippet: article.body.slice(0, 140)}));
  const hits: SearchHit[] = [];
  for (const article of library) {
    let score = 0;
    const title = article.title.toLowerCase();
    const body = article.body.toLowerCase();
    for (const term of terms) {
      if (title.includes(term)) score += 10;
      if (article.tags.some((t) => t.includes(term))) score += 5;
      score += Math.min(5, body.split(term).length - 1);
    }
    if (!score) continue;
    const at = Math.max(0, body.indexOf(terms[0]) - 60);
    hits.push({article, score,
      snippet: (at > 0 ? '…' : '') + article.body.slice(at, at + 160) + '…'});
  }
  return hits.sort((a, b) => b.score - a.score);
}

export function libraryTags(library: Article[]): {tag: string; count: number}[] {
  const counts = new Map<string, number>();
  for (const a of library) for (const t of a.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts].map(([tag, count]) => ({tag, count}))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

export function librarySizeKb(library: Article[]): number {
  return Math.round(library.reduce((n, a) => n + a.title.length + a.body.length, 0) / 1024);
}

// ---------- 2. On-device AI readiness (verify, do not duplicate) ----------
export interface PhoneBrainState {
  modelName: string; modelOnDevice: boolean; answeredOffline: boolean;
  freeGb: number;
}
export function phoneBrainCheck(s: PhoneBrainState): {ready: boolean; headline: string; gaps: string[]} {
  const gaps: string[] = [];
  if (!s.modelOnDevice) gaps.push('No model downloaded on the device yet — download one on Wi-Fi (about 0.8 GB for a 1B-class model, more for larger).');
  if (s.modelOnDevice && !s.answeredOffline) gaps.push('Model is present but unproven: ask it one real question in airplane mode.');
  if (s.freeGb < 1) gaps.push('Under 1 GB free — a model download will likely fail; free space first.');
  const ready = gaps.length === 0;
  return {ready, gaps, headline: ready
    ? `On-device AI ready: ${s.modelName || 'local model'} answered offline. Treat answers as a starting point, cross-check with the library.`
    : 'On-device AI not proven yet — ' + gaps[0]};
}

// ---------- 3. Offline maps region packs ----------
export interface RegionPack {
  id: string; label: string; kind: 'city' | 'state' | 'country' | 'continent';
  estGb: number; note: string;
}
// Original planning estimates, labelled as estimates everywhere they
// are shown; real pack sizes depend on the maps app and edition.
export const REGION_PACKS: RegionPack[] = [
  {id: 'home-city', label: 'Home city + surroundings', kind: 'city', estGb: 0.3, note: 'Daily life: streets, places, walking.'},
  {id: 'metro-area', label: 'Metro area / county', kind: 'city', estGb: 0.8, note: 'Commuting range and nearby towns.'},
  {id: 'home-state', label: 'Home state / province', kind: 'state', estGb: 1.5, note: 'Road trips without signal gaps.'},
  {id: 'neighbour-states', label: 'Neighbouring states', kind: 'state', estGb: 3, note: 'The states you actually drive to.'},
  {id: 'home-country', label: 'Whole country', kind: 'country', estGb: 8, note: 'Big; only if storage is plentiful.'},
  {id: 'travel-country', label: 'One travel country', kind: 'country', estGb: 1.2, note: 'Download before the trip, on Wi-Fi.'},
  {id: 'continent', label: 'Whole continent', kind: 'continent', estGb: 25, note: 'Rarely worth it on a phone.'},
];

export interface SavedPlace { name: string; note: string; packId: string }
export interface DownloadedPack { packId: string; downloadedAt: string }

export function planMapPacks(selectedIds: string[], freeGb: number): {
  packs: RegionPack[]; totalGb: number; fits: boolean; headline: string;
} {
  const packs = REGION_PACKS.filter((p) => selectedIds.includes(p.id));
  const totalGb = Math.round(packs.reduce((n, p) => n + p.estGb, 0) * 10) / 10;
  const free = Number.isFinite(freeGb) && freeGb > 0 ? freeGb : 0;
  const fits = totalGb <= free;
  return {packs, totalGb, fits, headline: !packs.length
    ? 'Pick at least your home city — GPS works without signal, maps do not download themselves.'
    : fits
      ? `${packs.length} region pack(s), about ${totalGb} GB estimated, fits in ${free} GB free. Download on Wi-Fi; walking directions vary by app offline, and packs expire — re-check dates below.`
      : `About ${totalGb} GB estimated but only ${free} GB free — drop the largest pack or free space first.`};
}

export function packExpiry(downloaded: DownloadedPack[], today: string): {
  packId: string; ageDays: number; stale: boolean; note: string;
}[] {
  const day = 86400000;
  const t = Date.parse(today);
  return downloaded.map((d) => {
    const ageDays = Math.max(0, Math.floor((t - Date.parse(d.downloadedAt)) / day) || 0);
    const stale = ageDays > 300;
    return {packId: d.packId, ageDays, stale, note: stale
      ? 'Older than ~10 months: offline areas commonly expire around a year — refresh on Wi-Fi before you rely on it.'
      : 'Within the usual expiry window; still open it once offline to prove it.'};
  });
}

// ---------- 4. Offline translate ES <-> EN ----------
export const PHRASES: [string, string][] = [
  ['hello', 'hola'], ['good morning', 'buenos días'], ['good night', 'buenas noches'],
  ['thank you very much', 'muchas gracias'], ['please', 'por favor'],
  ['excuse me', 'perdón'], ['where is the bathroom', 'dónde está el baño'],
  ['how much does it cost', 'cuánto cuesta'], ['i need help', 'necesito ayuda'],
  ['call an ambulance', 'llame a una ambulancia'], ['i am lost', 'estoy perdido'],
  ['where is the hospital', 'dónde está el hospital'],
  ['where is the pharmacy', 'dónde está la farmacia'],
  ['i need water', 'necesito agua'], ['i need food', 'necesito comida'],
  ['is there wifi here', 'hay wifi aquí'], ['the internet is down', 'no hay internet'],
  ['no signal', 'sin señal'], ['my phone is dead', 'mi teléfono está descargado'],
  ['can i charge my phone', 'puedo cargar mi teléfono'],
  ['where can i sleep tonight', 'dónde puedo dormir esta noche'],
  ['how do i get to the airport', 'cómo llego al aeropuerto'],
  ['stop here please', 'pare aquí por favor'], ['turn left', 'gire a la izquierda'],
  ['turn right', 'gire a la derecha'], ['straight ahead', 'siga derecho'],
  ['near here', 'cerca de aquí'], ['far away', 'muy lejos'],
  ['i do not understand', 'no entiendo'], ['speak slowly please', 'hable despacio por favor'],
  ['do you speak english', 'habla inglés'], ['i speak a little spanish', 'hablo un poco de español'],
  ['what is your name', 'cómo se llama'], ['my name is', 'me llamo'],
  ['see you tomorrow', 'hasta mañana'], ['good luck', 'buena suerte'],
  ['be careful', 'tenga cuidado'], ['danger', 'peligro'], ['fire', 'fuego'],
  ['police', 'policía'], ['doctor', 'médico'], ['medicine', 'medicina'],
  ['pain', 'dolor'], ['fever', 'fiebre'], ['allergy', 'alergia'],
  ['today', 'hoy'], ['tomorrow', 'mañana'], ['yesterday', 'ayer'],
  ['now', 'ahora'], ['later', 'más tarde'], ['open', 'abierto'], ['closed', 'cerrado'],
  ['free', 'gratis'], ['expensive', 'caro'], ['cheap', 'barato'],
  ['one', 'uno'], ['two', 'dos'], ['three', 'tres'], ['ten', 'diez'],
  ['hundred', 'cien'], ['money', 'dinero'], ['card', 'tarjeta'], ['cash', 'efectivo'],
];

const WORDS: Record<string, string> = Object.fromEntries(
  PHRASES.filter(([en]) => !en.includes(' ')).map(([en, es]) => [en, es]));
Object.assign(WORDS, {
  the: 'el', a: 'un', is: 'es', where: 'dónde', i: 'yo', you: 'usted',
  need: 'necesito', want: 'quiero', go: 'ir', come: 'venir', eat: 'comer',
  drink: 'beber', sleep: 'dormir', house: 'casa', street: 'calle',
  city: 'ciudad', bus: 'autobús', train: 'tren', car: 'coche',
  friend: 'amigo', family: 'familia', child: 'niño', man: 'hombre',
  woman: 'mujer', day: 'día', night: 'noche', morning: 'mañana',
  good: 'bueno', bad: 'malo', big: 'grande', small: 'pequeño',
  hot: 'caliente', cold: 'frío', yes: 'sí', no: 'no',
});
const WORDS_ES: Record<string, string> = Object.fromEntries(
  Object.entries(WORDS).map(([en, es]) => [es, en]));

function normalize(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[¿?¡!.,;:]/g, '').trim();
}

export function translateOffline(text: string, to: 'es' | 'en'): {
  result: string; exact: boolean; unknown: string[]; note: string;
} {
  const clean = normalize(text);
  if (!clean) return {result: '', exact: false, unknown: [], note: 'Type a phrase first.'};
  for (const [en, es] of PHRASES) {
    if (to === 'es' && normalize(en) === clean)
      return {result: es, exact: true, unknown: [], note: 'Exact phrase from the on-device phrasebook.'};
    if (to === 'en' && normalize(es) === clean)
      return {result: en, exact: true, unknown: [], note: 'Exact phrase from the on-device phrasebook.'};
  }
  const dict = to === 'es' ? WORDS : WORDS_ES;
  const normDict: Record<string, string> = Object.fromEntries(
    Object.entries(dict).map(([k, v]) => [normalize(k), v]));
  const unknown: string[] = [];
  const result = clean.split(/\s+/).map((w) => {
    const hit = normDict[w];
    if (!hit) { unknown.push(w); return `[${w}?]`; }
    return hit;
  }).join(' ');
  return {result, exact: false, unknown,
    note: unknown.length
      ? `Word-by-word on-device; ${unknown.length} word(s) unknown and marked [word?] — never guessed. Grammar will be rough; show the screen and point.`
      : 'Word-by-word on-device; grammar will be rough — show the screen and point.'};
}

// ---------- 5. Mesh-style store-and-forward messaging ----------
export interface MeshMessage {
  id: string; from: string; to: string; body: string;
  createdAt: string; ttlHours: number; hopsLeft: number;
  state: 'queued' | 'relayed' | 'acked' | 'expired';
}
export const MESH_LIMITS =
  'Mesh honesty: this queue stores and forwards with TTL, hop limit ' +
  'and dedupe, and bundles relay by file/share between devices today. ' +
  'Bluetooth radio mesh needs a native build and nearby people with ' +
  'the same app (about 30–100 m per hop) — that part is UNVERIFIED ' +
  'on device, so no message here claims radio delivery.';

export function composeMesh(queue: MeshMessage[], input: {
  from: string; to: string; body: string; ttlHours?: number; hops?: number;
}, nowIso: string): {queue: MeshMessage[]; message: MeshMessage; deduped: boolean} {
  const from = (input.from ?? '').trim(), to = (input.to ?? '').trim();
  const body = (input.body ?? '').trim();
  if (!from || !to || !body) throw new Error('mesh message needs from, to and a body');
  if (body.length > 1000) throw new Error('mesh messages stay short: 1000 characters max');
  const ttlHours = Math.min(720, Math.max(1, input.ttlHours ?? 72));
  const hopsLeft = Math.min(10, Math.max(1, Math.floor(input.hops ?? 5)));
  const id = hashId(from + '|' + to + '|' + body + '|' + nowIso.slice(0, 16));
  const existing = queue.find((m) => m.id === id);
  if (existing) return {queue, message: existing, deduped: true};
  const message: MeshMessage = {id, from, to, body, createdAt: nowIso,
    ttlHours, hopsLeft, state: 'queued'};
  return {queue: [...queue, message], message, deduped: false};
}

export function sweepMesh(queue: MeshMessage[], nowIso: string): MeshMessage[] {
  const now = Date.parse(nowIso);
  return queue.map((m) => (m.state === 'queued' || m.state === 'relayed')
    && now - Date.parse(m.createdAt) > m.ttlHours * 3600000
    ? {...m, state: 'expired' as const} : m);
}

export function relayMesh(queue: MeshMessage[], id: string, nowIso: string): MeshMessage[] {
  return sweepMesh(queue, nowIso).map((m) => {
    if (m.id !== id || m.state === 'acked' || m.state === 'expired') return m;
    return m.hopsLeft <= 1
      ? {...m, hopsLeft: 0, state: 'expired' as const}
      : {...m, hopsLeft: m.hopsLeft - 1, state: 'relayed' as const};
  });
}

export function ackMesh(queue: MeshMessage[], id: string): MeshMessage[] {
  return queue.map((m) => m.id === id ? {...m, state: 'acked' as const} : m);
}

export function exportMeshBundle(queue: MeshMessage[]): string {
  const live = queue.filter((m) => m.state === 'queued' || m.state === 'relayed');
  return JSON.stringify({kind: 'anf-mesh-bundle-v1', messages: live});
}

export function importMeshBundle(queue: MeshMessage[], bundle: string): {
  queue: MeshMessage[]; added: number; skipped: number;
} {
  let parsed: {kind?: string; messages?: MeshMessage[]};
  try { parsed = JSON.parse(bundle); } catch { throw new Error('that bundle is not readable JSON'); }
  if (parsed.kind !== 'anf-mesh-bundle-v1' || !Array.isArray(parsed.messages)) {
    throw new Error('not an AnF mesh bundle');
  }
  const seen = new Set(queue.map((m) => m.id));
  const fresh = parsed.messages.filter((m) => m && typeof m.id === 'string'
    && typeof m.body === 'string' && m.body.length <= 1000 && !seen.has(m.id))
    .map((m) => ({...m,
      hopsLeft: Math.min(10, Math.max(0, Math.floor(m.hopsLeft) || 0)),
      ttlHours: Math.min(720, Math.max(1, m.ttlHours || 72)),
      state: (m.state === 'relayed' ? 'relayed' : 'queued') as MeshMessage['state']}));
  return {queue: [...queue, ...fresh], added: fresh.length,
    skipped: parsed.messages.length - fresh.length};
}

// ---------- persisted journey state ----------
export interface JourneysState {
  library: Article[]; mapPacks: string[]; downloaded: DownloadedPack[];
  places: SavedPlace[]; mesh: MeshMessage[];
}
export function emptyJourneys(): JourneysState {
  return {library: [], mapPacks: [], downloaded: [], places: [], mesh: []};
}
export interface JourneysStore {
  getItem(k: string): string | null; setItem(k: string, v: string): void;
}
export function loadJourneys(store: JourneysStore): JourneysState {
  try {
    const raw = store.getItem(JOURNEYS_STORAGE_KEY);
    if (!raw) return emptyJourneys();
    const p = JSON.parse(raw) as Partial<JourneysState>;
    return {library: Array.isArray(p.library) ? p.library : [],
      mapPacks: Array.isArray(p.mapPacks) ? p.mapPacks : [],
      downloaded: Array.isArray(p.downloaded) ? p.downloaded : [],
      places: Array.isArray(p.places) ? p.places : [],
      mesh: Array.isArray(p.mesh) ? p.mesh : []};
  } catch { return emptyJourneys(); }
}
export function saveJourneys(store: JourneysStore, state: JourneysState): void {
  store.setItem(JOURNEYS_STORAGE_KEY, JSON.stringify(state));
}
