// Offline library packs (Kiwix/openZIM ZIM files): catalogue, download
// rules, gift-USB kit files and the airplane-proof checklist. Pure logic —
// the panel and the Rust downloader do the I/O.
//
// Catalogue facts (file, exact byte size, article count, publisher SHA-256)
// were verified against the Kiwix OPDS catalogue
// (library.kiwix.org/catalog/v2/entries) and each file's publisher
// ".zim.sha256" on lb.download.kiwix.org on CATALOGUE_CHECKED_AT. Sizes are
// never guessed: a pack not listed here is not offered, and the downloader
// refuses bytes that do not match the pinned size and SHA-256.

export const CATALOGUE_CHECKED_AT = '2026-12-28';
export const CATALOGUE_SOURCE = 'Kiwix OPDS catalogue + publisher .sha256 files (lb.download.kiwix.org)';

export type PackGroup = 'books' | 'encyclopedia' | 'courses' | 'medicine' | 'farming';

export interface LibraryPack {
  id: string;
  group: PackGroup;
  title: string;
  detail: string;
  file: string;
  url: string;
  sizeBytes: number;
  articles: number;
  /** Publisher SHA-256 (from the .zim.sha256 beside the file). */
  sha256: string;
  licence: string;
  /** Pack build date as published (YYYY-MM). */
  built: string;
}

const PG = 'Project Gutenberg: mostly public-domain books; keep the licence notice inside each book';
const WIKI = 'CC BY-SA (Wikipedia text; images vary — attribution inside the pack)';
const Z = 'https://lb.download.kiwix.org/zim';

