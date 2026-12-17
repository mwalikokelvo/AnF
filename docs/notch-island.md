# Always&Forever notch island

Original island, no other app's code, assets or close look. States:
idle (hello + clock), live-lyric mini-pill (current synced line only,
honest no-lyrics / unsynced / intro / instrumental), expanded (player
controls, original vinyl-or-cassette visual, synced lyric, weather and
device glance), ask (talk or type).

Ask routes through the existing three-tier router, local first and
private by default — no cloud default. Cloud is an explicit tick;
private stays local/Tier A, a Tier B private answer is discarded.
Approval-class text parks until an on-screen confirm; voice alone
never authorises, and confirming only asks the AI — the island
executes nothing. Auto-minimize after inactivity (never over a parked
approval or an open ask), Escape steps back, real buttons, visible
focus, reduced-motion, cream-on-deep-green contrast.

Honest glances: weather only from the existing weather service when a
location is set (none is guessed); CPU/RAM from native system stats on expand;
battery only what the platform exposes.

## Gated remainder (queued, not built)

1. **Colour picker** — loupe, hex/rgb/hsl/cmyk, contrast check, history.
   Gate: native screen-capture permission path; no capture without a tap.
2. **Home widgets** — calendar, tasks, glass clock.
   Gate: reuse existing dashboard data, no second store.
3. **Mirror + clipboard** — permission-gated: camera only on explicit
   tap with a visible indicator; clipboard read only on paste/tap, never
   in the background, nothing logged.
4. **Native battery** — battery from a native command where the webview
   does not expose it; no polling while minimized.
5. **Weather location wiring** — user-chosen place into the existing
   online-lookups setting; off means the honest empty state stays.

## Integration

Mounted in the workspace window from its own entry script
(`windows/src/notch/host.ts`, so `workspace/main.ts` is untouched);
Hide leaves one small reopen chip. The music hub publishes now-playing
plus its own transport in memory on its existing paint path (push, no
polling, no storage); a YouTube embed reports position unavailable
rather than a fake lyric line. Ask uses the on-device engine directly
(`kevo_ask`, answer-only, no tools) through the three-tier router —
never the provider-dependent chat path. CPU/RAM come from the native
system stats once on expand; battery only if the platform exposes it.
Dictation is not wired (typing works, said plainly); weather stays the
honest empty state until a user-chosen place exists. Device, idle CPU,
real local answer and real playback are UNVERIFIED until run in the app.
