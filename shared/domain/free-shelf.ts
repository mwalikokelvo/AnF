// Free Shelf — legit-only catalogue of free resources, original
// descriptions, curated Dec 30, 2026.
//
// Boundary (test-pinned): free-resource indexes mix legit free with
// piracy (pirate streaming/downloading/torrent indexes, cracked
// software/games, shadow-library class). Nothing of that class is
// bundled or linked here — BANNED_DOMAINS + validateCatalogue enforce
// it in tests, not prose. Every entry is an official https site with
// an honest licence/cost label; "free" that needs an account, shows
// ads, or is a freemium tier says so. Downloads are flagged allowed
// only where the licence allows it (public-domain / CC / open-source);
// the panel never fakes an in-app download for a landing page.
// Personal bookmarks are the user's own links, stored locally only,
// labelled not shipped and not vetted.

export const FREE_SHELF_DISCLAIMER =
  'Free Shelf lists only legit free resources — public-domain, ' +
  'Creative Commons, open-source, library-card, ad-supported and ' +
  'honest free tiers — each at its official site. No piracy, ' +
  'cracked software, or shadow libraries. Cost labels tell the ' +
  'truth: free, freemium, ads, or account needed.';

export const BOOKMARKS_LABEL =
  'Your links, not shipped, not vetted — stored on this device only.';

export type ShelfCategory =
  | 'books' | 'audiobooks' | 'learning' | 'spanish' | 'tools'
  | 'ai' | 'movies-tv' | 'music' | 'games' | 'privacy' | 'dev';

export type ShelfLicence =
  | 'public-domain' | 'cc' | 'open-source' | 'free-tier'
  | 'freemium' | 'library-card' | 'ad-supported';

export type ShelfCost = 'free' | 'freemium' | 'ads' | 'account';

export interface ShelfEntry {
  id: string;
  name: string;
  url: string; // official https site
  category: ShelfCategory;
  licence: ShelfLicence;
  cost: ShelfCost;
  accountNeeded: boolean;
  // True only where the licence allows downloading (PD/CC/open-source).
  downloadAllowed: boolean;
  blurb: string; // original one line
  checked: string; // YYYY-MM-DD the link was last checked
}

export const SHELF_CATEGORIES: ShelfCategory[] = [
  'books', 'audiobooks', 'learning', 'spanish', 'tools', 'ai',
  'movies-tv', 'music', 'games', 'privacy', 'dev',
];
export const SHELF_LICENCES: ShelfLicence[] = [
  'public-domain', 'cc', 'open-source', 'free-tier', 'freemium',
  'library-card', 'ad-supported',
];
export const SHELF_COSTS: ShelfCost[] = [
  'free', 'freemium', 'ads', 'account',
];
export const DOWNLOAD_LICENCES: ShelfLicence[] = [
  'public-domain', 'cc', 'open-source',
];
export const STALE_AFTER_DAYS = 45;

// Piracy-class domains that must never appear in the shipped
// catalogue (host or any subdomain). Correction -> check: adding a
// banned entry fails the test suite, naming this list as replacement
// route — curate a legit official source instead.
export const BANNED_DOMAINS: string[] = [
  'thepiratebay.org', '1337x.to', 'rarbg.to', 'yts.mx', 'nyaa.si',
  'fitgirl-repacks.site', 'dodi-repacks.site', 'steamunlocked.net',
  'oceanofgames.com', 'cracked-games.org', 'getintopc.com',
  'filecr.com', 'sadeempc.com', 'z-lib.org', 'zlibrary.to',
  'annas-archive.org', 'sci-hub.se', 'sci-hub.st', 'libgen.is',
  'libgen.rs', 'fmovies.to', 'soap2day.to', '123movies.to',
  'putlocker.pe', 'lookmovie2.to', 'hydrahd.com', 'bflix.to',
  'torrentgalaxy.to', 'limetorrents.lol', 'magnetdl.com',
  'audiobookbay.lu', 'mobilism.org', 'apkcombo.com', 'happymod.com',
];

export function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}

export function isBannedUrl(url: string): boolean {
  const host = hostOf(url);
  if (!host) return true; // unparseable never ships
  return BANNED_DOMAINS.some(
    (d) => host === d || host.endsWith('.' + d));
}

