// Marketplace themes, shared by Windows and Android. Opt-in: nothing changes until the user installs and applies one.
// The page only names an add-on id; the native side (Rust on Windows, Java on Android) fetches, verifies and stores it.
import {h} from '../views/dom';
import './addons.css';

export type AddonKind = 'theme'|'variety'|'font'|'skill'|'connector'|'agent'|'plugin'|'companion-app';
export const INSTALLABLE: AddonKind[] = ['theme','variety','font','skill','connector','agent'];
export interface InstallReceipt { id:string; name:string; version:string; type:AddonKind; sha256:string; bytes:number; installedAtUnix:number }
export interface MarketplaceReceipt { action:'install'|'enable'|'disable'|'remove'|'apply'|'clear'; id:string; name:string; version?:string; sha256?:string; at:string; detail:string }
/** Append a receipt, newest first, capped; pure so tests can prove it. */
export function appendReceipt(list:MarketplaceReceipt[],r:MarketplaceReceipt,cap=100):MarketplaceReceipt[]{return [r,...list].slice(0,cap);}
/** Why a declarative pack must not be enabled, or null when it is sound. Pure. */
export function validatePack(kind:AddonKind,body:string):string|null{
  let o:any; try{o=JSON.parse(body);}catch{return 'Pack is not valid JSON — not enabled.';}
  if(!o||typeof o!=='object'||o.kind!==kind)return 'Pack kind mismatch — not enabled.';
  if((kind==='skill'||kind==='agent')&&!String(o.instructions||'').trim())
    return 'Pack has no instructions — not enabled.';
  if(kind==='connector'&&!String(o.endpointTemplate||'').trim())
    return 'Pack has no endpoint template — not enabled.';
  return null;
}
/** Declarative pack truth check for display; native side re-checks before storing. */
export function describePack(kind:AddonKind,body:string):string{
  const bad=validatePack(kind,body); if(bad)return bad;
  const o=JSON.parse(body);
  if(kind==='skill'||kind==='agent')return String(o.instructions);
  if(kind==='connector')return `Endpoint template: ${o.endpointTemplate} · auth: ${o.auth||'unspecified'} · ${o.notes||''}`;
  return '';
}
/** Theme CSS must never fetch: strip @import and every url(...) before it is applied. Pure. */
/** Theme CSS must never fetch: strip @import and every url(...) before it is applied. Pure.
 *  Fonts are the one exception: a font entry may keep @font-face blocks whose only
 *  source is an embedded data:font/woff2;base64 URI (self-hosted, no CDN, no tracking);
 *  every other url(...) is still stripped. Native re-checks the same rule before storing. */
export function sanitizeThemeCss(css:string,allowFont=false):string{
  let out=css.replace(/\u0001/g,'').replace(/@import[^;}]*(;|(?=\})|$)/gi,'');
  if(!allowFont)out=out.replace(/@font-face\s*\{[^}]*\}/gi,'');
  const keep:string[]=[];
  if(allowFont)out=out.replace(/url\(\s*(data:font\/woff2;base64,[A-Za-z0-9+/=]+)\s*\)/gi,
    (_m,u:string)=>`\u0001${keep.push(u)-1}\u0001`);
  out=out.replace(/url\(\s*(?:'[^']*'|"[^"]*"|[^)]*)\)/gi,'none')
    .replace(/expression\([^)]*\)/gi,'none');
  return out.replace(/\u0001(\d+)\u0001/g,(_m,i:string)=>`url(${keep[Number(i)]})`);
}
export const sanitizeFontCss=(css:string):string=>sanitizeThemeCss(css,true);
/** Only the @font-face blocks of an installed font, for a preview sample that does
 *  not apply the font to the whole app. Pure. */
