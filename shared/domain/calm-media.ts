// Calm media shelf: subtraction controls for media surfaces.
// Original code. Pattern adopted from a calm-player lesson:
// hide feeds/comments/recommendations, a daily limit that stops,
// a local shelf with no account, and offline caption translation.
// Deliberately NOT here: any extraction, media fetching, or
// ad/sponsor skipping. Shelf entries point at sources the user
// already legitimately uses (own library, RSS/podcast feed, or a
// user-pasted instance) and playback stays with that source.

export type ShelfSource = 'own-library' | 'rss-podcast' | 'user-instance';
export const SHELF_SOURCES: ShelfSource[] = [
  'own-library', 'rss-podcast', 'user-instance'];

export interface CalmToggles {
  hideFeed: boolean;
  hideComments: boolean;
  hideRecommendations: boolean;
}

export interface ShelfItem {
  id: string;
  title: string;
  source: ShelfSource;
  locator: string;
  addedAt: string;
}

export interface CalmMediaState {
  toggles: CalmToggles;
  dailyLimitMinutes: number;
  shelf: ShelfItem[];
  usageDate: string;
  usageSeconds: number;
  notes: Record<string, string[]>;
}

export const CALM_MEDIA_LABEL =
  'Calm media shelf — local only, no account. Hiding removes a ' +
  'section from the surface; it is not just dimmed.';

export const TRANSLATION_LABEL =
  'Offline dictionary translation (Spanish <-> English): a small ' +
  'built-in word list, no network, no model. Unknown words stay ' +
  'as written and coverage is shown — a reading aid, not a ' +
  'full translator.';

export function defaultCalmState(today: string): CalmMediaState {
  return {
    toggles: {hideFeed: true, hideComments: true,
      hideRecommendations: true},
    dailyLimitMinutes: 60,
    shelf: [],
    usageDate: today,
    usageSeconds: 0,
    notes: {},
  };
}

const clampLimit = (n: unknown): number =>
  typeof n === 'number' && Number.isFinite(n)
    ? Math.min(24 * 60, Math.max(1, Math.round(n))) : 60;

export function parseCalmState(raw: string | null,
    today: string): CalmMediaState {
  const base = defaultCalmState(today);
  if (!raw) return base;
  try {
    const v = JSON.parse(raw) as Partial<CalmMediaState>;
    const t = (v.toggles ?? {}) as Partial<CalmToggles>;
    const shelf = Array.isArray(v.shelf) ? v.shelf.filter(
      (i): i is ShelfItem => !!i && typeof i.id === 'string' &&
        typeof i.title === 'string' && i.title.trim().length > 0 &&
        SHELF_SOURCES.includes(i.source) &&
        typeof i.locator === 'string' &&
        validateLocator(i.locator) === null).slice(0, 500) : [];
    const notes: Record<string, string[]> = {};
    if (v.notes && typeof v.notes === 'object') {
      for (const [k, arr] of Object.entries(v.notes)) {
        if (Array.isArray(arr))
          notes[k] = arr.filter((s) => typeof s === 'string')
            .slice(0, 200);
      }
    }
    return {
      toggles: {
        hideFeed: t.hideFeed !== false,
        hideComments: t.hideComments !== false,
        hideRecommendations: t.hideRecommendations !== false,
      },
      dailyLimitMinutes: clampLimit(v.dailyLimitMinutes),
      shelf,
      usageDate: typeof v.usageDate === 'string' ? v.usageDate : today,
      usageSeconds: typeof v.usageSeconds === 'number' &&
        Number.isFinite(v.usageSeconds)
        ? Math.max(0, Math.floor(v.usageSeconds)) : 0,
      notes,
    };
  } catch {
    return base;
  }
}

export type MediaSection = 'feed' | 'comments' | 'recommendations';

// The sections a surface may render. A hidden section is absent
// from this list, so callers must not render it at all.
export function visibleSections(t: CalmToggles): MediaSection[] {
  const out: MediaSection[] = [];
  if (!t.hideFeed) out.push('feed');
  if (!t.hideComments) out.push('comments');
  if (!t.hideRecommendations) out.push('recommendations');
  return out;
}