export const FREE_SHELF: ShelfEntry[] = [
  {id: "project-gutenberg", name: "Project Gutenberg", url: "https://www.gutenberg.org/", category: "books", licence: "public-domain", cost: "free", accountNeeded: false, downloadAllowed: true, blurb: "Over 70,000 public-domain ebooks in EPUB, Kindle and plain text.", checked: "2026-12-30"},
  {id: "standard-ebooks", name: "Standard Ebooks", url: "https://standardebooks.org/", category: "books", licence: "public-domain", cost: "free", accountNeeded: false, downloadAllowed: true, blurb: "Carefully proofread, nicely typeset public-domain ebooks.", checked: "2026-12-30"},
  {id: "wikisource", name: "Wikisource", url: "https://en.wikisource.org/", category: "books", licence: "cc", cost: "free", accountNeeded: false, downloadAllowed: true, blurb: "Free source texts proofread by volunteers, exportable as ebooks.", checked: "2026-12-30"},
  {id: "openstax", name: "OpenStax", url: "https://openstax.org/", category: "books", licence: "cc", cost: "free", accountNeeded: false, downloadAllowed: true, blurb: "Peer-reviewed open textbooks for college and school subjects.", checked: "2026-12-30"},
  {id: "open-library", name: "Open Library", url: "https://openlibrary.org/", category: "books", licence: "library-card", cost: "account", accountNeeded: true, downloadAllowed: false, blurb: "Borrow scanned books for limited periods with a free account.", checked: "2026-12-30"},
  {id: "librivox", name: "LibriVox", url: "https://librivox.org/", category: "audiobooks", licence: "public-domain", cost: "free", accountNeeded: false, downloadAllowed: true, blurb: "Volunteer-read public-domain audiobooks, free MP3 downloads.", checked: "2026-12-30"},
  {id: "lit2go", name: "Lit2Go", url: "https://etc.usf.edu/lit2go/", category: "audiobooks", licence: "cc", cost: "free", accountNeeded: false, downloadAllowed: true, blurb: "Classic literature audio with text, from University of South Florida.", checked: "2026-12-30"},
  {id: "libby", name: "Libby", url: "https://libbyapp.com/", category: "audiobooks", licence: "library-card", cost: "account", accountNeeded: true, downloadAllowed: false, blurb: "Borrow ebooks and audiobooks with a public library card.", checked: "2026-12-30"},
  {id: "hoopla", name: "Hoopla", url: "https://www.hoopladigital.com/", category: "audiobooks", licence: "library-card", cost: "account", accountNeeded: true, downloadAllowed: false, blurb: "Library-card streaming of audiobooks, movies and music.", checked: "2026-12-30"},
  {id: "khan-academy", name: "Khan Academy", url: "https://www.khanacademy.org/", category: "learning", licence: "cc", cost: "free", accountNeeded: false, downloadAllowed: false, blurb: "Free lessons and practice from maths to humanities; account optional.", checked: "2026-12-30"},
  {id: "mit-ocw", name: "MIT OpenCourseWare", url: "https://ocw.mit.edu/", category: "learning", licence: "cc", cost: "free", accountNeeded: false, downloadAllowed: true, blurb: "MIT course materials published free under Creative Commons.", checked: "2026-12-30"},
  {id: "openlearn", name: "OpenLearn", url: "https://www.open.edu/openlearn/", category: "learning", licence: "cc", cost: "free", accountNeeded: false, downloadAllowed: false, blurb: "Free Open University courses; optional account for badges.", checked: "2026-12-30"},
  {id: "freecodecamp", name: "freeCodeCamp", url: "https://www.freecodecamp.org/", category: "learning", licence: "open-source", cost: "free", accountNeeded: false, downloadAllowed: false, blurb: "Free coding curriculum with certifications; account saves progress.", checked: "2026-12-30"},
  {id: "coursera-audit", name: "Coursera (audit)", url: "https://www.coursera.org/", category: "learning", licence: "freemium", cost: "freemium", accountNeeded: true, downloadAllowed: false, blurb: "Many university courses can be audited free; certificates cost.", checked: "2026-12-30"},
  {id: "edx-audit", name: "edX (audit)", url: "https://www.edx.org/", category: "learning", licence: "freemium", cost: "freemium", accountNeeded: true, downloadAllowed: false, blurb: "Audit university courses free for a limited window; verified costs.", checked: "2026-12-30"},
  {id: "rae", name: "RAE", url: "https://www.rae.es/", category: "spanish", licence: "free-tier", cost: "free", accountNeeded: false, downloadAllowed: false, blurb: "Official Spanish dictionary and grammar from the Royal Academy.", checked: "2026-12-30"},
  {id: "spanishdict", name: "SpanishDict", url: "https://www.spanishdict.com/", category: "spanish", licence: "freemium", cost: "ads", accountNeeded: false, downloadAllowed: false, blurb: "Spanish dictionary, conjugation and lessons; ads and premium tier.", checked: "2026-12-30"},
  {id: "language-transfer", name: "Language Transfer", url: "https://www.languagetransfer.org/", category: "spanish", licence: "cc", cost: "free", accountNeeded: false, downloadAllowed: true, blurb: "Free audio courses, including Complete Spanish, CC-licensed.", checked: "2026-12-30"},
  {id: "tatoeba", name: "Tatoeba", url: "https://tatoeba.org/", category: "spanish", licence: "cc", cost: "free", accountNeeded: false, downloadAllowed: true, blurb: "Example sentences with translations, downloadable under CC BY.", checked: "2026-12-30"},
  {id: "instituto-cervantes", name: "Instituto Cervantes", url: "https://www.cervantes.es/", category: "spanish", licence: "free-tier", cost: "freemium", accountNeeded: false, downloadAllowed: false, blurb: "Official Spanish language and culture resources; courses may cost.", checked: "2026-12-30"},
  {id: "libreoffice", name: "LibreOffice", url: "https://www.libreoffice.org/", category: "tools", licence: "open-source", cost: "free", accountNeeded: false, downloadAllowed: true, blurb: "Full open-source office suite for documents, sheets and slides.", checked: "2026-12-30"},
  {id: "vlc", name: "VLC", url: "https://www.videolan.org/vlc/", category: "tools", licence: "open-source", cost: "free", accountNeeded: false, downloadAllowed: true, blurb: "Open-source media player that plays almost anything.", checked: "2026-12-30"},
  {id: "gimp", name: "GIMP", url: "https://www.gimp.org/", category: "tools", licence: "open-source", cost: "free", accountNeeded: false, downloadAllowed: true, blurb: "Open-source image editor for photo retouching and design.", checked: "2026-12-30"},
  {id: "audacity", name: "Audacity", url: "https://www.audacityteam.org/", category: "tools", licence: "open-source", cost: "free", accountNeeded: false, downloadAllowed: true, blurb: "Open-source audio recorder and editor.", checked: "2026-12-30"},
  {id: "firefox", name: "Firefox", url: "https://www.mozilla.org/firefox/", category: "tools", licence: "open-source", cost: "free", accountNeeded: false, downloadAllowed: true, blurb: "Open-source web browser from Mozilla.", checked: "2026-12-30"},
  {id: "obs-studio", name: "OBS Studio", url: "https://obsproject.com/", category: "tools", licence: "open-source", cost: "free", accountNeeded: false, downloadAllowed: true, blurb: "Open-source recording and live-streaming studio.", checked: "2026-12-30"},
  {id: "blender", name: "Blender", url: "https://www.blender.org/", category: "tools", licence: "open-source", cost: "free", accountNeeded: false, downloadAllowed: true, blurb: "Open-source 3D creation suite for modelling and animation.", checked: "2026-12-30"},
  {id: "7zip", name: "7-Zip", url: "https://www.7-zip.org/", category: "tools", licence: "open-source", cost: "free", accountNeeded: false, downloadAllowed: true, blurb: "Open-source file archiver with high compression.", checked: "2026-12-30"},
  {id: "ollama", name: "Ollama", url: "https://ollama.com/", category: "ai", licence: "open-source", cost: "free", accountNeeded: false, downloadAllowed: true, blurb: "Run open language models locally with one command.", checked: "2026-12-30"},
  {id: "hugging-face", name: "Hugging Face", url: "https://huggingface.co/", category: "ai", licence: "freemium", cost: "freemium", accountNeeded: false, downloadAllowed: false, blurb: "Model and dataset hub; many open models, some gated or paid.", checked: "2026-12-30"},
  {id: "open-webui", name: "Open WebUI", url: "https://openwebui.com/", category: "ai", licence: "open-source", cost: "free", accountNeeded: false, downloadAllowed: true, blurb: "Self-hosted chat interface for local and API models.", checked: "2026-12-30"},
  {id: "jan", name: "Jan", url: "https://jan.ai/", category: "ai", licence: "open-source", cost: "free", accountNeeded: false, downloadAllowed: true, blurb: "Open-source desktop app for running models offline.", checked: "2026-12-30"},
  {id: "tubi", name: "Tubi", url: "https://tubitv.com/", category: "movies-tv", licence: "ad-supported", cost: "ads", accountNeeded: false, downloadAllowed: false, blurb: "Licensed movies and shows free with ads; account optional.", checked: "2026-12-30"},
  {id: "pluto-tv", name: "Pluto TV", url: "https://pluto.tv/", category: "movies-tv", licence: "ad-supported", cost: "ads", accountNeeded: false, downloadAllowed: false, blurb: "Free ad-supported live channels and on-demand titles.", checked: "2026-12-30"},
  {id: "kanopy", name: "Kanopy", url: "https://www.kanopy.com/", category: "movies-tv", licence: "library-card", cost: "account", accountNeeded: true, downloadAllowed: false, blurb: "Thoughtful films and documentaries via a library card.", checked: "2026-12-30"},
  {id: "plex-free", name: "Plex (free)", url: "https://www.plex.tv/", category: "movies-tv", licence: "ad-supported", cost: "account", accountNeeded: true, downloadAllowed: false, blurb: "Free ad-supported movies and live TV with a Plex account.", checked: "2026-12-30"},
  {id: "internet-archive-video", name: "Internet Archive Moving Image", url: "https://archive.org/details/movies", category: "movies-tv", licence: "public-domain", cost: "free", accountNeeded: false, downloadAllowed: false, blurb: "Public-domain and openly licensed films; check each item licence.", checked: "2026-12-30"},
  {id: "jamendo", name: "Jamendo", url: "https://www.jamendo.com/", category: "music", licence: "cc", cost: "freemium", accountNeeded: false, downloadAllowed: true, blurb: "Independent music under Creative Commons; free downloads offered.", checked: "2026-12-30"},
  {id: "free-music-archive", name: "Free Music Archive", url: "https://freemusicarchive.org/", category: "music", licence: "cc", cost: "free", accountNeeded: false, downloadAllowed: true, blurb: "Curated free and CC-licensed music downloads.", checked: "2026-12-30"},
  {id: "musopen", name: "Musopen", url: "https://musopen.org/", category: "music", licence: "public-domain", cost: "freemium", accountNeeded: false, downloadAllowed: true, blurb: "Public-domain classical recordings and sheet music.", checked: "2026-12-30"},
  {id: "ccmixter", name: "ccMixter", url: "https://ccmixter.org/", category: "music", licence: "cc", cost: "free", accountNeeded: false, downloadAllowed: true, blurb: "CC-licensed remixes and samples free to download.", checked: "2026-12-30"},
  {id: "somafm", name: "SomaFM", url: "https://somafm.com/", category: "music", licence: "free-tier", cost: "free", accountNeeded: false, downloadAllowed: false, blurb: "Listener-supported internet radio, commercial-free streams.", checked: "2026-12-30"},
  {id: "itch-free", name: "itch.io free games", url: "https://itch.io/games/free", category: "games", licence: "freemium", cost: "freemium", accountNeeded: false, downloadAllowed: false, blurb: "Indie games, many free or pay-what-you-want; licence per game.", checked: "2026-12-30"},
  {id: "epic-free-games", name: "Epic Games free games", url: "https://store.epicgames.com/en-US/free-games", category: "games", licence: "free-tier", cost: "account", accountNeeded: true, downloadAllowed: false, blurb: "Rotating free games to claim with an Epic account.", checked: "2026-12-30"},
  {id: "openttd", name: "OpenTTD", url: "https://www.openttd.org/", category: "games", licence: "open-source", cost: "free", accountNeeded: false, downloadAllowed: true, blurb: "Open-source transport tycoon simulation game.", checked: "2026-12-30"},
  {id: "supertuxkart", name: "SuperTuxKart", url: "https://supertuxkart.net/", category: "games", licence: "open-source", cost: "free", accountNeeded: false, downloadAllowed: true, blurb: "Open-source kart racing game for all ages.", checked: "2026-12-30"},
  {id: "0ad", name: "0 A.D.", url: "https://play0ad.com/", category: "games", licence: "open-source", cost: "free", accountNeeded: false, downloadAllowed: true, blurb: "Open-source historical real-time strategy game.", checked: "2026-12-30"},
  {id: "luanti", name: "Luanti (Minetest)", url: "https://www.luanti.org/", category: "games", licence: "open-source", cost: "free", accountNeeded: false, downloadAllowed: true, blurb: "Open-source voxel game engine and games.", checked: "2026-12-30"},
  {id: "signal", name: "Signal", url: "https://signal.org/", category: "privacy", licence: "open-source", cost: "free", accountNeeded: true, downloadAllowed: true, blurb: "Open-source end-to-end encrypted messaging; phone number account.", checked: "2026-12-30"},
  {id: "bitwarden", name: "Bitwarden", url: "https://bitwarden.com/", category: "privacy", licence: "open-source", cost: "freemium", accountNeeded: true, downloadAllowed: true, blurb: "Open-source password manager with a generous free tier.", checked: "2026-12-30"},
  {id: "ublock-origin", name: "uBlock Origin", url: "https://github.com/gorhill/uBlock", category: "privacy", licence: "open-source", cost: "free", accountNeeded: false, downloadAllowed: true, blurb: "Open-source content blocker for browsers.", checked: "2026-12-30"},
  {id: "tor-browser", name: "Tor Browser", url: "https://www.torproject.org/download/", category: "privacy", licence: "open-source", cost: "free", accountNeeded: false, downloadAllowed: true, blurb: "Browser for private, censorship-resistant browsing via Tor.", checked: "2026-12-30"},
  {id: "proton-mail", name: "Proton Mail", url: "https://proton.me/mail", category: "privacy", licence: "freemium", cost: "freemium", accountNeeded: true, downloadAllowed: false, blurb: "Encrypted email with a free tier; paid plans add storage.", checked: "2026-12-30"},
  {id: "mdn", name: "MDN Web Docs", url: "https://developer.mozilla.org/", category: "dev", licence: "cc", cost: "free", accountNeeded: false, downloadAllowed: false, blurb: "Reference and guides for web technologies, CC-licensed.", checked: "2026-12-30"},
  {id: "exercism", name: "Exercism", url: "https://exercism.org/", category: "dev", licence: "open-source", cost: "free", accountNeeded: true, downloadAllowed: false, blurb: "Free coding practice with mentoring in many languages.", checked: "2026-12-30"},
  {id: "odin-project", name: "The Odin Project", url: "https://www.theodinproject.com/", category: "dev", licence: "open-source", cost: "free", accountNeeded: false, downloadAllowed: false, blurb: "Free full-stack web development curriculum.", checked: "2026-12-30"},
  {id: "python-docs", name: "Python documentation", url: "https://docs.python.org/3/", category: "dev", licence: "open-source", cost: "free", accountNeeded: false, downloadAllowed: true, blurb: "Official Python docs, downloadable for offline reading.", checked: "2026-12-30"},
  {id: "devdocs", name: "DevDocs", url: "https://devdocs.io/", category: "dev", licence: "open-source", cost: "free", accountNeeded: false, downloadAllowed: false, blurb: "Fast searchable API documentation for many languages.", checked: "2026-12-30"},
  {id: "github", name: "GitHub", url: "https://github.com/", category: "dev", licence: "freemium", cost: "freemium", accountNeeded: true, downloadAllowed: false, blurb: "Code hosting and collaboration; free tier for public work.", checked: "2026-12-30"},];