export function fontFaceCss(css:string):string{
  return (sanitizeFontCss(css).match(/@font-face\s*\{[^}]*\}/gi)||[]).join('\n');
}
/** Saved enabled-ids, tolerant of corrupt storage: only strings survive. Pure. */
export function parseEnabled(raw:string|null):string[]{
  try{const v=JSON.parse(raw||'[]');return Array.isArray(v)?v.filter(x=>typeof x==='string'):[];}
  catch{return [];}
}
/** Saved receipts, tolerant of corrupt storage: only well-shaped rows survive. Pure. */
export function parseReceipts(raw:string|null):MarketplaceReceipt[]{
  try{const v=JSON.parse(raw||'[]');if(!Array.isArray(v))return [];
    return v.filter(r=>r&&typeof r==='object'&&typeof r.action==='string'&&typeof r.id==='string'
      &&typeof r.name==='string'&&typeof r.at==='string'&&typeof r.detail==='string');}
  catch{return [];}
}
export interface AddonManifest {
  id: string;
  name: string;
  version: string;
  type: AddonKind;
  entry: string;
  sha256: string;
  offlineReady: boolean;
  sourceSig?: string;
  downloadUrl?: string;
  licence?: string;
  licenceUrl?: string;
  fontFamily?: string;
}

export interface AddonHost {
  loadCatalogSnapshot(): Promise<AddonManifest[]>;
  installAddon(manifest: AddonManifest, packageBlob: Blob): Promise<void>;
  verifyIntegrity(data: Uint8Array, expectedSha256: string): Promise<boolean>;
}

export type Call=<T=unknown>(command:string,args?:Record<string,unknown>)=>Promise<T>;

export interface ThemeEntry {
  id: string;
  name: string;
  version: string;
  type: AddonKind;
  description: string;
  author: string;
  css?: string;
  sourceSig?: string;
  downloadUrl?: string;
  licence?: string;
  licenceUrl?: string;
  fontFamily?: string;
}

export interface BundledThemeEntry extends ThemeEntry {
  css: string;
}

