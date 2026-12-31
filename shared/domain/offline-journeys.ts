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

const fold = (s: string) => s.toLowerCase().normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '');

export function searchLibrary(library: Article[], query: string,
  tag?: string): SearchHit[] {
  const pool = tag ? library.filter((a) => a.tags.includes(tag.toLowerCase())) : library;
  const terms = fold(query).split(/[^a-z0-9]+/).filter((x) => x.length > 1);
  if (!terms.length) return pool.map((article) => ({
    article, score: 0, snippet: article.body.slice(0, 140)}));
  const hits: SearchHit[] = [];
  for (const article of pool) {
    let score = 0;
    const title = fold(article.title);
    const body = fold(article.body);
    const tags = article.tags.map(fold);
    // Every term must appear somewhere (title, tag or body): a two-word
    // search must not return articles matching only one word.
    if (!terms.every((term) => title.includes(term) || body.includes(term)
      || tags.some((x) => x.includes(term)))) continue;
    for (const term of terms) {
      if (title.includes(term)) score += 10;
      if (tags.some((x) => x.includes(term))) score += 5;
      score += Math.min(5, body.split(term).length - 1);
    }
    const firstAt = Math.min(...terms.map((term) => {
      const i = body.indexOf(term); return i < 0 ? body.length : i; }));
    const at = Math.max(0, firstAt - 60);
    const end = Math.min(article.body.length, at + 160);
    hits.push({article, score, snippet: (at > 0 ? '…' : '')
      + article.body.slice(at, end) + (end < article.body.length ? '…' : '')});
  }
  return hits.sort((a, b) => b.score - a.score);
}

export function deleteArticle(library: Article[], id: string): Article[] {
  return library.filter((a) => a.id !== id);
}

export function exportLibrary(library: Article[]): string {
  return JSON.stringify({kind: 'anf-offline-library-v1', articles: library}, null, 1);
}

export function importLibrary(library: Article[], bundle: string,
  today: string): {library: Article[]; added: number; skipped: number} {
  let parsed: {kind?: string; articles?: unknown[]};
  try { parsed = JSON.parse(bundle); } catch { throw new Error('that library file is not readable JSON'); }
  if (parsed.kind !== 'anf-offline-library-v1' || !Array.isArray(parsed.articles)) {
    throw new Error('not an AnF offline-library export');
  }
  let out = library; let added = 0;
  for (const raw of parsed.articles) {
    const a = raw as Partial<Article>;
    if (!a || typeof a.title !== 'string' || typeof a.body !== 'string') continue;
    try {
      const r = addArticle(out, {title: a.title, body: a.body,
        tags: Array.isArray(a.tags) ? a.tags.filter((x) => typeof x === 'string') : [],
        source: typeof a.source === 'string' ? a.source : 'imported library'}, today);
      out = r.library; if (r.added) added++;
    } catch { /* oversize/invalid row skipped, counted below */ }
  }
  return {library: out, added, skipped: parsed.articles.length - added};
}

// Original starter guides written for AnF (no copied text): enough to
// prove the library reads offline before the user saves their own.
export const STARTER_ARTICLES = [
  {title: 'Starter: safe water basics', tags: ['starter', 'water'],
   body: 'When tap water is in doubt: let cloudy water settle, pour it through a clean cloth, then bring it to a rolling boil for one minute and let it cool covered. Store it in a clean, covered container and pour rather than dipping hands or cups in. Boiling does not remove chemicals or salt. If water smells of fuel or chemicals, do not drink it — find another source. This is general information, not medical advice; follow local health guidance when you can reach it.'},
  {title: 'Starter: power outage first hour', tags: ['starter', 'power'],
   body: 'Check whether neighbours lost power too, keep fridge and freezer doors shut, and switch off heavy appliances so the restart surge does not trip things again. Use torches instead of candles where you can. Keep phones on low-power mode, save one charged power bank for emergencies, and write down where torches, batteries, medicines and documents are before dark. Never run a generator or charcoal indoors — carbon monoxide kills quietly.'},
  {title: 'Starter: meeting point and contacts card', tags: ['starter', 'plan'],
   body: 'Fill this in with your own details and keep it offline: home address, a meeting place if you cannot get home, two emergency contacts with numbers, medicines and allergies, and where documents and spare keys live. Edit by saving your filled-in copy as a new article, then delete this starter if you like.'},
];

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
export const AI_VERIFY_STEPS =
  'Manual verify (this panel cannot inspect the phone brain): 1) On Wi-Fi, ' +
  'open Chat and download a model. 2) Turn on airplane mode. 3) Ask one real ' +
  'question and wait for a full answer. 4) Only then tick both boxes. ' +
  'Re-verify after app updates.';
