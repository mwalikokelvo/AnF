import {h} from '../views/dom';
import {Bridge, IS_TAURI} from '../core/bridge';
import {
  addWatchItem, archiveSearchApiUrl, auditSubscriptions, cleanTitle, clearWatchLink,
  cycleWatchStatus, filterWatchlist, loadOwned, loadSubscriptions, loadWatchlist,
  matchOwned, parseArchiveHits, removeWatchItem, routesFor, saveOwned, saveSubscriptions, saveWatchlist,
  setWatchBasis, setWatchStatus, validateWhereToWatch, watchKey, watchlistCounts,
  type Subscription, type WatchBasis, type WatchItem, type WatchKind,
} from '../../../shared/domain/legal-watch';
import {onlineGet} from './jarvis/voice/anf-online';

// Legal Watch Shelf: type a title, get ranked legal routes (free with
// ads, library card, public domain, official paid) and open the
// official site. Plus a subscription audit and a local watchlist.
// Functioning honesty: deep-search buttons open that provider's own
// search; home-page buttons are labelled manual search (AnF cannot see
// those catalogues); the Archive check really queries archive.org;
// owned/watchlist/audit data never leaves this device.
export function createLegalWatchPanel() {
  let loadError = '';
  let items: WatchItem[] = [];
  try { items = loadWatchlist(localStorage); }
  catch { items = []; loadError = 'Saved watchlist could not be read on this device; showing an empty list. Nothing was overwritten.'; }
  let subs: Subscription[] = [];
  try { subs = loadSubscriptions(localStorage); } catch { subs = []; }
  let owned: string[] = [];
  try { owned = loadOwned(localStorage); } catch { owned = []; }
  const status = h('p', {class: 'hint', role: 'status',
    text: 'Free means your own shelf, ads, an antenna, a library card, or public domain — never an unofficial site. Catalogues rotate by licence and region; no legal free service guarantees a specific current title, and the official title page is the final check.'});
  const routes = h('div', {});
  const listBox = h('div', {});
  const auditBox = h('p', {class: 'hint', role: 'status'});
  const ownedBox = h('div', {});
  const subsBox = h('div', {});
  const archiveBox = h('div', {});

  const titleInput = h('input', {'aria-label': 'Movie, show or anime title',
    placeholder: 'Title you want to watch', maxlength: 160, style: 'flex:1'});
  const kindSelect = h('select', {'aria-label': 'Kind'},
    h('option', {value: 'movie', text: 'Movie'}),
    h('option', {value: 'tv', text: 'TV show'}),
    h('option', {value: 'anime', text: 'Anime'}));
  const basisSelect = h('select', {'aria-label': 'Watchlist basis'},
    h('option', {value: 'undecided', text: 'Basis: not decided'}),
    h('option', {value: 'own', text: 'Basis: I own it'}),
    h('option', {value: 'licensed', text: 'Basis: licensed route'}));
  const linkInput = h('input', {'aria-label': 'Where-to-watch link (official site only)',
    placeholder: 'Paste where-to-watch link from the official title page (optional)',
    maxlength: 500, style: 'flex:1;min-width:220px'});
  const filterSelect = h('select', {'aria-label': 'Watchlist filter'},
    h('option', {value: 'all', text: 'Show: all'}),
    h('option', {value: 'own', text: 'Show: I own it'}),
    h('option', {value: 'licensed', text: 'Show: licensed route'}),
    h('option', {value: 'undecided', text: 'Show: not decided'}));
  const countsBox = h('p', {class: 'hint', role: 'status'});

  const persist = (): boolean => {
    try { saveWatchlist(localStorage, items); return true; }
    catch {
      status.textContent = 'Could not save the watchlist on this device — the change was not kept.';
      return false;
    }
  };

  // Row actions address rows by watchKey (title+kind), never object
  // identity: filtered lists hold copies. On a storage failure the
  // previous list is restored so the UI never claims a saved change
  // that did not happen.
  const applyItems = (next: WatchItem[], changed: boolean,
      successMessage?: string): boolean => {
    if (!changed) { renderList(); return false; }
    const previous = items;
    items = next;
    if (!persist()) { items = previous; renderList(); return false; }
    if (successMessage) status.textContent = successMessage;
    renderList();
    return true;
  };

  // Keep the owned shelf in step with a title's basis: own adds it,
  // any other basis removes it. Returns false (and says so) when the
  // shelf could not be saved; the watchlist change itself stands.
  const syncOwnedShelf = (title: string, basis: WatchBasis): boolean => {
    const next = basis === 'own'
      ? (matchOwned(title, owned) ? owned : [...owned, title])
      : owned.filter((t) => t.toLowerCase() !== cleanTitle(title).toLowerCase());
    if (next === owned || next.length === owned.length && basis === 'own') return true;
    const previous = owned;
    owned = next;
    try { saveOwned(localStorage, owned); owned = loadOwned(localStorage); }
    catch {
      owned = previous;
      status.textContent = 'Watchlist saved, but the owned shelf could not be saved on this device.';
      renderOwned(); renderRoutes();
      return false;
    }
    renderOwned(); renderRoutes();
    return true;
  };

  function renderRoutes() {
    const title = cleanTitle(titleInput.value);
    const kind = kindSelect.value as WatchKind;
    routes.replaceChildren();
    for (const r of routesFor(title, kind, owned)) {
      const open = h('button', {type: 'button',
        text: r.url ? (r.deepSearch && title ? `Search ${r.name}` : `Open ${r.name} (manual search)`) : 'How this works',
        onclick: () => {
          status.textContent = r.step + '. ' + r.cost + '. Offline: ' + r.offline + '.';
          if (title && !r.deepSearch && r.url) {
            // Report the copy result truthfully; never claim a copy
            // that did not happen.
            const done = (ok: boolean) => {
              status.textContent += ok
                ? ` Title copied — paste it in ${r.name} search.`
                : ` Copy failed on this device — type “${title}” in ${r.name} search yourself.`;
            };
            if (navigator.clipboard?.writeText) {
              navigator.clipboard.writeText(title).then(() => done(true), () => done(false));
            } else done(false);
          }
          if (!r.url) return;
          // Android mounts this dashboard without Tauri: open directly.
          if (IS_TAURI) void Bridge.openUrl(r.url);
          else window.open(r.url, '_blank', 'noopener');
        }});
      routes.append(h('div', {class: 'row'},
        h('span', {style:'flex:1;min-width:220px', text: `${r.name} — ${r.cost}. Offline: ${r.offline}. ${r.step}.`}), open));
    }
  }

  const basisLabel = (b: WatchBasis) =>
    b === 'own' ? 'I own it' : b === 'licensed' ? 'licensed route' : 'basis not decided';

  function renderList() {
    listBox.replaceChildren();
    const c = watchlistCounts(items);
    countsBox.textContent = c.total
      ? `${c.total} on the watchlist: ${c.own} owned, ${c.licensed} licensed route, ` +
        `${c.undecided} not decided, ${c.withLink} with an official where-to-watch link. ` +
        'Links are only kept for the exact official service hosts listed above; anything else is refused, never stored.'
      : 'Watchlist is empty. Add a title above; mark whether you own it or watch it by a licensed route, and paste the official title-page link if you have one.';
    const shown = filterWatchlist(items,
      {basis: filterSelect.value as WatchBasis | 'all'});
    if (items.length && !shown.length) {
      listBox.append(h('p', {class: 'hint', text: 'Nothing on the watchlist matches that filter.'}));
      return;
    }
    for (const item of shown) {
      const key = watchKey(item);
      const done = h('input', {type: 'checkbox', 'aria-label': `Watched ${item.title}`});
      done.checked = item.done;
      done.addEventListener('change', () => {
        const r = setWatchStatus(items, key, done.checked ? 'done' : 'want');
        applyItems(r.items, r.changed);
      });
      const cycle = h('button', {type: 'button', text: item.status,
        'aria-label': `Status of ${item.title}: ${item.status}. Tap to advance`,
        onclick: () => {
          const r = cycleWatchStatus(items, key);
          applyItems(r.items, r.changed);
        }});
      const use = h('button', {type: 'button', text: 'Find legal routes',
        onclick: () => {
          titleInput.value = item.title; kindSelect.value = item.kind; renderRoutes();
        }});
      const remove = h('button', {type: 'button', text: 'Remove',
        'aria-label': `Remove ${item.title} from watchlist`,
        onclick: () => {
          const r = removeWatchItem(items, key);
          applyItems(r.items, r.changed,
            `Removed “${item.title}” from the watchlist.`);
        }});
      const rowBasis = h('select', {'aria-label': `Basis for ${item.title}`},
        h('option', {value: 'undecided', text: 'Basis: not decided'}),
        h('option', {value: 'own', text: 'Basis: I own it'}),
        h('option', {value: 'licensed', text: 'Basis: licensed route'}));
      rowBasis.value = item.basis;
      rowBasis.addEventListener('change', () => {
        const basis = rowBasis.value as WatchBasis;
        const r = setWatchBasis(items, key, basis);
        if (applyItems(r.items, r.changed,
            `“${item.title}” basis set to ${basisLabel(basis)}.`))
          syncOwnedShelf(item.title, basis);
      });
      const verdict = item.link ? validateWhereToWatch(item.link) : null;
      const row = h('div', {class: 'row'}, done,
        h('span', {style: 'flex:1;min-width:160px',
          text: `${item.title} (${item.kind}) — ${basisLabel(item.basis)}` +
            (verdict?.ugc
              ? ' — link host carries user uploads; check it is the rights holder'
              : '')}), rowBasis, cycle, use);
      if (item.link && verdict) {
        row.append(h('button', {type: 'button',
          text: `Open where to watch (${verdict.providerName})`,
          'aria-label': `Open where to watch ${item.title} on ${verdict.providerName}`,
          onclick: () => {
            status.textContent = `Opening your pasted ${verdict.providerName} link for “${item.title}”. ` +
              'Availability there is that service\'s word, not checked by this app.' +
              (verdict.ugc
                ? ' That host also carries user uploads — the host alone does not prove this upload is licensed.'
                : '');
            if (IS_TAURI) void Bridge.openUrl(item.link);
            else window.open(item.link, '_blank', 'noopener');
          }}),
        h('button', {type: 'button', text: 'Clear link',
          'aria-label': `Clear where-to-watch link for ${item.title}`,
          onclick: () => {
            const r = clearWatchLink(items, key);
            applyItems(r.items, r.changed,
              `Cleared the where-to-watch link for “${item.title}”.`);
          }}));
      }
      row.append(remove);
      listBox.append(row);
    }
  }
  filterSelect.addEventListener('change', renderList);

  const findBtn = h('button', {type: 'button', text: 'Find legal routes',
    onclick: renderRoutes});
  const addBtn = h('button', {type: 'button', text: 'Add to watchlist',
    onclick: () => {
      const result = addWatchItem(items, {
        title: titleInput.value,
        kind: kindSelect.value as WatchKind,
        basis: basisSelect.value as WatchBasis,
        link: linkInput.value,
      });
      if (!result.added && !result.updated) {
        // Refused (bad link host, full list, no title): nothing
        // saved, inputs kept so the user can fix the problem.
        status.textContent = result.reason;
        return;
      }
      const previous = items;
      items = result.items;
      if (!persist()) {
        // Storage failed: restore, keep inputs, claim nothing.
        items = previous;
        renderList();
        return;
      }
      items = loadWatchlist(localStorage);
      linkInput.value = '';
      status.textContent = result.reason;
      renderList(); renderRoutes();
      // Owned shelf follows the basis both ways (own adds, other
      // bases remove), so route search never claims ownership the
      // watchlist no longer asserts.
      syncOwnedShelf(cleanTitle(titleInput.value),
        basisSelect.value as WatchBasis);
    }});
  titleInput.addEventListener('keydown', (e) => {
    if ((e as KeyboardEvent).key === 'Enter') renderRoutes();
  });
  kindSelect.addEventListener('change', renderRoutes);

  // Archive availability: the one provider with a public search API.
  const archiveBtn = h('button', {type: 'button', text: 'Check Internet Archive now',
    onclick: () => {
      const title = cleanTitle(titleInput.value);
      if (!title) { status.textContent = 'Type a title first.'; return; }
      archiveBox.replaceChildren(h('p', {class: 'hint', text: `Checking archive.org for “${title}”…`}));
      onlineGet(archiveSearchApiUrl(title), 'Internet Archive')
        .then(async (res) => {
          if (!res.ok) throw new Error(String(res.status));
          const hits = parseArchiveHits(await res.json());
          archiveBox.replaceChildren();
          if (!hits.length) {
            archiveBox.append(h('p', {class: 'hint',
              text: `Archive check done: no movie item titled “${title}” found there. That is a real result, not a guess.`}));
            return;
          }
          archiveBox.append(h('p', {class: 'hint',
            text: `Archive check done: ${hits.length} item(s) found. A hit does not prove public domain — open the item and check its licence before keeping a copy:`}));
          for (const hit of hits) {
            archiveBox.append(h('div', {class: 'row'},
              h('span', {style: 'flex:1;min-width:200px', text: hit.title}),
              h('button', {type: 'button', text: 'Open item + licence',
                onclick: () => {
                  if (IS_TAURI) void Bridge.openUrl(hit.url);
                  else window.open(hit.url, '_blank', 'noopener');
                }})));
          }
        })
        .catch(() => {
          archiveBox.replaceChildren(h('p', {class: 'hint',
            text: 'Archive check could not run (offline or blocked). No result claimed — use the Archive route button above instead.'}));
        });
    }});

  // Owned shelf: titles already owned, matched exactly against routes.
  const renderOwned = () => {
    ownedBox.replaceChildren();
    if (!owned.length) {
      ownedBox.append(h('p', {class: 'hint',
        text: 'Shelf list empty. Add titles you own (discs, bought downloads, your files); route search then tells you plainly when you already own a title.'}));
      return;
    }
    for (const t of owned) {
      ownedBox.append(h('div', {class: 'row'},
        h('span', {style: 'flex:1;min-width:160px', text: t}),
        h('button', {type: 'button', text: 'Remove', 'aria-label': `Remove ${t} from shelf`,
          onclick: () => {
            const previous = owned;
            owned = owned.filter((x) => x !== t);
            try { saveOwned(localStorage, owned); }
            catch {
              owned = previous;
              status.textContent = 'Could not save the shelf list on this device — the title was not removed.';
            }
            renderOwned(); renderRoutes();
          }})));
    }
  };
  const ownedBtn = h('button', {type: 'button', text: 'I own this title',
    onclick: () => {
      const title = cleanTitle(titleInput.value);
      if (!title) { status.textContent = 'Type a title first.'; return; }
      if (matchOwned(title, owned)) { status.textContent = `“${title}” is already on your shelf list.`; return; }
      const previous = owned;
      owned = [...owned, title];
      try { saveOwned(localStorage, owned); owned = loadOwned(localStorage); }
      catch {
        owned = previous;
        status.textContent = 'Could not save the shelf list on this device — the title was not added.';
        return;
      }
      status.textContent = `Added “${title}” to your shelf list (this device only).`;
      renderOwned(); renderRoutes();
    }});

  // Subscription audit: what idle subscriptions cost per year.
  const subName = h('input', {'aria-label': 'Subscription name', placeholder: 'e.g. Netflix', maxlength: 80});
  const subCost = h('input', {'aria-label': 'Monthly cost', type: 'number', min: 0, step: '0.01', placeholder: '$/month'});
  const subUsed = h('input', {type: 'checkbox', 'aria-label': 'Used this month'});
  const persistSubs = () => {
    try { saveSubscriptions(localStorage, subs); }
    catch { status.textContent = 'Could not save subscriptions on this device.'; }
  };
  const renderAudit = () => {
    subsBox.replaceChildren();
    for (const sub of subs) {
      const used = h('input', {type: 'checkbox', 'aria-label': `${sub.name} used this month`});
      used.checked = sub.usedThisMonth;
      used.addEventListener('change', () => {
        sub.usedThisMonth = used.checked; persistSubs(); renderAudit();
      });
      subsBox.append(h('div', {class: 'row'},
        h('span', {style: 'flex:1;min-width:160px', text: `${sub.name} — $${sub.monthly.toFixed(2)}/month`}),
        h('label', {}, used, ' Used'),
        h('button', {type: 'button', text: 'Remove', 'aria-label': `Remove ${sub.name}`,
          onclick: () => { subs = subs.filter((x) => x !== sub); persistSubs(); renderAudit(); }})));
    }
    const a = auditSubscriptions(subs);
    auditBox.textContent = a.count
      ? `${a.count} subscription(s): $${a.monthlyTotal.toFixed(2)}/month ` +
        `($${a.yearlyTotal.toFixed(2)}/year). Not used this month: ` +
        `${a.idle.map((s) => s.name).join(', ') || 'none'} — cancelling those ` +
        `saves $${a.idleYearly.toFixed(2)}/year. Check the free routes above first.`
      : 'Add what you pay for; idle ones show what cancelling saves.';
  };
  const subBtn = h('button', {type: 'button', text: 'Add subscription',
    onclick: () => {
      const name = cleanTitle(subName.value);
      if (!name) return;
      if (subs.some((x) => x.name.toLowerCase() === name.toLowerCase())) {
        status.textContent = `${name} is already in the audit — toggle Used or remove it below.`;
        return;
      }
      subs.push({name, monthly: Number(subCost.value) || 0, usedThisMonth: subUsed.checked});
      persistSubs();
      subName.value = ''; subCost.value = ''; subUsed.checked = false;
      renderAudit();
    }});

  renderRoutes(); renderList(); renderAudit(); renderOwned();
  if (loadError) status.textContent = loadError;
  return h('details', {class: 'legal-watch-panel', open: true},
    h('summary', {text: 'LEGAL WATCH SHELF — watch free, the legal way'}),
    status,
    h('div', {class: 'row'}, titleInput, kindSelect, findBtn, ownedBtn, archiveBtn),
    h('div', {class: 'row'}, basisSelect, linkInput, addBtn),
    archiveBox,
    routes,
    h('h4', {text: 'My shelf — titles I already own (this device only)'}),
    ownedBox,
    h('h4', {text: 'My watchlist — owned / licensed entries (this device only)'}),
    countsBox,
    h('div', {class: 'row'}, filterSelect),
    listBox,
    h('h4', {text: 'Subscription audit'}),
    h('div', {class: 'row'}, subName, subCost,
      h('label', {}, subUsed, ' Used this month'), subBtn),
    subsBox,
    auditBox);
}