export const LIBRARY_PACKS: LibraryPack[] = [
  {id: 'gutenberg-en-all', group: 'books', title: 'Project Gutenberg — all English books',
   detail: 'The whole English Gutenberg library in one file. Bigger than a 200 GB stick — see the size warning.',
   file: 'gutenberg_en_all_2025-11.zim', url: `${Z}/gutenberg/gutenberg_en_all_2025-11.zim`,
   sizeBytes: 221251590584, articles: 80656,
   sha256: '01677c8d554a1cab2cbfd020ac99ebca7dd6c74d3ce0d13f266a2ba603dfaf28', licence: PG, built: '2025-11'},
  {id: 'gutenberg-mul-all', group: 'books', title: 'Project Gutenberg — all languages',
   detail: 'Every Gutenberg language in one file; fits a 256 GB stick, not a 200 GB one.',
   file: 'gutenberg_mul_all_2026-11c.zim', url: `${Z}/books/gutenberg_mul_all_2026-11c.zim`,
   sizeBytes: 197706715019, articles: 103960,
   sha256: 'ca315772cfdeb8da4d1ec5754d234f47147a00634c251f5ab6c85223029e0b08', licence: PG, built: '2026-11'},
  {id: 'gutenberg-en-agriculture', group: 'farming', title: 'Gutenberg English — Agriculture (LCC S)',
   detail: 'English Gutenberg books classed under Agriculture.',
   file: 'gutenberg_en_lcc-s_2026-11a.zim', url: `${Z}/books/gutenberg_en_lcc-s_2026-11a.zim`,
   sizeBytes: 3422461894, articles: 1294,
   sha256: 'fb137f3e18be7e654f09846cc77f005b822329790e247f829f9bb4437fd95f79', licence: PG, built: '2026-11'},
  {id: 'gutenberg-en-medicine', group: 'medicine', title: 'Gutenberg English — Medicine (LCC R)',
   detail: 'English Gutenberg books classed under Medicine. Old books: history, not current medical advice.',
   file: 'gutenberg_en_lcc-r_2026-11a.zim', url: `${Z}/books/gutenberg_en_lcc-r_2026-11a.zim`,
   sizeBytes: 1533201598, articles: 1126,
   sha256: '63ff0912fbdcc9f46d4b29513579cbb444e151abc2f46580085390444309434f', licence: PG, built: '2026-11'},
  {id: 'gutenberg-en-technology', group: 'books', title: 'Gutenberg English — Technology (LCC T)',
   detail: 'English Gutenberg books classed under Technology.',
   file: 'gutenberg_en_lcc-t_2026-11a.zim', url: `${Z}/books/gutenberg_en_lcc-t_2026-11a.zim`,
   sizeBytes: 9565649307, articles: 2578,
   sha256: '304d4b52e2e302f7a02792cac8a76baf3101f861e6d2b108546e33c218a3bf8a', licence: PG, built: '2026-11'},
  {id: 'gutenberg-es-all', group: 'books', title: 'Project Gutenberg — Spanish',
   detail: 'All Spanish Gutenberg books.',
   file: 'gutenberg_es_all_2026-11a.zim', url: `${Z}/books/gutenberg_es_all_2026-11a.zim`,
   sizeBytes: 1490972963, articles: 1330,
   sha256: 'c57765ae108b035b3d826da2f92f81e0ffbfacaf9acb7c9dd1ae744d29223a75', licence: PG, built: '2026-11'},
  {id: 'gutenberg-fr-all', group: 'books', title: 'Project Gutenberg — French',
   detail: 'All French Gutenberg books.',
   file: 'gutenberg_fr_all_2026-11a.zim', url: `${Z}/books/gutenberg_fr_all_2026-11a.zim`,
   sizeBytes: 8446413730, articles: 5719,
   sha256: '354a505d6bb934c3df4796d0e92a54aa581f7909a796509662966ff611837895', licence: PG, built: '2026-11'},
  {id: 'wikipedia-en-maxi', group: 'encyclopedia', title: 'Wikipedia English — full, with pictures (maxi)',
   detail: 'All of English Wikipedia with images and video.',
   file: 'wikipedia_en_all_maxi_2026-12.zim', url: `${Z}/wikipedia/wikipedia_en_all_maxi_2026-12.zim`,
   sizeBytes: 129997918840, articles: 21854368,
   sha256: '58f0fde55ce82e97b8a8b5e2c6504e2b5c61f620883c91be036639f35dd757f1', licence: WIKI, built: '2026-12'},
  {id: 'wikipedia-en-nopic', group: 'encyclopedia', title: 'Wikipedia English — full text, no pictures (nopic)',
   detail: 'All of English Wikipedia, text only.',
   file: 'wikipedia_en_all_nopic_2026-06.zim', url: `${Z}/wikipedia/wikipedia_en_all_nopic_2026-06.zim`,
   sizeBytes: 52690706555, articles: 19191219,
   sha256: '441a56d9e05b2d98f8ae9acb7986a513ed47904d73852c92dc6b7d50baa122e5', licence: WIKI, built: '2026-06'},
  {id: 'wikipedia-en-mini', group: 'encyclopedia', title: 'Wikipedia English — article openings (mini)',
   detail: 'The opening of every English Wikipedia article; the small-stick option.',
   file: 'wikipedia_en_all_mini_2026-09.zim', url: `${Z}/wikipedia/wikipedia_en_all_mini_2026-09.zim`,
   sizeBytes: 14386799064, articles: 18095848,
   sha256: '350d8956ee3d7abe2839c464c3a983f93d6934a16c7f04b10715b49439dfd349', licence: WIKI, built: '2026-09'},
  {id: 'wikipedia-en-top', group: 'encyclopedia', title: 'Best of Wikipedia English (top, with pictures)',
   detail: 'The most-read English Wikipedia articles, full text with pictures.',
   file: 'wikipedia_en_top_maxi_2026-12.zim', url: `${Z}/wikipedia/wikipedia_en_top_maxi_2026-12.zim`,
   sizeBytes: 7748075450, articles: 1462909,
   sha256: '67baf08ea025ef3951e3738db0633037dc335db661121b68323fdc11e231d732', licence: WIKI, built: '2026-12'},
  {id: 'wikipedia-en-top-mini', group: 'encyclopedia', title: 'Best of Wikipedia English — openings (top mini)',
   detail: 'Openings of the most-read articles; fits almost any stick or phone.',
   file: 'wikipedia_en_top_mini_2026-09.zim', url: `${Z}/wikipedia/wikipedia_en_top_mini_2026-09.zim`,
   sizeBytes: 296858160, articles: 703608,
   sha256: '9e75b5f03b4ff61864772d811bd9715c9cdc27a429229abb779aaa3cc3aa8e05', licence: WIKI, built: '2026-09'},
  {id: 'khan-en-all', group: 'courses', title: 'Khan Academy — English (US curriculum)',
   detail: 'Full Khan Academy courses with video. Pack built 2023-03; no newer English pack was in the catalogue when checked.',
   file: 'khanacademy_en_all_2023-03.zim', url: `${Z}/other/khanacademy_en_all_2023-03.zim`,
   sizeBytes: 180007047736, articles: 34291,
   sha256: '3b8f4d286c6206a1c00c2252ac33187d30d4e146b8666ae2039d00f0d91eee3a',
   licence: 'CC BY-NC-SA (Khan Academy; non-commercial sharing)', built: '2023-03'},
  {id: 'libretexts-k12', group: 'courses', title: 'LibreTexts — K-12 textbooks',
   detail: 'Open K-12 textbooks (maths, science, humanities).',
   file: 'libretexts.org_en_k12_2026-01.zim', url: `${Z}/libretexts/libretexts.org_en_k12_2026-01.zim`,
   sizeBytes: 369809249, articles: 5083,
   sha256: '101d5b54aba8ff5c6c63c263b2da6ef1a60eda3d5a600a4182bf55c6bc853895',
   licence: 'Open textbooks, mostly CC BY / CC BY-SA (per-book notice inside)', built: '2026-01'},
  {id: 'libretexts-bio', group: 'courses', title: 'LibreTexts — Biology textbooks',
   detail: 'Open biology textbooks, useful beside the farming packs.',
   file: 'libretexts.org_en_bio_2025-01.zim', url: `${Z}/libretexts/libretexts.org_en_bio_2025-01.zim`,
   sizeBytes: 2240946728, articles: 27000,
   sha256: 'aa914c19a690429b5d41ccbc91ba8cf7bc2980211b998c8a4a82ef3a21375321',
   licence: 'Open textbooks, mostly CC BY / CC BY-SA (per-book notice inside)', built: '2025-01'},
  {id: 'wikimed-en-maxi', group: 'medicine', title: 'WikiMed — medical encyclopedia, with pictures',
   detail: 'Wikipedia medicine articles with images. Reference only, not a substitute for care.',
   file: 'wikipedia_en_medicine_maxi_2026-10.zim', url: `${Z}/wikipedia/wikipedia_en_medicine_maxi_2026-10.zim`,
   sizeBytes: 1864210320, articles: 371615,
   sha256: '9a1570f2f346aa18694ee520e0483f19b7447f69e0970e2f727c53ccf0dcc7d6', licence: WIKI, built: '2026-10'},
  {id: 'wikimed-en-nopic', group: 'medicine', title: 'WikiMed — medical encyclopedia, text only',
   detail: 'Wikipedia medicine articles, no pictures.',
   file: 'wikipedia_en_medicine_nopic_2026-10.zim', url: `${Z}/wikipedia/wikipedia_en_medicine_nopic_2026-10.zim`,
   sizeBytes: 1047708415, articles: 371615,
   sha256: '718fadad40b3491be3fa8f95181a948e4d726f97a79a14e0ef1b90c6b2b03625', licence: WIKI, built: '2026-10'},
  {id: 'wikimed-en-mini', group: 'medicine', title: 'WikiMed — medical openings (mini)',
   detail: 'Openings of the medicine articles; the pocket option.',
   file: 'wikipedia_en_medicine_mini_2026-10.zim', url: `${Z}/wikipedia/wikipedia_en_medicine_mini_2026-10.zim`,
   sizeBytes: 174350854, articles: 340299,
   sha256: 'c66f27274775870cec7e1c230c7e7626d367633b1f26c4a74499c249ddac0822', licence: WIKI, built: '2026-10'},
  {id: 'ted-agriculture', group: 'farming', title: 'TED talks — agriculture (video)',
   detail: 'TED agriculture talks as offline video.',
   file: 'ted_mul_agriculture_2026-09.zim', url: `${Z}/ted/ted_mul_agriculture_2026-09.zim`,
   sizeBytes: 1269707701, articles: 117,
   sha256: 'f390eda4c11002a2831e27dd808a362316018761947566068542758dd596db4f',
   licence: 'CC BY-NC-ND (TED; share unchanged, non-commercial)', built: '2026-09'},
  {id: 'ted-farming', group: 'farming', title: 'TED talks — farming (video)',
   detail: 'TED farming talks as offline video.',
   file: 'ted_mul_farming_2026-12.zim', url: `${Z}/ted/ted_mul_farming_2026-12.zim`,
   sizeBytes: 878766959, articles: 83,
   sha256: '375d4b4703055433ea44702debe78331cce6ae5c18b3d15a2fe21198d8a86555',
   licence: 'CC BY-NC-ND (TED; share unchanged, non-commercial)', built: '2026-12'},
  {id: 'appropedia-en', group: 'farming', title: 'Appropedia — sustainable farming & living',
   detail: 'Appropedia wiki: permaculture, water, sanitation, appropriate technology.',
   file: 'appropedia_en_all_maxi_2026-02.zim', url: `${Z}/other/appropedia_en_all_maxi_2026-02.zim`,
   sizeBytes: 581641351, articles: 30736,
   sha256: 'dcf200ba723c27397e1c9a2e4891ff91fa13993df1fa285315190d8525a53469',
   licence: 'CC BY-SA (Appropedia contributors)', built: '2026-02'},
  {id: 'cd3wd-en', group: 'farming', title: 'CD3WD — practical development library',
   detail: 'CD3WD project: farming, water, health and workshop manuals for low-resource settings.',
   file: 'cd3wdproject.org_en_all_2026-11.zim', url: `${Z}/zimit/cd3wdproject.org_en_all_2026-11.zim`,
   sizeBytes: 572637480, articles: 12816,
   sha256: '17043a699b43dac79b8a3887c99e67cc754d97cfa8df887c2a746bd0c64ed53c',
   licence: 'Free to copy for development use (CD3WD; keep notices inside)', built: '2026-11'},
  {id: 'ifixit-en', group: 'courses', title: 'iFixit — repair guides (English)',
   detail: 'Step-by-step repair guides with pictures.',
   file: 'ifixit_en_all_2026-12.zim', url: `${Z}/ifixit/ifixit_en_all_2026-12.zim`,
   sizeBytes: 4261438116, articles: 137179,
   sha256: '42a7940cd71c44468055fd7d40837d45e51f2762a4e7da33a28f7ee3e2e6e003',
   licence: 'CC BY-NC-SA (iFixit; non-commercial)', built: '2026-12'},
];