// Returns human-readable problems; empty means the catalogue may ship.
export function validateCatalogue(
  entries: ShelfEntry[] = FREE_SHELF,
): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const e of entries) {
    if (ids.has(e.id)) problems.push(`duplicate id ${e.id}`);
    ids.add(e.id);
    if (!e.url.startsWith('https://'))
      problems.push(`${e.id}: url must be https official site`);
    if (isBannedUrl(e.url))
      problems.push(`${e.id}: banned piracy-class domain ${e.url}`);
    if (!SHELF_CATEGORIES.includes(e.category))
      problems.push(`${e.id}: unknown category ${e.category}`);
    if (!SHELF_LICENCES.includes(e.licence))
      problems.push(`${e.id}: unknown licence ${e.licence}`);
    if (!SHELF_COSTS.includes(e.cost))
      problems.push(`${e.id}: unknown cost ${e.cost}`);
    if (e.downloadAllowed && !DOWNLOAD_LICENCES.includes(e.licence))
      problems.push(
        `${e.id}: downloadAllowed only for public-domain/cc/open-source`);
    if (e.cost === 'account' && !e.accountNeeded)
      problems.push(`${e.id}: cost account but accountNeeded false`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(e.checked) ||
        Number.isNaN(Date.parse(e.checked)))
      problems.push(`${e.id}: checked must be YYYY-MM-DD`);
    if (!e.name.trim() || !e.blurb.trim() || e.blurb.length > 160)
      problems.push(`${e.id}: name/blurb missing or blurb too long`);
  }
  for (const c of SHELF_CATEGORIES)
    if (!entries.some((e) => e.category === c))
      problems.push(`category ${c} has no entries`);
  return problems;
}