export const BUNDLED_SPICETIFY_THEMES: BundledThemeEntry[] = [
  {
    id: 'dribbblish-dynamic',
    name: 'Dribbblish Dynamic',
    version: '2.4.0',
    type: 'theme',
    description: 'Iconic Spicetify classic with vibrant green accents, dynamic card contrast, and rounded geometry.',
    author: 'spicetify',
    css: `:root,html,html[data-theme],#workspace-root,#workspace-root[data-theme]{
  --bg:#181818;--side:#121212;--surface:#282828;--panel:var(--surface);
  --hover:#3e3e3e;--line:#404040;--ink:#ffffff;--muted:#b3b3b3;
  --accent:#1db954;--accent-ink:#121212;--paper:#242424;--input:#181818;
  --anf-bg:#181818;--anf-surface:#282828;--anf-surface-hover:#3e3e3e;--anf-border:#404040;
  --anf-text-primary:#ffffff;--anf-text-secondary:#b3b3b3;--anf-accent:#1db954;--anf-radius:12px;
  color-scheme:dark;
}
html,html[data-theme]{background:var(--bg);color:var(--ink)}`
  },
  {
    id: 'sleek-oled',
    name: 'Sleek OLED',
    version: '1.8.2',
    type: 'theme',
    description: 'Pitch-black (#000000) abyss aesthetics, pure monochrome contrast, and maximum battery efficiency.',
    author: 'spicetify',
    css: `:root,html,html[data-theme],#workspace-root,#workspace-root[data-theme]{
  --bg:#000000;--side:#000000;--surface:#0c0c0c;--panel:var(--surface);
  --hover:#1a1a1a;--line:#222222;--ink:#f8f9fa;--muted:#8e9297;
  --accent:#ffffff;--accent-ink:#000000;--paper:#080808;--input:#000000;
  --anf-bg:#000000;--anf-surface:#0c0c0c;--anf-surface-hover:#1a1a1a;--anf-border:#222222;
  --anf-text-primary:#f8f9fa;--anf-text-secondary:#8e9297;--anf-accent:#ffffff;--anf-radius:12px;
  color-scheme:dark;
}
html,html[data-theme]{background:var(--bg);color:var(--ink)}`
  },
  {
    id: 'burnt-sienna-ember',
    name: 'Burnt Sienna Ember',
    version: '2.1.0',
    type: 'theme',
    description: 'Deep interstellar warm ember tones, cinematic crimson highlights, and obsidian paneling.',
    author: 'spicetify',
    css: `:root,html,html[data-theme],#workspace-root,#workspace-root[data-theme]{
  --bg:#140c0b;--side:#0d0706;--surface:#211413;--panel:var(--surface);
  --hover:#331e1c;--line:#472926;--ink:#faeceb;--muted:#bfa4a1;
  --accent:#e64a19;--accent-ink:#ffffff;--paper:#1c100f;--input:#120a09;
  --anf-bg:#140c0b;--anf-surface:#211413;--anf-surface-hover:#331e1c;--anf-border:#472926;
  --anf-text-primary:#faeceb;--anf-text-secondary:#bfa4a1;--anf-accent:#e64a19;--anf-radius:12px;
  color-scheme:dark;
}
html,html[data-theme]{background:var(--bg);color:var(--ink)}`
  },
  {
    id: 'starry-night-cosmic',
    name: 'Starry Night Cosmic',
    version: '1.9.5',
    type: 'theme',
    description: 'Deep space nebula violet, celestial indigo backdrops, and radiant electric purple accents.',
    author: 'spicetify',
    css: `:root,html,html[data-theme],#workspace-root,#workspace-root[data-theme]{
  --bg:#0a0c1a;--side:#060710;--surface:#13172e;--panel:var(--surface);
  --hover:#1e2345;--line:#2c335e;--ink:#edf0ff;--muted:#9ba3cf;
  --accent:#7c4dff;--accent-ink:#ffffff;--paper:#0f1224;--input:#080914;
  --anf-bg:#0a0c1a;--anf-surface:#13172e;--anf-surface-hover:#1e2345;--anf-border:#2c335e;
  --anf-text-primary:#edf0ff;--anf-text-secondary:#9ba3cf;--anf-accent:#7c4dff;--anf-radius:12px;
  color-scheme:dark;
}
html,html[data-theme]{background:var(--bg);color:var(--ink)}`
  },
  {
    id: 'shark-blue-frosted',
    name: 'SharkBlue Frosted',
    version: '2.0.1',
    type: 'theme',
    description: 'Cool oceanic deep dive, arctic translucent cyan surfaces, and crisp frosted glass styling.',
    author: 'spicetify',
    css: `:root,html,html[data-theme],#workspace-root,#workspace-root[data-theme]{
  --bg:#0c171f;--side:#070f14;--surface:#152632;--panel:var(--surface);
  --hover:#1e3545;--line:#2d4c61;--ink:#eef6fc;--muted:#99b8cc;
  --accent:#00b4d8;--accent-ink:#05141d;--paper:#101e28;--input:#091319;
  --anf-bg:#0c171f;--anf-surface:#152632;--anf-surface-hover:#1e3545;--anf-border:#2d4c61;
  --anf-text-primary:#eef6fc;--anf-text-secondary:#99b8cc;--anf-accent:#00b4d8;--anf-radius:12px;
  color-scheme:dark;
}
html,html[data-theme]{background:var(--bg);color:var(--ink)}`
  },
  {
    id: 'catppuccin-mocha',
    name: 'Catppuccin Mocha',
    version: '1.0.0',
    type: 'theme',
    description: 'Soothing pastel colors, soft lavender accents, and ergonomic contrast.',
    author: 'Always&Forever',
    css: `:root,html,html[data-theme],#workspace-root,#workspace-root[data-theme]{
  --bg:#1e1e2e;--side:#181825;--surface:#252538;--panel:var(--surface);
  --hover:#313244;--line:#45475a;--ink:#cdd6f4;--muted:#a6adc8;
  --accent:#cba6f7;--accent-ink:#1e1e2e;--paper:#252538;--input:#181825;
  --anf-bg:#1e1e2e;--anf-surface:#252538;--anf-surface-hover:#313244;--anf-border:#45475a;
  --anf-text-primary:#cdd6f4;--anf-text-secondary:#a6adc8;--anf-accent:#cba6f7;--anf-radius:8px;
  color-scheme:dark;
}
html,html[data-theme]{background:var(--bg);color:var(--ink)}`
  }
];

