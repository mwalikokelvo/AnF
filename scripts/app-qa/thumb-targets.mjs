// Thumb test, every entry surface: every visible tappable must offer a hit
// area of at least 48x48 CSS px (Material 48dp; Apple HIG floor is 44pt,
// WCAG 2.2 AA floor is 24px — 48 is the house target, 44 the labelled
// absolute floor). The visual glyph may stay small; padding / min-size /
// a transparent ::before overlay grows the hit area. Expanded hit areas
// must not overlap a neighbouring tappable (the top one would steal taps).
// Exempt, labelled: inline links inside a sentence (WCAG 2.5.8 inline
// exception), and elements carrying data-thumb-floor="44" with a reason in
// data-thumb-reason (checked >=44, reported, never silently passed).
// A checkbox/radio counts with the label wrapped around it; a range counts
// by its full input box (the track row is the drag target).
// Browser fixture only, not the installed app. Run `npm run build` in
// windows/ first. Env: SHOT_DIR=<dir> saves desktop+mobile screenshots.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { start, go, seedTracks } from './fixture.mjs';

const AUDIT = () => {
  const sel = (el) => {
    const p = [];
    while (el && el.nodeType === 1 && p.length < 3) {
      let s = el.tagName.toLowerCase();
      if (el.id) s += '#' + el.id;
      else if (el.classList.length) s += '.' + [...el.classList].slice(0, 2).join('.');
      p.unshift(s); el = el.parentElement;
    }
    return p.join('>');
  };
  const shown = (el) => {
    if (!el.getClientRects().length) return false;
    for (let e = el; e; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.display === 'none' || s.visibility === 'hidden' || e.hidden || s.opacity === '0' || s.pointerEvents === 'none') return false;
      if (e.tagName === 'DETAILS' && !e.open && !el.closest('summary')) return false;
    }
    const d = el.closest('dialog');
    return !d || d.open;
  };
  // Hit rect: border box, grown by an absolutely-positioned ::before/::after
  // overlay when one is larger (the small-glyph/big-target pattern).
  const hitRect = (el) => {
    let r = el.getBoundingClientRect();
    if ((el.type === 'checkbox' || el.type === 'radio') && el.closest('label')) r = el.closest('label').getBoundingClientRect();
    let { left, top, right, bottom } = r;
    for (const pseudo of ['::before', '::after']) {
      const s = getComputedStyle(el, pseudo);
      if (!s || s.content === 'none' || s.position !== 'absolute') continue;
      const w = parseFloat(s.width), h = parseFloat(s.height);
      if (!(w > 0 && h > 0)) continue;
      // Overlay is centred on the box in our pattern (inset:50% + translate,
      // or negative insets); approximate its extent as centred on the box.
      const cx = (left + right) / 2, cy = (top + bottom) / 2;
      left = Math.min(left, cx - w / 2); right = Math.max(right, cx + w / 2);
      top = Math.min(top, cy - h / 2); bottom = Math.max(bottom, cy + h / 2);
    }
    return { left, top, right, bottom, width: right - left, height: bottom - top };
  };
  const els = [...document.querySelectorAll(
    'button,a[href],input:not([type=hidden]),select,textarea,summary,' +
    '[role=button],[role=tab],[role=switch],[role=checkbox],[role=radio],[role=slider],[role=menuitem],[role=option],[onclick],[tabindex]:not([tabindex="-1"])'
  )].filter(shown);
  // Clickable non-controls: cursor:pointer/grab leaves with no tappable
  // descendant (cards, rows, the float pill). Containers are not targets.
  for (const el of document.querySelectorAll('div,span,li,article,section')) {
    if (els.includes(el) || !shown(el)) continue;
    const c = getComputedStyle(el).cursor;
    if (c !== 'pointer' && c !== 'grab') continue;
    // Inside a real control, or inheriting the cursor from a parent that
    // is the actual target: not a separate tappable.
    if (el.closest('button,a[href],label,summary,[role=button]')) continue;
    if (el.parentElement && getComputedStyle(el.parentElement).cursor === c) continue;
    if (el.querySelector('button,a[href],input,select,textarea,summary,[role=button]')) continue;
    els.push(el);
  }
  const items = [], bad = [], floored = [];
  let inlineExempt = 0;
  for (const el of els) {
    if (el.tagName === 'A' && getComputedStyle(el).display === 'inline') { inlineExempt += 1; continue; }
    const r = hitRect(el);
    const label = `${sel(el)} "${(el.getAttribute('aria-label') || el.innerText || el.value || '').trim().slice(0, 28)}" ${Math.round(r.width)}x${Math.round(r.height)}`;
    items.push({ el, r, label });
    const floor = el.closest('[data-thumb-floor]')?.dataset.thumbFloor;
    if (r.width < 48 - 0.5 || r.height < 48 - 0.5) {
      if (floor === '44' && r.width >= 44 - 0.5 && r.height >= 44 - 0.5) floored.push(label);
      else bad.push((r.width < 44 - 0.5 || r.height < 44 - 0.5 ? 'UNDER-44 ' : 'under-48 ') + label);
    }
  }
  // Overlap: expanded hit areas of unrelated tappables must not intersect
  // by more than 2px on both axes (ancestor/descendant pairs are one target).
  const overlaps = [];
  let floatingOverlaps = 0;
  const floating = (el) => { for (let e = el; e; e = e.parentElement) { const p = getComputedStyle(e).position; if (p === 'fixed' || p === 'sticky') return true; } return false; };
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    const a = items[i], b = items[j];
    if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
    if (a.el.closest('label') && a.el.closest('label') === b.el.closest('label')) continue;
    const ox = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
    const oy = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    if (ox > 2 && oy > 2) {
      // Fixed/sticky bars (pinned Save, island notch) intentionally float
      // over scrolled content; count separately, they are not expanded
      // hit areas stealing a neighbour's taps.
      if (floating(a.el) || floating(b.el)) floatingOverlaps += 1;
      else overlaps.push(`${a.label} <> ${b.label} (${Math.round(ox)}x${Math.round(oy)})`);
    }
  }
  return { audited: items.length, inlineExempt, bad, floored, overlaps, floatingOverlaps };
};