export type ShelfSort = 'name' | 'category' | 'checked-newest';

export interface ShelfQuery {
  text?: string;
  category?: ShelfCategory | 'all';
  licence?: ShelfLicence | 'all';
  cost?: ShelfCost | 'all';
  sort?: ShelfSort;
}

export function searchShelf(
  q: ShelfQuery = {}, entries: ShelfEntry[] = FREE_SHELF,
): ShelfEntry[] {
  const needle = (q.text ?? '').trim().toLowerCase();
  const out = entries.filter((e) =>
    (!q.category || q.category === 'all' || e.category === q.category) &&
    (!q.licence || q.licence === 'all' || e.licence === q.licence) &&
    (!q.cost || q.cost === 'all' || e.cost === q.cost) &&
    (!needle || `${e.name} ${e.blurb} ${e.category} ${e.licence}`
      .toLowerCase().includes(needle)));
  const byName = (a: ShelfEntry, b: ShelfEntry) =>
    a.name.localeCompare(b.name);
  if (q.sort === 'category')
    out.sort((a, b) =>
      a.category.localeCompare(b.category) || byName(a, b));
  else if (q.sort === 'checked-newest')
    out.sort((a, b) =>
      b.checked.localeCompare(a.checked) || byName(a, b));
  else out.sort(byName);
  return out;
}

