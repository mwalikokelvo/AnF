import {h} from '../views/dom';
import {Bridge, IS_TAURI} from '../core/bridge';
import {
  auditSubscriptions, cleanTitle, loadSubscriptions, loadWatchlist, nextWatchStatus, routesFor,
  saveSubscriptions, saveWatchlist,
  type Subscription, type WatchItem, type WatchKind,
} from '../../../shared/domain/legal-watch';

// Legal Watch Shelf: type a title, get ranked legal routes (free with
// ads, library card, public domain, official paid) and open the
// official site. Plus a subscription audit and a local watchlist.
// Nothing is fetched, synced, or sent anywhere by this panel.
export function createLegalWatchPanel() {
  let items: WatchItem[] = [];
  try { items = loadWatchlist(localStorage); } catch { items = []; }
  let subs: Subscription[] = [];
  try { subs = loadSubscriptions(localStorage); } catch { subs = []; }
  const status = h('p', {class: 'hint', role: 'status',
    text: 'Free means your own shelf, ads, an antenna, a library card, or public domain — never an unofficial site. Catalogues rotate by licence and region; no legal free service guarantees a specific current title, and the official title page is the final check.'});
  const routes = h('div', {});
  const listBox = h('div', {});
  const auditBox = h('p', {class: 'hint', role: 'status'});

  const titleInput = h('input', {'aria-label': 'Movie, show or anime title',
    placeholder: 'Title you want to watch', maxlength: 160, style: 'flex:1'});
  const kindSelect = h('select', {'aria-label': 'Kind'},
    h('option', {value: 'movie', text: 'Movie'}),
    h('option', {value: 'tv', text: 'TV show'}),
    h('option', {value: 'anime', text: 'Anime'}));

  const persist = () => {
    try { saveWatchlist(localStorage, items); }
    catch { status.textContent = 'Could not save the watchlist on this device.'; }
  };

  function renderRoutes() {
    const title = cleanTitle(titleInput.value);
    const kind = kindSelect.value as WatchKind;
    routes.replaceChildren();
    for (const r of routesFor(title, kind)) {
      const open = h('button', {type: 'button', text: r.url ? `Open ${r.name}` : 'How this works',
        onclick: () => {
          if (title && !r.deepSearch) {
            void navigator.clipboard?.writeText(title).catch(() => {});
          }
          status.textContent = r.step + '. ' + r.cost + '. Offline: ' + r.offline + '.';
          if (!r.url) return;
          // Android mounts this dashboard without Tauri: open directly.
          if (IS_TAURI) void Bridge.openUrl(r.url);
          else window.open(r.url, '_blank', 'noopener');
        }});
      routes.append(h('div', {class: 'row'},
        h('span', {style:'flex:1;min-width:220px', text: `${r.name} — ${r.cost}. Offline: ${r.offline}.`}), open));
    }
  }

  function renderList() {
    listBox.replaceChildren();
    if (!items.length) {
      listBox.append(h('p', {class: 'hint', text: 'Watchlist is empty. Add a title above.'}));
      return;
    }
    for (const item of items) {
      const done = h('input', {type: 'checkbox', 'aria-label': `Watched ${item.title}`});
      done.checked = item.done;
      done.addEventListener('change', () => {
        item.done = done.checked; item.status = done.checked ? 'done' : 'want';
        persist(); renderList();
      });
      const cycle = h('button', {type: 'button', text: item.status,
        'aria-label': `Status of ${item.title}: ${item.status}. Tap to advance`,
        onclick: () => {
          item.status = nextWatchStatus(item.status);
          item.done = item.status === 'done'; persist(); renderList();
        }});
      const use = h('button', {type: 'button', text: 'Find legal routes',
        onclick: () => {
          titleInput.value = item.title; kindSelect.value = item.kind; renderRoutes();
        }});
      const remove = h('button', {type: 'button', text: 'Remove',
        onclick: () => { items = items.filter((i) => i !== item); persist(); renderList(); }});
      listBox.append(h('div', {class: 'row'}, done,
        h('span', {style:'flex:1;min-width:160px', text: `${item.title} (${item.kind})`}), cycle, use, remove));
    }
  }

  const findBtn = h('button', {type: 'button', text: 'Find legal routes',
    onclick: renderRoutes});
  const addBtn = h('button', {type: 'button', text: 'Add to watchlist',
    onclick: () => {
      const title = cleanTitle(titleInput.value);
      if (!title) { status.textContent = 'Type a title first.'; return; }
      items = [...items, {title, kind: kindSelect.value as WatchKind, done: false, status: 'want' as const}];
      persist(); items = loadWatchlist(localStorage); renderList(); renderRoutes();
    }});
  titleInput.addEventListener('keydown', (e) => {
    if ((e as KeyboardEvent).key === 'Enter') renderRoutes();
  });
  kindSelect.addEventListener('change', renderRoutes);

  // Subscription audit: what idle subscriptions cost per year.
  const subName = h('input', {'aria-label': 'Subscription name', placeholder: 'e.g. Netflix', maxlength: 80});
  const subCost = h('input', {'aria-label': 'Monthly cost', type: 'number', min: 0, step: '0.01', placeholder: '$/month'});
  const subUsed = h('input', {type: 'checkbox', 'aria-label': 'Used this month'});
  const renderAudit = () => {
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
      subs.push({name, monthly: Number(subCost.value) || 0, usedThisMonth: subUsed.checked});
      try { saveSubscriptions(localStorage, subs); }
      catch { status.textContent = 'Could not save subscriptions on this device.'; }
      subName.value = ''; subCost.value = ''; subUsed.checked = false;
      renderAudit();
    }});

  renderRoutes(); renderList(); renderAudit();
  return h('details', {class: 'legal-watch-panel', open: true},
    h('summary', {text: 'LEGAL WATCH SHELF — watch free, the legal way'}),
    status,
    h('div', {class: 'row'}, titleInput, kindSelect, findBtn, addBtn),
    routes,
    h('h4', {text: 'My watchlist (this device only)'}),
    listBox,
    h('h4', {text: 'Subscription audit'}),
    h('div', {class: 'row'}, subName, subCost,
      h('label', {}, subUsed, ' Used this month'), subBtn),
    auditBox);
}