export function phoneBrainCheck(s: PhoneBrainState): {ready: boolean; headline: string; gaps: string[]} {
  const gaps: string[] = [];
  if (!s.modelOnDevice) gaps.push('No model downloaded on the device yet — download one on Wi-Fi (about 0.8 GB for a 1B-class model, more for larger).');
  if (s.modelOnDevice && !s.answeredOffline) gaps.push('Model is present but unproven: ask it one real question in airplane mode.');
  if (s.freeGb < 1) gaps.push('Under 1 GB free — a model download will likely fail; free space first.');
  const ready = gaps.length === 0;
  return {ready, gaps, headline: ready
    ? `You reported: ${s.modelName || 'local model'} is on the device and answered in airplane mode. This panel cannot see the phone brain itself — the proof is that airplane-mode answer, re-checked after updates. Treat answers as a starting point, cross-check with the library.`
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
export interface DownloadedPack {
  packId: string; downloadedAt: string; openedOffline?: boolean;
}
export const MAP_MANUAL_STEPS =
  'Manual download — AnF does not download maps itself and never fakes one: ' +
  'install an OpenStreetMap-based offline maps app (for example OsmAnd or ' +
  'Organic Maps) while online, download your regions inside it on Wi-Fi, ' +
  'then turn on airplane mode and open your street to prove it works. ' +
  'Map data is © OpenStreetMap contributors, licensed ODbL; the sizes here ' +
  'are planning estimates, the real size is whatever that app shows before ' +
  'you download. Mark a pack downloaded only after that airplane-mode open.';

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
      : d.openedOffline
        ? 'Downloaded and opened offline — proven. Re-check after big updates.'
        : 'Marked downloaded but not yet opened in airplane mode — unproven until you do.'};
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
  // Emergency / travel, original selection
  ['help me please', 'ayúdeme por favor'], ['call the police', 'llame a la policía'],
  ['there has been an accident', 'ha habido un accidente'],
  ['someone is injured', 'alguien está herido'],
  ['i need a doctor', 'necesito un médico'],
  ['take me to the hospital', 'lléveme al hospital'],
  ['i am allergic to penicillin', 'soy alérgico a la penicilina'],
  ['i take this medicine', 'tomo esta medicina'],
  ['where is the exit', 'dónde está la salida'],
  ['where is the bus station', 'dónde está la estación de autobuses'],
  ['which bus goes downtown', 'qué autobús va al centro'],
  ['a ticket to the city please', 'un billete a la ciudad por favor'],
  ['how long does it take', 'cuánto tiempo tarda'],
  ['can you show me on the map', 'puede mostrármelo en el mapa'],
  ['i have a reservation', 'tengo una reserva'],
  ['the room has no water', 'la habitación no tiene agua'],
  ['the power is out', 'se fue la luz'],
  ['we need drinking water', 'necesitamos agua potable'],
  ['is it safe to drink', 'es seguro beberla'],
  ['where can i buy food', 'dónde puedo comprar comida'],
  ['i lost my passport', 'perdí mi pasaporte'],
  ['i lost my phone', 'perdí mi teléfono'],
  ['please write it down', 'escríbalo por favor'],
  ['can i use your phone', 'puedo usar su teléfono'],
  ['wait here', 'espere aquí'], ['come with me', 'venga conmigo'],
  ['stay calm', 'mantenga la calma'], ['everything is fine', 'todo está bien'],
  ['thank you for your help', 'gracias por su ayuda'],
  ['good evening', 'buenas tardes'], ['goodbye', 'adiós'],
  ['left', 'izquierda'], ['right', 'derecha'], ['bathroom', 'baño'],
  ['hospital', 'hospital'], ['pharmacy', 'farmacia'], ['airport', 'aeropuerto'],
  ['station', 'estación'], ['hotel', 'hotel'], ['water', 'agua'],
  ['food', 'comida'], ['help', 'ayuda'], ['emergency', 'emergencia'],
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

export function importMeshBundle(queue: MeshMessage[], bundle: string,
  nowIso?: string): {
  queue: MeshMessage[]; added: number; skipped: number;
} {
  let parsed: {kind?: string; messages?: MeshMessage[]};
  try { parsed = JSON.parse(bundle); } catch { throw new Error('that bundle is not readable JSON'); }
  if (parsed.kind !== 'anf-mesh-bundle-v1' || !Array.isArray(parsed.messages)) {
    throw new Error('not an AnF mesh bundle');
  }
  const now = nowIso ? Date.parse(nowIso) : Date.now();
  const seen = new Set(queue.map((m) => m.id));
  const fresh: MeshMessage[] = [];
  for (const m of parsed.messages) {
    // A bundle is untrusted input from another device: every field is
    // checked, duplicates inside the bundle itself dedupe, expired
    // messages are dropped, and arriving here costs one hop — a
    // message with no hops left is not forwarded further.
    if (!m || typeof m.id !== 'string' || !m.id || seen.has(m.id)
      || typeof m.from !== 'string' || !m.from.trim() || m.from.length > 80
      || typeof m.to !== 'string' || !m.to.trim() || m.to.length > 80
      || typeof m.body !== 'string' || !m.body.trim() || m.body.length > 1000
      || typeof m.createdAt !== 'string' || Number.isNaN(Date.parse(m.createdAt))) continue;
    const ttlHours = Math.min(720, Math.max(1, Number(m.ttlHours) || 72));
    if (now - Date.parse(m.createdAt) > ttlHours * 3600000) continue;
    const hopsLeft = Math.min(10, Math.floor(Number(m.hopsLeft) || 0)) - 1;
    if (hopsLeft < 0) continue;
    seen.add(m.id);
    fresh.push({id: m.id, from: m.from.trim(), to: m.to.trim(),
      body: m.body.trim(), createdAt: m.createdAt, ttlHours, hopsLeft,
      state: 'relayed'});
  }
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
    const str = (v: unknown) => typeof v === 'string' ? v : '';
    return {
      library: (Array.isArray(p.library) ? p.library : [])
        .filter((a) => a && str(a.title) && str(a.body))
        .map((a) => ({id: str(a.id) || hashId(a.title + a.body.slice(0, 500)),
          title: a.title, body: a.body,
          tags: Array.isArray(a.tags) ? a.tags.filter((x) => typeof x === 'string') : [],
          source: str(a.source) || 'added by you', addedAt: str(a.addedAt)})),
      mapPacks: (Array.isArray(p.mapPacks) ? p.mapPacks : [])
        .filter((x) => typeof x === 'string'),
      downloaded: (Array.isArray(p.downloaded) ? p.downloaded : [])
        .filter((d) => d && str(d.packId) && str(d.downloadedAt)),
      places: (Array.isArray(p.places) ? p.places : [])
        .filter((pl) => pl && str(pl.name))
        .map((pl) => ({name: pl.name, note: str(pl.note), packId: str(pl.packId)})),
      mesh: (Array.isArray(p.mesh) ? p.mesh : [])
        .filter((m) => m && str(m.id) && str(m.body) && str(m.from) && str(m.to)),
    };
  } catch { return emptyJourneys(); }
}
export function saveJourneys(store: JourneysStore, state: JourneysState): void {
  store.setItem(JOURNEYS_STORAGE_KEY, JSON.stringify(state));
}