export function isStale(
  e: ShelfEntry, today: string, maxDays = STALE_AFTER_DAYS,
): boolean {
  const age = Date.parse(today) - Date.parse(e.checked);
  return Number.isNaN(age) || age > maxDays * 86_400_000;
}

// ---- Dead-link checker honesty -------------------------------------
// A browser fetch cannot always read a cross-origin status. Never
// paint fake green: 2xx/3xx = reachable, 404/410 = unreachable,
// any other readable status (403 bot wall, 429 rate limit) =
// unknown, opaque no-cors success = unknown-CORS (host answered,
// status unreadable), network failure = unreachable.
export type LinkStatus =
  | 'reachable' | 'unreachable' | 'unknown' | 'unknown-cors';

export function classifyLinkStatus(
  r: {status?: number; opaque?: boolean; networkError?: boolean},
): LinkStatus {
  if (r.networkError) return 'unreachable';
  if (r.opaque) return 'unknown-cors';
  if (r.status === undefined) return 'unknown';
  if (r.status >= 200 && r.status < 400) return 'reachable';
  if (r.status === 404 || r.status === 410) return 'unreachable';
  return 'unknown';
}

// Hosts the webview CSP deliberately stays closed to (pinned by the
// local-AI download test: Hugging Face downloads go through Rust).
// Probing them from the panel would be CSP-blocked and must report
// unknown, never a false unreachable.
export const LINK_CHECK_BLOCKED_HOSTS = ['huggingface.co'];

