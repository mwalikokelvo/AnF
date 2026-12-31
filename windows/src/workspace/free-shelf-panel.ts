import {h} from '../views/dom';
import {
  BOOKMARKS_LABEL, FREE_SHELF, FREE_SHELF_DISCLAIMER,
  SHELF_CATEGORIES, SHELF_COSTS, SHELF_LICENCES,
  classifyLinkStatus, exportBookmarks, importBookmarks, isStale,
  linkCheckBlocked,
  linkStatusLabel, makeBookmark, paginateShelf, searchShelf,
} from '../../../shared/domain/free-shelf';
import type {
  LinkStatus, ShelfBookmark, ShelfCategory, ShelfCost, ShelfEntry,
  ShelfLicence, ShelfSort,
} from '../../../shared/domain/free-shelf';

// Free Shelf panel. Functioning: search + category/licence/cost
// filters + sort over the shipped legit-only catalogue, detail line
// per entry, open official site (labelled leaves app), honest
// dead-link check (reachable / unreachable / unknown / unknown-CORS,
// never fake green), stale flag after 45 days, and personal
// bookmarks (add/import/export/delete) stored locally only and
// labelled not shipped, not vetted. No fake in-app download: where
// the licence allows downloading, the file is fetched on the
// official site, and the button says so.
const STORE_KEY = 'anf.free-shelf.bookmarks.v1';

function loadBookmarks(): ShelfBookmark[] {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return [];
    return importBookmarks(raw).bookmarks;
  } catch {
    return [];
  }
}