export function packById(id: string): LibraryPack | undefined {
  return LIBRARY_PACKS.find((p) => p.id === id);
}

/** "221.25 GB" / "297 MB" — decimal, matching how sticks are sold. */
export function packSize(bytes: number): string {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(2)} GB`;
  if (bytes >= 1e6) return `${Math.round(bytes / 1e6)} MB`;
  return `${Math.max(1, Math.round(bytes / 1e3))} KB`;
}

export const FAT32_MAX_FILE = 4294967295; // 4 GiB - 1

export interface PackWarnings {
  fat32: boolean;
  /** Plain words shown before the download tap; empty when nothing to warn. */
  lines: string[];
}

/** Warnings a person must see before agreeing to a pack download. */
export function packWarnings(pack: LibraryPack, freeBytes?: number): PackWarnings {
  const lines: string[] = [];
  const fat32 = pack.sizeBytes > FAT32_MAX_FILE;
  if (fat32) {
    lines.push(`This file is ${packSize(pack.sizeBytes)} — over the 4 GB single-file limit of FAT32. ` +
      'Format the USB stick as exFAT (or NTFS for Windows-only use) or the copy will fail part-way.');
  }
  if (pack.sizeBytes >= 10e9) {
    lines.push(`Large download (${packSize(pack.sizeBytes)}): use Wi-Fi or wired internet, not mobile data. ` +
      'Pause keeps what arrived and Resume continues it, even after closing AnF.');
  } else if (pack.sizeBytes >= 1e9) {
    lines.push(`Download is ${packSize(pack.sizeBytes)}: Wi-Fi recommended over mobile data. Pause/Resume works.`);
  }
  if (freeBytes !== undefined && freeBytes > 0 && freeBytes < pack.sizeBytes) {
    lines.push(`Not enough room: this pack needs ${packSize(pack.sizeBytes)} and the chosen folder's disk ` +
      `has about ${packSize(freeBytes)} free.`);
  }
  return {fat32, lines};
}