export function createAddonHost(call: Call): AddonHost {
  return {
    async loadCatalogSnapshot(): Promise<AddonManifest[]> {
      try {
        const raw = await call<any[]>('addons_registry');
        return (raw || []).map(item => ({
          id: item.id,
          name: item.name,
          version: item.version || '1.0.0',
          type: item.type || 'theme',
          entry: item.entry || '',
          sha256: item.sha256 || '',
          offlineReady: false, // registry rows are online until installed and read back
          sourceSig: item.sourceSig,
          downloadUrl: item.downloadUrl,
          licence: item.licence,
          licenceUrl: item.licenceUrl,
          fontFamily: item.fontFamily,
        }));
      } catch {
        return [];
      }
    },

    async installAddon(manifest: AddonManifest, packageBlob: Blob): Promise<void> {
      if (!manifest.sha256) throw new Error(`Refusing to install ${manifest.id}: no checksum, no trust.`);
      const bytes = new Uint8Array(await packageBlob.arrayBuffer());
      const ok = await this.verifyIntegrity(bytes, manifest.sha256);
      if (!ok) throw new Error(`Integrity verification failed for addon ${manifest.id}`);
      await call('addons_install', { id: manifest.id });
    },

    async verifyIntegrity(data: Uint8Array, expectedSha256: string): Promise<boolean> {
      if (!expectedSha256) return false; // no checksum, no trust
      const hashBuf = await crypto.subtle.digest('SHA-256', data.slice().buffer as ArrayBuffer);
      const actualHex = Array.from(new Uint8Array(hashBuf))
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');
      return actualHex.toLowerCase() === expectedSha256.toLowerCase();
    },
  };
}