export function createFreeShelfPanel() {
  const today = new Date().toISOString().slice(0, 10);
  let bookmarks = loadBookmarks();
  let page = 1;
  const linkResults = new Map<string, LinkStatus>();
  const status = h('p', {class: 'hint', 'aria-live': 'polite'});
  const list = h('div', {'aria-label': 'Free Shelf results'});
  const detail = h('p', {class: 'hint', 'aria-live': 'polite'});
  const bmList = h('div', {'aria-label': 'Your bookmarks'});

  const btn = (text: string, fn: () => void) => {
    const b = h('button', {type: 'button', text,
      style: 'min-height:44px;padding:8px 14px;margin:4px 4px 4px 0'});
    b.addEventListener('click', fn);
    return b;
  };
  const select = (label: string, values: string[]) => {
    const s = h('select', {'aria-label': label, style: 'min-height:44px'});
    s.append(h('option', {value: 'all', text: `${label}: all`}));
    for (const v of values) s.append(h('option', {value: v, text: v}));
    s.addEventListener('change', () => { page = 1; render(); });
    return s;
  };

  const search = h('input', {type: 'search', 'aria-label': 'Search shelf',
    placeholder: 'Search name, blurb, category…',
    style: 'min-height:44px;width:100%;box-sizing:border-box'});
  // Debounced: typing re-renders once, not per keystroke, and the
  // render itself is one 50-row page slice of the catalogue.
  let debounce: ReturnType<typeof setTimeout> | undefined;
  search.addEventListener('input', () => {
    clearTimeout(debounce);
    debounce = setTimeout(() => { page = 1; render(); }, 200);
  });
  const catSel = select('Category', SHELF_CATEGORIES);
  const licSel = select('Licence', SHELF_LICENCES);
  const costSel = select('Cost', SHELF_COSTS);
  const sortSel = h('select', {'aria-label': 'Sort',
    style: 'min-height:44px'});
  sortSel.append(
    h('option', {value: 'name', text: 'Sort: name'}),
    h('option', {value: 'category', text: 'Sort: category'}),
    h('option', {value: 'checked-newest',
      text: 'Sort: recently checked'}));
  sortSel.addEventListener('change', () => { page = 1; render(); });

  async function checkLink(e: ShelfEntry): Promise<LinkStatus> {
    try {
      const r = await fetch(e.url, {method: 'HEAD', mode: 'cors',
        signal: AbortSignal.timeout(8000)});
      return classifyLinkStatus({status: r.status});
    } catch {
      try {
        await fetch(e.url, {method: 'HEAD', mode: 'no-cors',
          signal: AbortSignal.timeout(8000)});
        return classifyLinkStatus({opaque: true});
      } catch {
        return classifyLinkStatus({networkError: true});
      }
    }
  }

  function entryRow(e: ShelfEntry) {
    const stale = isStale(e, today);
    const open = h('a', {href: e.url, target: '_blank',
      rel: 'noopener noreferrer',
      text: 'Open official site (leaves app)'});
    const check = btn('Check link', () => {
      if (linkCheckBlocked(e.url)) {
        status.textContent = `${e.name}: unknown — the app cannot ` +
          'probe this host (CSP closed by design); open the ' +
          'official site to see it.';
        return;
      }
      status.textContent = `Checking ${e.name}…`;
      void checkLink(e).then((s) => {
        status.textContent =
          `${e.name}: ${linkStatusLabel(s)} (checked ${today}).`;
      });
    });
    const show = btn('Detail', () => {
      detail.textContent =
        `${e.name} — ${e.blurb} Category ${e.category}, licence ` +
        `${e.licence}, cost ${e.cost}` +
        (e.cost === 'check'
          ? ', licence/cost not verified — check on the site. '
          : `${e.accountNeeded ? ', account needed' : ', no account'}. `) +
        (e.downloadAllowed
          ? 'Licence allows downloads; get the file on the official ' +
            'site (no in-app copy is bundled). '
          : 'No download offered here; use it on the official site. ') +
        `Link last checked ${e.checked}` +
        `${stale ? ' — stale, recheck advised' : ''}. ${e.url}`;
    });
    return h('div', {class: 'free-shelf-entry',
      style: 'padding:8px 0;border-bottom:1px solid ' +
        'var(--border,#4443)'},
      h('strong', {text: e.name}),
      h('span', {text: ` · ${e.category} · ${e.licence} · ${e.cost}` +
        `${e.accountNeeded ? ' · account' : ''}` +
        `${stale ? ' · stale check' : ''}`}),
      h('div', {text: e.blurb +
        (linkResults.has(e.id)
          ? ` Link: ${linkStatusLabel(linkResults.get(e.id)!)}.`
          : '')}),
      h('div', {}, open, show, check));
  }

  function render() {
    const pick = <T extends string>(v: string, all: T[]): T | 'all' =>
      (all as string[]).includes(v) ? v as T : 'all';
    const rows = searchShelf({
      text: search.value,
      category: pick<ShelfCategory>(catSel.value, SHELF_CATEGORIES),
      licence: pick<ShelfLicence>(licSel.value, SHELF_LICENCES),
      cost: pick<ShelfCost>(costSel.value, SHELF_COSTS),
      sort: pick<ShelfSort>(sortSel.value,
        ['name', 'category', 'checked-newest']) === 'all'
        ? 'name' : sortSel.value as ShelfSort,
    });
    const pg = paginateShelf(rows, page);
    page = pg.page;
    const pager = () => {
      const prev = btn('Previous page', () => { page--; render(); });
      prev.disabled = pg.page <= 1;
      const next = btn('Next page', () => { page++; render(); });
      next.disabled = pg.page >= pg.pages;
      return h('div', {}, prev,
        h('span', {text: `Page ${pg.page} of ${pg.pages} `}), next);
    };
    // Dead-link check is page-scoped: only the visible 50 rows are
    // probed (5 at a time), never the whole catalogue at once.
    const checkPage = btn(
      `Check links on this page (${pg.slice.length})`, () => {
        status.textContent = 'Checking this page\'s links…';
        void (async () => {
          const queue = [...pg.slice];
          const worker = async () => {
            for (let e = queue.shift(); e; e = queue.shift())
              linkResults.set(e.id, linkCheckBlocked(e.url)
                ? 'unknown' : await checkLink(e));
          };
          await Promise.all([worker(), worker(), worker(),
            worker(), worker()]);
          const counts = new Map<LinkStatus, number>();
          for (const e of pg.slice) {
            const r = linkResults.get(e.id)!;
            counts.set(r, (counts.get(r) ?? 0) + 1);
          }
          status.textContent = 'Page link check: ' +
            [...counts].map(([k, v]) => `${v} ${k}`).join(', ') +
            ` (checked ${today}). Unknown is not dead — bot walls ` +
            'and CORS hide the real status.';
          render();
        })();
      });
    list.replaceChildren(
      h('p', {class: 'hint',
        text: `${rows.length} of ${FREE_SHELF.length} legit free ` +
          `resources · page ${pg.page} of ${pg.pages} · ` +
          `showing ${pg.slice.length}.`}),
      pager(), h('div', {}, checkPage),
      ...pg.slice.map(entryRow),
      pager());
  }

  function saveBookmarks(note: string) {
    try {
      localStorage.setItem(STORE_KEY, exportBookmarks(bookmarks));
      status.textContent = note;
    } catch {
      status.textContent =
        'Could not save bookmarks on this device; nothing stored.';
    }
    renderBookmarks();
  }

  function renderBookmarks() {
    bmList.replaceChildren(
      h('p', {class: 'hint',
        text: `${BOOKMARKS_LABEL} ${bookmarks.length} saved.`}),
      ...bookmarks.map((b) => h('div', {},
        h('a', {href: b.url, target: '_blank',
          rel: 'noopener noreferrer',
          text: `${b.name} (leaves app)`}),
        btn('Delete', () => {
          bookmarks = bookmarks.filter((x) => x.id !== b.id);
          saveBookmarks(`Deleted ${b.name}.`);
        }))));
  }

  const bmName = h('input', {type: 'text', 'aria-label': 'Bookmark name',
    placeholder: 'Name (optional)', style: 'min-height:44px'});
  const bmUrl = h('input', {type: 'url', 'aria-label': 'Bookmark URL',
    placeholder: 'https://…', style: 'min-height:44px'});
  const addBm = btn('Add my link', () => {
    const made = makeBookmark(bmName.value, bmUrl.value, today, bookmarks);
    if (!made.bookmark) {
      status.textContent = made.error ?? 'Could not add that link.';
      return;
    }
    bookmarks = [...bookmarks, made.bookmark];
    bmName.value = '';
    bmUrl.value = '';
    saveBookmarks(`Saved ${made.bookmark.name} locally.`);
  });
  const exportBm = btn('Export my links (JSON)', () => {
    const url = URL.createObjectURL(new Blob(
      [exportBookmarks(bookmarks)], {type: 'application/json'}));
    const a = h('a', {href: url, download: 'free-shelf-my-links.json'});
    document.body.append(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });
  const importFile = h('input', {type: 'file', accept: '.json',
    'aria-label': 'Import my links JSON'});
  importFile.addEventListener('change', () => {
    const f = importFile.files?.[0];
    if (!f) return;
    void f.text().then((text) => {
      const r = importBookmarks(text, bookmarks);
      if (r.error) {
        status.textContent = r.error;
        return;
      }
      bookmarks = r.bookmarks;
      saveBookmarks(
        `Imported ${r.added} link(s), skipped ${r.skipped} ` +
        'invalid/duplicate.');
    });
  });

  render();
  renderBookmarks();
  return h('section', {class: 'free-shelf-panel'},
    h('h3', {text: 'Free Shelf — legit free resources'}),
    h('p', {class: 'hint', text: FREE_SHELF_DISCLAIMER}),
    search,
    h('div', {}, catSel, licSel, costSel, sortSel),
    status, detail, list,
    h('h4', {text: 'My links'}),
    h('div', {}, bmName, bmUrl, addBm, exportBm),
    h('label', {text: 'Import my links: '}, importFile),
    bmList);
}