const fx = await start();
const shotDir = process.env.SHOT_DIR;
if (shotDir) await mkdir(shotDir, { recursive: true });
const totals = { audited: 0, inlineExempt: 0, under48: 0, under44: 0, floored: 0, overlaps: 0, floatingOverlaps: 0 };
const found = new Set();
try {
  for (const [name, width, height] of [['desktop', 1280, 800], ['mobile', 390, 844]]) {
    const { context, page } = await fx.open({ width, height });
    const measure = async (where) => {
      await page.waitForTimeout(300);
      const res = await page.evaluate(AUDIT);
      totals.audited += res.audited; totals.inlineExempt += res.inlineExempt;
      totals.floored += res.floored.length; totals.overlaps += res.overlaps.length; totals.floatingOverlaps += res.floatingOverlaps;
      console.log(`  ${where} @${name}: audited=${res.audited} bad=${res.bad.length} floored44=${res.floored.length} overlaps=${res.overlaps.length} floatingOverlaps=${res.floatingOverlaps}`);
      for (const b of res.bad) {
        if (b.startsWith('UNDER-44')) totals.under44 += 1; else totals.under48 += 1;
        found.add(`${where} @${name}: ${b}`);
      }
      for (const o of res.overlaps) found.add(`${where} @${name}: OVERLAP ${o}`);
      return res;
    };
    // Workspace: all seven sections.
    await seedTracks(page); await page.reload();
    await page.locator('[data-view="home"]').waitFor({ state: 'attached' });
    for (const view of ['home', 'chat', 'documents', 'writing', 'music', 'audio', 'settings']) {
      await go(page, view);
      await page.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
      await measure(`workspace/${view}`);
    }
    if (shotDir) { await go(page, 'home'); await page.screenshot({ path: path.join(shotDir, `thumb-workspace-${name}.png`) }); }
    // The other entries, details opened so folded panels are measured too.
    for (const entry of ['index', 'settings', 'companion', 'kevo-float']) {
      await page.goto(new URL(`/${entry}.html`, page.url()).href);
      await page.waitForTimeout(600);
      if (entry === 'index') {
        // Island starts hidden behind its 6px wake strip (desktop hover
        // edge, allowlisted in check-thumb-targets): hover, then click to
        // expand so the real controls are measured.
        await page.waitForTimeout(6500); // greeting -> compact pill
        await page.mouse.move(width / 2, 24);
        await page.waitForTimeout(600);
        await page.mouse.click(width / 2, 24);
        await page.waitForTimeout(1600);
      }
      await page.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
      await measure(entry);
      if (shotDir) await page.screenshot({ path: path.join(shotDir, `thumb-${entry}-${name}.png`) });
    }
    await context.close();
  }
  console.log(`thumb-targets: audited=${totals.audited} inline-exempt=${totals.inlineExempt} under48=${totals.under48} under44=${totals.under44} floored44=${totals.floored} overlaps=${totals.overlaps} floatingOverlaps=${totals.floatingOverlaps}`);
  if (process.env.THUMB_REPORT) await writeFile(process.env.THUMB_REPORT, [...found].sort().join('\n') + '\n');
  for (const line of [...found].slice(0, 40)) console.log('  ' + line);
  assert.equal(found.size, 0, 'tappables under the 48px thumb target (44 labelled floor) or overlapping hit areas');
  // Island greeting sounds live in the macOS tree, absent in this fixture.
  assert.deepEqual(fx.problems.filter((p) => !p.includes('/sounds/') && !p.includes('Failed to load resource')), []);
  console.log('PASS: every visible tappable on island/workspace/settings/companion/float offers >=48x48 (or labelled 44 floor), no hit-area overlaps. Browser fixture, not the installed app.');
} finally { await fx.close(); }