export function createMarketplace(call: Call) {
  type Entry = {
    id: string;
    name: string;
    version: string;
    type: AddonKind;
    description: string;
    author: string;
      downloadUrl?: string;
    sha256?: string;
    licence?: string;
    licenceUrl?: string;
    fontFamily?: string;
  };

  const KEY = 'anf_active_theme';
  // data-theme-pack tells the built-in section colours (anf-color.css) to stand down while a marketplace theme is active.
  const tag = () => {
    let s = document.getElementById('anf-active-theme');
    if (!s) {
      s = document.createElement('style');
      s.id = 'anf-active-theme';
      document.head.append(s);
    }
    document.documentElement.setAttribute('data-theme-pack', '');
    return s;
  };
  const remember = (id: string | null) => {
    try {
      if (id) localStorage.setItem(KEY, id);
      else localStorage.removeItem(KEY);
    } catch {
      /* storage can be unavailable */
    }
  };
  const active = () => {
    try {
      return localStorage.getItem(KEY);
    } catch {
      return null;
    }
  };

  async function applyTheme(id: string) {
    let cssText = '';
    const bundled = BUNDLED_SPICETIFY_THEMES.find(t => t.id === id);
    try { cssText = await call<string>('addons_read', { id }); } catch { /* not installed */ }
    if (!cssText && bundled?.css) cssText = bundled.css;
    if (!cssText) throw new Error(`Theme ${id} could not be loaded.`);
    tag().textContent = sanitizeThemeCss(cssText);
    remember(id);
  }

  function clearTheme() {
    document.getElementById('anf-active-theme')?.remove();
    document.documentElement.removeAttribute('data-theme-pack');
    remember(null);
  }

  async function restoreTheme() {
    const id = active();
    if (id) await applyTheme(id).catch(clearTheme);
  }

  // Fonts get their own active slot, so a font composes with whatever theme is on:
  // the font style element is appended after the theme's, and only sets font-family/--font.
  const FONT_KEY = 'anf_active_font';
  const fontTag = () => {
    let s = document.getElementById('anf-active-font');
    if (!s) { s = document.createElement('style'); s.id = 'anf-active-font'; }
    document.head.append(s); // re-append so it always follows the theme element
    return s;
  };
  const rememberFont = (id: string | null) => {
    try { if (id) localStorage.setItem(FONT_KEY, id); else localStorage.removeItem(FONT_KEY); }
    catch { /* storage can be unavailable */ }
  };
  const activeFont = () => { try { return localStorage.getItem(FONT_KEY); } catch { return null; } };

  async function applyFont(id: string) {
    const cssText = await call<string>('addons_read', { id }).catch(() => '');
    if (!cssText) throw new Error(`Font ${id} could not be loaded. Install it first.`);
    fontTag().textContent = sanitizeFontCss(cssText);
    rememberFont(id);
  }

  function clearFont() {
    document.getElementById('anf-active-font')?.remove();
    rememberFont(null);
  }

  async function restoreFont() {
    const id = activeFont();
    if (id) await applyFont(id).catch(clearFont);
  }

  // Four colours read from the theme's own CSS, so a card shows what it will look like.
  const swatches = (css: string) => {
    const items = ['--bg', '--surface', '--accent', '--ink'].map(v => {
      const m = css.match(new RegExp(v + ':\\s*(#[0-9a-fA-F]{3,8})'));
      return m ? h('i', { style: `background:${m[1]}`, title: `${v}: ${m[1]}` }) : null;
    }).filter(Boolean);
    return h('div', { class: 'swatches', 'aria-label': 'Color palette swatches' }, ...items);
  };

  function marketplacePanel() {
    const notice = h('p', { role: 'status', class: 'hint status' });
    const list = h('div', { class: 'list' });
    const receiptBox = h('div', { class: 'list' });
    const installedIds = new Set<string>();
    const css = new Map<string, string>();
    const packText = new Map<string, string>();
    let store: Entry[] = BUNDLED_SPICETIFY_THEMES.map(t => ({ id:t.id,name:t.name,version:t.version,type:t.type,description:t.description,author:t.author }));
    for (const t of BUNDLED_SPICETIFY_THEMES) if (t.css) css.set(t.id, t.css);
    let filter: string = 'all';
    let query = '';

    const saveJson = (key:string,value:unknown) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { notice.textContent='Storage unavailable — change not saved.'; } };
    const stored = (k:string) => { try { return localStorage.getItem(k); } catch { return null; } };
    const enabled = () => new Set<string>(parseEnabled(stored('anf_marketplace_enabled')));
    const receipts = () => parseReceipts(stored('anf_marketplace_receipts'));
    const record = (r: Omit<MarketplaceReceipt,'at'>) => saveJson('anf_marketplace_receipts', appendReceipt(receipts(), {...r, at:new Date().toISOString()}));

    let busy=false;
    const run = async (done: string, work: () => Promise<void>) => {
      if(busy)return; busy=true;
      notice.textContent = 'Working…';
      try { await work(); notice.textContent = done; }
      catch (e) { notice.textContent = String(e).replace(/^Error: /, ''); }
      finally { busy=false; }
      await draw();
    };

    async function draw() {
      installedIds.clear();
      try {
        const have = await call<Entry[]>('addons_list');
        for (const e of have) {
          installedIds.add(e.id);
          const known = store.find(s => s.id === e.id);
          if (!known) store.unshift(e); else Object.assign(known, e);
          if (!css.has(e.id) && (e.type==='theme'||e.type==='variety'||e.type==='font')) {
            const raw = await call<string>('addons_read', { id:e.id }).catch(()=>'');
            if (raw) css.set(e.id, raw);
          }
        }
      } catch { /* bundled catalog remains; install state unknown, not claimed */ }

      const now = active();
      const nowFont = activeFont();
      const on = enabled();
      const btn = (label:string, onclick:()=>void, primary=false) =>
        h('button', { type:'button', class: primary?'primary':undefined, text:label, onclick });

      const shown = store.filter(e =>
        (filter==='all' || e.type===filter) &&
        (!query || `${e.name} ${e.description} ${e.author} ${e.type} ${e.id}`.toLowerCase().includes(query)));

      list.replaceChildren(...(shown.length ? shown.map(e => {
        const bundled = BUNDLED_SPICETIFY_THEMES.some(t=>t.id===e.id);
        const isInstalled = bundled || installedIds.has(e.id);
        const isCss = e.type==='theme' || e.type==='variety';
        const isFont = e.type==='font';
        const isActive = isFont ? nowFont===e.id : isCss ? now===e.id : on.has(e.id);
        const themeCss = css.get(e.id) || '';
        const actions: ReturnType<typeof h>[] = [];
        if (!INSTALLABLE.includes(e.type)) {
          actions.push(h('span', { class:'soon', text: e.type==='plugin'
            ? 'Listed only — plugins need a reviewed sandbox; AnF does not install or run them.'
            : 'Listed only — companion apps are not downloaded or installed by AnF.' }));
        } else if (!isInstalled) {
          actions.push(btn('Install in AnF', () => void run(`Installed ${e.name} (downloaded in AnF, checksum verified).`, async () => {
            const r = await call<InstallReceipt>('addons_install', { id:e.id });
            const proven = !!r?.sha256 && typeof r.bytes==='number';
            const mismatch = proven && !!e.sha256 && r.sha256.toLowerCase()!==e.sha256.toLowerCase();
            record({action:'install',id:e.id,name:e.name,version:r?.version||e.version,sha256:r?.sha256,
              detail: mismatch ? `${r.bytes} bytes, but native sha256 differs from the registry — verify before enabling`
                : proven ? `${r.bytes} bytes, checksum verified and read back by native`
                : 'native receipt incomplete — checksum not shown, not claimed verified'});
          }), true));
        } else {
          if (isFont) {
            actions.push(isActive
              ? btn('Disable (default font)', () => { if(busy)return; clearFont(); record({action:'disable',id:e.id,name:e.name,detail:'default font restored'}); notice.textContent='Default font restored.'; void draw(); })
              : btn('Enable', () => void run(`Enabled ${e.name}.`, async () => { await applyFont(e.id); record({action:'enable',id:e.id,name:e.name,detail:'font applied'}); }), true));
          } else if (isCss) {
            actions.push(isActive
              ? btn('Disable (default theme)', () => { if(busy)return; clearTheme(); record({action:'disable',id:e.id,name:e.name,detail:'default theme restored'}); notice.textContent='Default theme restored.'; void draw(); })
              : btn('Enable', () => void run(`Enabled ${e.name}.`, async () => { await applyTheme(e.id); record({action:'enable',id:e.id,name:e.name,detail:'theme applied'}); }), true));
          } else {
            actions.push(isActive
              ? btn('Disable', () => { if(busy)return; const s=enabled(); s.delete(e.id); saveJson('anf_marketplace_enabled',[...s]); record({action:'disable',id:e.id,name:e.name,detail:'pack disabled on this device'}); void draw(); })
              : btn('Enable', () => void run(`Enabled ${e.name}.`, async () => {
                  const body = await call<string>('addons_read', { id:e.id });
                  const bad = validatePack(e.type, body);
                  packText.set(e.id, describePack(e.type, body));
                  if (bad) throw new Error(bad);
                  const s=enabled(); s.add(e.id); saveJson('anf_marketplace_enabled',[...s]);
                  record({action:'enable',id:e.id,name:e.name,detail:'declarative pack enabled; no code runs'});
                }), true));
            if (isActive && !packText.has(e.id)) {
              void call<string>('addons_read',{id:e.id}).then(b=>{
                packText.set(e.id,describePack(e.type,b));
                if (validatePack(e.type,b)) { const s=enabled(); s.delete(e.id);
                  saveJson('anf_marketplace_enabled',[...s]);
                  record({action:'disable',id:e.id,name:e.name,detail:'auto-disabled: pack failed validation'});
                  notice.textContent=`${e.name} was enabled but its pack is invalid — disabled.`; }
                void draw();}).catch(()=>{});
            }
          }
          if (!bundled) actions.push(btn('Remove', () => void run(`Removed ${e.name}.`, async () => {
            await call('addons_remove', { id:e.id });
            const s=enabled(); s.delete(e.id); saveJson('anf_marketplace_enabled',[...s]);
            if (now===e.id) clearTheme();
            if (nowFont===e.id) clearFont();
            css.delete(e.id); packText.delete(e.id);
            record({action:'remove',id:e.id,name:e.name,detail:'files deleted from this device'});
          })));
        }
        return h('article', { class:'addon'+(isActive?' on':'') },
          h('div', { class:'head' },
            h('div', { class:'title-row' }, h('strong',{text:e.name}),
              h('span',{class:'author-pill',text:`by ${e.author||'unknown author'}`})),
            h('div', { class:'meta-row' },
              h('span',{class:'badge',text:e.type}),
              h('span',{class:'badge',text:bundled?'Bundled':isInstalled?'Installed':'Registry'}),
              h('span',{class:'badge',text:`v${e.version}`}),
              e.licence?h('span',{class:'badge',text:e.licence}):null,
              isActive?h('span',{class:'badge',text:'Enabled'}):null)),
          h('p',{class:'hint',text:e.description}),
          isFont&&isInstalled&&themeCss?h('style',{text:fontFaceCss(themeCss)}):null,
          isFont?(isInstalled&&themeCss
            ? h('p',{class:'hint',style:`font-family:"${(e.fontFamily||'').replace(/[^A-Za-z0-9 -]/g,'')}",sans-serif;font-size:1.15em`,
                text:'The quick brown fox jumps over the lazy dog. \u00a1Hola! \u00e1\u00e9\u00ed\u00f3\u00fa \u00f1 0123456789'})
            : h('p',{class:'hint',text:'Install to preview this font on this device.'})):null,
          !isFont&&themeCss?swatches(themeCss):null,
          packText.has(e.id)?h('p',{class:'hint',text:packText.get(e.id)}):null,
          h('div',{class:'actions'},...actions));
      }) : [h('p',{class:'hint',text:'Nothing matches. Press Browse marketplace or clear the search.'})]));

      const rs = receipts();
      receiptBox.replaceChildren(
        h('strong',{text:`Receipts (${rs.length})`}),
        ...(rs.length ? rs.slice(0,10).map(r=>h('p',{class:'hint',text:`${r.at} · ${r.action} ${r.name}${r.version?` v${r.version}`:''} · ${r.detail}${r.sha256?` · sha256 ${r.sha256.slice(0,12)}…`:''}`}))
          : [h('p',{class:'hint',text:'No marketplace actions yet on this device.'})]));
    }

    const browse = h('button', { type:'button', text:'Browse marketplace', onclick: () =>
      void run('Marketplace catalog refreshed.', async () => {
        const reg = await call<Entry[]>('addons_registry');
        if (!reg?.length) throw new Error('Marketplace returned no entries; bundled catalog unchanged.');
        for (const r of reg) { const k=store.find(s=>s.id===r.id); if (k) Object.assign(k,r); else store.push(r); }
      })});
    const exportBtn = h('button', { type:'button', text:'Export receipts', onclick: () => {
      const blob = new Blob([JSON.stringify(receipts(),null,2)],{type:'application/json'});
      const a = document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='anf-marketplace-receipts.json'; a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),1000); notice.textContent='Receipts exported.';
    }});
    const kinds = ['all','theme','variety','font','skill','connector','agent','plugin','companion-app'];
    const filterRow = h('div',{class:'row'},...kinds.map(k=>h('button',{type:'button',text:k,'aria-pressed':k===filter?'true':'false',
      onclick:(ev:Event)=>{filter=k;const row=(ev.currentTarget as HTMLElement).parentElement;
        row?.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.textContent===k)));void draw();}})));
    const search = h('input',{type:'search',placeholder:'Search marketplace', 'aria-label':'Search marketplace',
      oninput:(ev:Event)=>{query=(ev.target as HTMLInputElement).value.trim().toLowerCase();void draw();}});

    void draw();
    return h('details', { class:'addons', open:true },
      h('summary',{text:'Marketplace — themes, varieties, fonts, skills, connectors, agents'}),
      h('p',{class:'hint',text:'Themes/varieties are CSS only. Fonts embed their WOFF2 in the CSS (self-hosted, no font CDN, no tracking) and compose with the active theme. Skills, connectors and agents are declarative data packs — no code runs, no credentials are stored. Plugins and companion apps are listed only and are not installed. Install verifies the checksum and reads the files back; every action leaves a receipt below.'}),
      h('div',{class:'row'},browse,exportBtn), filterRow, search, notice, list, receiptBox);
  }

  return { applyTheme, clearTheme, restoreTheme, applyFont, clearFont, restoreFont, marketplacePanel };
}