// Allowlist only: an https URL, or a scheme-free local label
// (own library entry, e.g. a folder name). Every other scheme —
// known-dangerous or merely unknown — is refused, as are
// protocol-relative and backslash forms that browsers may
// reinterpret as a URL.
export function validateLocator(locator: string): string | null {
  const s = locator.trim();
  if (!s) return 'locator is empty';
  if (s.length > 200) return 'locator is too long';
  if (/[\u0000-\u001f\u007f\\]/.test(s))
    return 'that locator is not allowed on the shelf';
  if (/^https:\/\//i.test(s)) {
    if (/\s/.test(s)) return 'that https locator has spaces in it';
    if (!/^https:\/\/[^/?#\s]/i.test(s))
      return 'that https locator has no host';
    try {
      const u = new URL(s);
      return u.hostname ? null : 'that https locator has no host';
    } catch { return 'that https locator does not parse'; }
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(s) || s.startsWith('//') ||
      s.includes('://'))
    return 'only https links or plain local labels are allowed ' +
      'on the shelf';
  return null;
}

export function isOpenableLocator(locator: string): boolean {
  return /^https:\/\//i.test(locator.trim()) &&
    validateLocator(locator) === null;
}

export function addShelfItem(state: CalmMediaState, title: string,
    source: ShelfSource, locator: string, nowIso: string):
    {state: CalmMediaState; error: string | null} {
  const cleanTitle = title.trim().slice(0, 160);
  if (!cleanTitle) return {state, error: 'give the item a title'};
  if (!SHELF_SOURCES.includes(source))
    return {state, error: 'unknown shelf source'};
  const bad = validateLocator(locator);
  if (bad) return {state, error: bad};
  const cleanLocator = locator.trim();
  if (state.shelf.some((i) => i.locator === cleanLocator &&
      i.title.toLowerCase() === cleanTitle.toLowerCase()))
    return {state, error: 'already on your shelf'};
  const item: ShelfItem = {
    id: `shelf-${nowIso}-${state.shelf.length}`,
    title: cleanTitle, source, locator: cleanLocator,
    addedAt: nowIso,
  };
  return {state: {...state, shelf: [...state.shelf, item]},
    error: null};
}

export function removeShelfItem(state: CalmMediaState,
    id: string): CalmMediaState {
  const notes = {...state.notes};
  delete notes[id];
  return {...state, notes,
    shelf: state.shelf.filter((i) => i.id !== id)};
}

export function addNote(state: CalmMediaState, itemId: string,
    text: string): CalmMediaState {
  const clean = text.trim().slice(0, 500);
  if (!clean || !state.shelf.some((i) => i.id === itemId))
    return state;
  return {...state, notes: {...state.notes,
    [itemId]: [...(state.notes[itemId] ?? []), clean]}};
}

// Daily limit. Usage rolls over by local date string; recording
// watch time can never push usage past the limit — the excess is
// refused and `stopped` tells the surface to stop its timer.
export function usageFor(state: CalmMediaState,
    today: string): number {
  return state.usageDate === today ? state.usageSeconds : 0;
}

export function remainingSeconds(state: CalmMediaState,
    today: string): number {
  return Math.max(0,
    state.dailyLimitMinutes * 60 - usageFor(state, today));
}

export function recordWatch(state: CalmMediaState, seconds: number,
    today: string): {state: CalmMediaState; allowed: number;
    stopped: boolean} {
  const want = Math.max(0, Math.floor(seconds));
  const used = usageFor(state, today);
  const room = Math.max(0, state.dailyLimitMinutes * 60 - used);
  const allowed = Math.min(want, room);
  return {
    state: {...state, usageDate: today,
      usageSeconds: used + allowed},
    allowed,
    stopped: allowed < want || used + allowed >=
      state.dailyLimitMinutes * 60,
  };
}

// --- Offline caption translation (dictionary, honest limits) ---
// Small original word list for common caption vocabulary.
const ES_EN: Record<string, string> = {
  hola: 'hello', gracias: 'thank you', por: 'for', favor: 'please',
  sí: 'yes', no: 'no', buenos: 'good', días: 'morning',
  tardes: 'afternoon', noches: 'night', bienvenidos: 'welcome',
  hoy: 'today', mañana: 'tomorrow', ayer: 'yesterday',
  ahora: 'now', siempre: 'always', nunca: 'never',
  también: 'also', pero: 'but', porque: 'because',
  cuando: 'when', donde: 'where', qué: 'what', cómo: 'how',
  quién: 'who', porqué: 'why', este: 'this', esta: 'this',
  eso: 'that', aquí: 'here', allí: 'there', muy: 'very',
  más: 'more', menos: 'less', todo: 'all', nada: 'nothing',
  algo: 'something', alguien: 'someone', casa: 'house',
  familia: 'family', amigo: 'friend', amigos: 'friends',
  amor: 'love', vida: 'life', tiempo: 'time', día: 'day',
  noche: 'night', año: 'year', años: 'years', mundo: 'world',
  gente: 'people', hombre: 'man', mujer: 'woman',
  niño: 'child', niños: 'children', libro: 'book',
  historia: 'story', música: 'music', canción: 'song',
  comida: 'food', agua: 'water', trabajo: 'work',
  escuela: 'school', iglesia: 'church', dios: 'God',
  paz: 'peace', corazón: 'heart', camino: 'road',
  verdad: 'truth', luz: 'light', tierra: 'earth',
  cielo: 'sky', mar: 'sea', sol: 'sun', luna: 'moon',
  quiero: 'I want', quieres: 'you want', tiene: 'has',
  tengo: 'I have', vamos: 'let us go', ven: 'come',
  mira: 'look', escucha: 'listen', habla: 'speak',
  dice: 'says', dijo: 'said', sabe: 'knows', puedo: 'I can',
  puedes: 'you can', hacer: 'to do', ser: 'to be',
  estar: 'to be', ir: 'to go', ver: 'to see',
  grande: 'big', pequeño: 'small', nuevo: 'new',
  bueno: 'good', malo: 'bad', feliz: 'happy',
  triste: 'sad', primero: 'first', último: 'last',
  otro: 'other', otra: 'other', mismo: 'same',
  cada: 'each', mucho: 'much', muchos: 'many',
  poco: 'little', bien: 'well', mal: 'badly',
  antes: 'before', después: 'after', durante: 'during',
  sin: 'without', con: 'with', de: 'of', en: 'in',
  la: 'the', el: 'the', los: 'the', las: 'the',
  un: 'a', una: 'a', y: 'and', o: 'or', es: 'is',
  son: 'are', estoy: 'I am', estás: 'you are',
  me: 'me', te: 'you', se: 'itself', mi: 'my',
  tu: 'your', su: 'his/her', nosotros: 'we',
  ellos: 'they', yo: 'I', tú: 'you', él: 'he',
  ella: 'she', usted: 'you', señor: 'sir',
  señora: 'madam', perdón: 'sorry', claro: 'of course',
};

const EN_ES: Record<string, string> = {};
for (const [es, en] of Object.entries(ES_EN)) {
  const key = en.toLowerCase();
  if (!key.includes(' ') && !(key in EN_ES)) EN_ES[key] = es;
}

export interface TranslationResult {
  text: string;
  translatedWords: number;
  totalWords: number;
  coverage: number; // 0..1
}

export function translateCaptionOffline(text: string,
    direction: 'es-en' | 'en-es'): TranslationResult {
  const dict = direction === 'es-en' ? ES_EN : EN_ES;
  let translated = 0;
  let total = 0;
  const out = text.replace(/[\p{L}áéíóúñü]+/giu, (word) => {
    total += 1;
    const hit = dict[word.toLowerCase()];
    if (!hit) return word;
    translated += 1;
    return word[0] === word[0].toUpperCase() &&
      word[0] !== word[0].toLowerCase()
      ? hit[0].toUpperCase() + hit.slice(1) : hit;
  });
  return {text: out, translatedWords: translated,
    totalWords: total,
    coverage: total === 0 ? 0 : translated / total};
}