/** Does a set of packs fit a stick of `stickGb` (as sold, decimal GB)? */
export function kitFit(packs: LibraryPack[], stickGb: number): {
  totalBytes: number; fits: boolean; headline: string;
} {
  const totalBytes = packs.reduce((n, p) => n + p.sizeBytes, 0);
  // A stick holds a little less than its label once formatted; keep 2% back.
  const usable = Math.floor(stickGb * 1e9 * 0.98);
  const fits = totalBytes <= usable;
  return {
    totalBytes, fits,
    headline: packs.length === 0
      ? 'Pick packs for the stick.'
      : `${packs.length} pack(s), ${packSize(totalBytes)} total — ` +
        (fits ? `fits a ${stickGb} GB stick (about ${packSize(usable - totalBytes)} to spare).`
              : `does NOT fit a ${stickGb} GB stick; remove ${packSize(totalBytes - usable)} or use a bigger stick.`),
  };
}

// ── Download state (shared by panel + tests) ────────────────────────────────

export type DownloadPhase = 'idle' | 'downloading' | 'paused' | 'verifying' | 'ready' | 'failed';

export interface DownloadState {
  phase: DownloadPhase;
  done: number;
  total: number;
  error?: string;
  sha256?: string;
}

export function downloadReducer(state: DownloadState, ev: {
  phase: string; done?: number; total?: number; error?: string; sha256?: string;
}): DownloadState {
  const total = ev.total ?? state.total;
  switch (ev.phase) {
    case 'downloading': return {phase: 'downloading', done: ev.done ?? state.done, total};
    case 'verifying': return {phase: 'verifying', done: total, total};
    case 'ready': return {phase: 'ready', done: total, total, sha256: ev.sha256};
    case 'cancelled': return {phase: 'paused', done: ev.done ?? state.done, total};
    case 'failed': return {phase: 'failed', done: ev.done ?? state.done, total, error: ev.error ?? 'Download failed.'};
    default: return state;
  }
}