export function linkCheckBlocked(url: string): boolean {
  const host = hostOf(url);
  return host !== null && LINK_CHECK_BLOCKED_HOSTS.includes(host);
}

export function linkStatusLabel(s: LinkStatus): string {
  return {
    'reachable': 'reachable',
    'unreachable': 'unreachable — may be dead',
    'unknown': 'unknown — site would not say (bot wall/rate limit?)',
    'unknown-cors': 'unknown-CORS — host answered, status unreadable',
  }[s];
}

// ---- Personal bookmarks: user's own links, local only --------------
export interface ShelfBookmark {
  id: string;
  name: string;
  url: string;
  added: string; // YYYY-MM-DD
}

export const MAX_BOOKMARKS = 500;
export const MAX_IMPORT_CHARS = 1_000_000;
export const MAX_BOOKMARK_URL_CHARS = 1000;

// Only http(s) ever becomes a clickable bookmark; javascript:/data:
// and friends are rejected on add and on import.
export function validateBookmarkUrl(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url.trim());
  } catch {
    return 'That does not look like a valid URL.';
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:')
    return 'Only http(s) links can be saved.';
  if (u.username || u.password)
    return 'Links with embedded credentials are not saved.';
  if (url.trim().length > MAX_BOOKMARK_URL_CHARS)
    return 'That link is too long to save.';
  return null;
}

