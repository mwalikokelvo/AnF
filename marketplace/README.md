# AnF marketplace

`registry.json` lists add-ons. AnF fetches it only when the user presses **Browse marketplace**.
Each entry needs `downloadUrl` (under this folder on `main`) and the `sha256` of the file;
after editing a theme run `sha256sum marketplace/sample-theme/theme.css` and update the registry.

Themes and varieties are plain CSS that override AnF's variables on `#workspace-root`. They may not use
`@import`, `@font-face`, backslash escapes, or `url()` except `url(data:…)`.

Skills, connectors and agents are declarative JSON packs (`pack.json`): data only, never code.
A pack's `id`/`kind` must match its registry entry; secret-shaped or executable fields
(password/token/script/command/…) are refused; connector `endpointTemplate` must be https.
Enabling a pack saves it on the device and shows its instructions/template — no code runs
and no credentials are stored. Plugins and companion apps are listed only; AnF does not
install them. Install verifies the sha256, stores the file, reads it back through the
checksum check, and returns a receipt; the panel keeps an exportable receipt log.

## Writing a theme that works on every platform

Windows and Android read the same registry and apply the same CSS. Windows paints from `#workspace-root`, Android from `html`, so a theme should set the colour variables on all of them and also colour `html`, as `sample-theme/theme.css` does:

```css
:root,html,html[data-theme],#workspace-root,#workspace-root[data-theme]{ --bg:#1e1e2e; --ink:#cdd6f4; /* … */ }
html,html[data-theme]{background:var(--bg);color:var(--ink)}
```

Whenever a file in `marketplace/` changes, update its `sha256` in `registry.json`. CI checks this.