// Strict writable session: the permissive reader above is not evidence that
// a failed or damaged record is an empty library.
const objectRow = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);
const strings = (v: Record<string, unknown>, keys: string[]) =>
  keys.every((k) => typeof v[k] === 'string');
const rows = (v: unknown, p: (r: Record<string, unknown>) => boolean) =>
  Array.isArray(v) && v.every((r) => objectRow(r) && p(r));
const allStrings = (v: unknown) =>
  Array.isArray(v) && v.every((x) => typeof x === 'string');
function validJourneys(v: unknown): v is JourneysState {
  return objectRow(v)
    && rows(v.library, (r) => strings(r, ['id', 'title', 'body', 'source', 'addedAt']) && allStrings(r.tags))
    && allStrings(v.mapPacks)
    && rows(v.downloaded, (r) => strings(r, ['packId', 'downloadedAt'])
      && (r.openedOffline === undefined || typeof r.openedOffline === 'boolean'))
    && rows(v.places, (r) => strings(r, ['name', 'note', 'packId']))
    && rows(v.mesh, (r) => strings(r, ['id', 'from', 'to', 'body', 'createdAt'])
      && typeof r.ttlHours === 'number' && Number.isFinite(r.ttlHours)
      && typeof r.hopsLeft === 'number' && Number.isFinite(r.hopsLeft)
      && typeof r.state === 'string' && ['queued', 'relayed', 'acked', 'expired'].includes(r.state));
}
export function openJourneysSession(store: JourneysStore): {
  state: JourneysState; problem?: string; commit: (next: JourneysState) => boolean;
} {
  let snapshot: string | null, state: JourneysState;
  try {
    snapshot = store.getItem(JOURNEYS_STORAGE_KEY);
    const parsed: unknown = snapshot === null ? emptyJourneys() : JSON.parse(snapshot);
    if (!validJourneys(parsed)) throw Error('invalid state');
    state = parsed;
  } catch {
    return {state: emptyJourneys(),
      problem: 'Saved journeys could not be read. Nothing can be saved; reopen after storage is available.',
      commit: () => false};
  }
  return {state, commit(next) {
    try {
      if (!validJourneys(next) || store.getItem(JOURNEYS_STORAGE_KEY) !== snapshot) return false;
      const raw = JSON.stringify(next);
      store.setItem(JOURNEYS_STORAGE_KEY, raw);
      snapshot = raw;
      return true;
    } catch { return false; }
  }};
}