export function downloadHeadline(pack: LibraryPack, s: DownloadState): string {
  const pct = s.total > 0 ? Math.floor((s.done / s.total) * 100) : 0;
  switch (s.phase) {
    case 'downloading': return `Downloading in AnF… ${pct}% (${packSize(s.done)} of ${packSize(s.total)}). Pause keeps what arrived.`;
    case 'verifying': return 'Downloaded. Checking SHA-256 against the publisher hash…';
    case 'ready': return `Ready offline — SHA-256 verified against the publisher hash. ${pack.file}`;
    case 'paused': return `Paused at ${pct}% (${packSize(s.done)} kept). Resume continues where it stopped.`;
    case 'failed': return `${s.error ?? 'Download failed.'} What arrived is kept; tap Resume to continue.`;
    default: return `Not downloaded (${packSize(pack.sizeBytes)}). One tap downloads inside AnF to the folder you choose.`;
  }
}

// ── Receipts / backup verify ────────────────────────────────────────────────

export interface PackReceipt {
  packId: string;
  file: string;
  sizeBytes: number;
  /** Hash AnF computed over the finished file. */
  sha256: string;
  /** Publisher hash it was checked against, when the pack is in the catalogue. */
  publisherSha256?: string;
  verifiedAt: string;
}

export function receiptVerdict(receipt: PackReceipt, recomputedSha256: string): {
  ok: boolean; headline: string;
} {
  const now = recomputedSha256.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(now)) {
    return {ok: false, headline: 'Could not re-hash the file — it may be missing or unreadable. Nothing was changed.'};
  }
  if (now !== receipt.sha256.trim().toLowerCase()) {
    return {ok: false, headline: `Hash mismatch for ${receipt.file}: the copy on this disk differs from the verified download. ` +
      'Do not gift it; download it again (Resume/repair re-checks every byte).'};
  }
  const against = receipt.publisherSha256 && receipt.publisherSha256.toLowerCase() === now
    ? ' and matches the publisher hash' : '';
  return {ok: true, headline: `${receipt.file} re-checked: SHA-256 matches the verified download${against}. Safe to copy or gift.`};
}

// ── Gift USB kit files ──────────────────────────────────────────────────────

export interface KitFiles { manifest: string; readme: string; sha256sums: string; }