export function makeBookmark(
  name: string, url: string, today: string,
  existing: ShelfBookmark[] = [],
): {bookmark?: ShelfBookmark; error?: string} {
  const err = validateBookmarkUrl(url);
  if (err) return {error: err};
  const cleanUrl = url.trim();
  if (existing.some((b) => b.url === cleanUrl))
    return {error: 'That link is already in your bookmarks.'};
  if (existing.length >= MAX_BOOKMARKS)
    return {error: `Bookmark limit (${MAX_BOOKMARKS}) reached.`};
  const cleanName = name.trim().slice(0, 120) ||
    hostOf(cleanUrl) || cleanUrl;
  let hash = 0;
  for (const ch of cleanUrl) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  // Hash collisions (e.g. .../Aa vs .../BB) must not share an id:
  // delete-by-id would remove both. Resolve against existing.
  let id = `bm-${today}-${hash.toString(36)}`;
  for (let n = 2; existing.some((b) => b.id === id); n++)
    id = `bm-${today}-${hash.toString(36)}-${n}`;
  return {bookmark: {
    id,
    name: cleanName, url: cleanUrl, added: today,
  }};
}

export function exportBookmarks(bookmarks: ShelfBookmark[]): string {
  return JSON.stringify(
    {kind: 'anf-free-shelf-bookmarks', version: 1, bookmarks},
    null, 2);
}

// Import never trusts the file: every entry is re-validated, bad or
// duplicate entries are counted and skipped, never silently kept.
export function importBookmarks(
  text: string, existing: ShelfBookmark[] = [],
): {bookmarks: ShelfBookmark[]; added: number; skipped: number;
    error?: string} {
  if (text.length > MAX_IMPORT_CHARS)
    return {bookmarks: existing, added: 0, skipped: 0,
      error: 'Import file too large.'};
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return {bookmarks: existing, added: 0, skipped: 0,
      error: 'Import is not valid JSON.'};
  }
  const list = Array.isArray(parsed)
    ? parsed
    : (parsed as {bookmarks?: unknown})?.bookmarks;
  if (!Array.isArray(list))
    return {bookmarks: existing, added: 0, skipped: 0,
      error: 'Import has no bookmarks list.'};
  const out = [...existing];
  let added = 0;
  let skipped = 0;
  for (const raw of list) {
    const r = raw as Partial<ShelfBookmark>;
    const url = typeof r?.url === 'string' ? r.url : '';
    if (!url ||
        validateBookmarkUrl(url) !== null ||
        out.some((b) => b.url === url.trim()) ||
        out.length >= MAX_BOOKMARKS) {
      skipped++;
      continue;
    }
    const today = typeof r.added === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(r.added) ? r.added : '1970-01-01';
    const made = makeBookmark(
      typeof r.name === 'string' ? r.name : '', url, today, out);
    if (made.bookmark) {
      out.push(made.bookmark);
      added++;
    } else skipped++;
  }
  return {bookmarks: out, added, skipped};
}