export function buildKitFiles(packs: LibraryPack[], madeAt: string): KitFiles {
  const total = packs.reduce((n, p) => n + p.sizeBytes, 0);
  const manifest = JSON.stringify({
    kind: 'anf-offline-library-kit', version: 1, madeAt,
    catalogueCheckedAt: CATALOGUE_CHECKED_AT, totalBytes: total,
    packs: packs.map((p) => ({
      id: p.id, title: p.title, file: p.file, sizeBytes: p.sizeBytes,
      articles: p.articles, sha256: p.sha256, licence: p.licence, built: p.built,
      source: p.url,
    })),
  }, null, 2) + '\n';
  const sha256sums = packs.map((p) => `${p.sha256}  ${p.file}`).join('\n') + '\n';
  const readme = [
    'OFFLINE LIBRARY — read me first',
    '================================',
    '',
    `Made ${madeAt}. ${packs.length} pack(s), ${packSize(total)} total. No internet is needed to read them.`,
    '',
    'WHAT IS ON THIS STICK',
    ...packs.map((p) => `- ${p.title}\n  File: ${p.file} (${packSize(p.sizeBytes)}, ${p.articles.toLocaleString('en-US')} articles/books, pack built ${p.built})\n  Licence: ${p.licence}`),
    '',
    'HOW TO READ (pick your device)',
    '- Android phone/tablet: install the free Kiwix app (from the Play Store or F-Droid, while you have internet once),',
    '  then in Kiwix open Library > the folder/file button and choose the .zim file on this stick.',
    '- Windows/Mac/Linux computer: install free Kiwix Desktop from kiwix.org (once, with internet),',
    '  then File > Open file and choose the .zim file. AnF can also open .zim files directly.',
    '- iPhone/iPad: install the free Kiwix app from the App Store, then add the .zim file from Files.',
    '',
    'USB FORMAT WARNING',
    '- Files over 4 GB cannot live on a FAT32 stick. This stick should be exFAT so every pack fits.',
    '  If a copy stops at 4 GB, the stick is FAT32: copy everything off, format as exFAT, copy back.',
    '',
    'CHECK THE FILES ARE NOT DAMAGED',
    '- SHA256SUMS.txt lists the publisher SHA-256 of every pack.',
    '- Windows PowerShell:  Get-FileHash .\\<file>.zim -Algorithm SHA256',
    '- Mac/Linux terminal:  shasum -a 256 <file>.zim   (or: sha256sum -c SHA256SUMS.txt)',
    '- The printed hash must match SHA256SUMS.txt exactly.',
    '',
    'AIRPLANE PROOF (do this before gifting)',
    '1. Turn on airplane mode / switch Wi-Fi off.',
    '2. Open one pack and read an article or book page.',
    '3. Search inside the pack for a word you know is there.',
    '4. Close and reopen the reader; the pack must still open.',
    'If all four work with no network, the library is truly offline.',
    '',
    'Licences stay with the content: keep this file and each pack\'s own notices when copying.',
    `Catalogue sizes/hashes checked ${CATALOGUE_CHECKED_AT} against ${CATALOGUE_SOURCE}.`,
    '',
  ].join('\n');
  return {manifest, readme, sha256sums};
}

// ── Airplane-proof checklist (persisted) ────────────────────────────────────

export const AIRPLANE_STEPS = [
  {id: 'downloaded', label: 'Pack downloaded in AnF and SHA-256 verified (Ready shown)'},
  {id: 'hash', label: 'Backup verify re-checked the hash on the copy that will travel'},
  {id: 'airplane', label: 'Airplane mode on / Wi-Fi off'},
  {id: 'read', label: 'Opened a pack and read an article or book page with no network'},
  {id: 'search', label: 'Searched inside a pack and found a known word'},
  {id: 'reopen', label: 'Closed and reopened the reader; pack still opens offline'},
] as const;

export type AirplaneStepId = typeof AIRPLANE_STEPS[number]['id'];
export type AirplaneChecks = Partial<Record<AirplaneStepId, boolean>>;

export function airplaneVerdict(checks: AirplaneChecks): {done: number; total: number; headline: string} {
  const done = AIRPLANE_STEPS.filter((s) => checks[s.id]).length;
  const total = AIRPLANE_STEPS.length;
  return {
    done, total,
    headline: done === total
      ? 'Airplane proof complete: this library reads with no network. Safe to gift.'
      : `Airplane proof ${done}/${total} — finish the unchecked steps before gifting.`,
  };
}

const CHECKS_KEY = 'anf.offlineLibrary.airplaneChecks.v1';

export function loadAirplaneChecks(store: Pick<Storage, 'getItem'>): AirplaneChecks {
  try {
    const raw = store.getItem(CHECKS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: AirplaneChecks = {};
    for (const s of AIRPLANE_STEPS) if (parsed[s.id] === true) out[s.id] = true;
    return out;
  } catch { return {}; }
}

export function saveAirplaneChecks(store: Pick<Storage, 'setItem'>, checks: AirplaneChecks): void {
  store.setItem(CHECKS_KEY, JSON.stringify(checks));
}
