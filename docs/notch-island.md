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

## Integration — one island (user, Dec 17)

The existing music island (the dock) is the shell; there is no second
island. Mapping:

- Existing transport (shuffle/prev/play/next/repeat, seek, volume, mute,
  speed, sleep, stop, queue, radio, DNA, Flow, EQ, like, clear, expand) —
  unchanged, in the dock; the additions duplicate no control.
- Cover-art ambience, mini pill off the Music tab, hover/focus/click-pin
  expand, clear and suspend hiding, full player dialog, drawer, visualizers,
  lyrics panel and drawer HUD — all unchanged. The notch section travels
  with the player parts into the full player and back.
- New: idle state (nothing selected) rests as a greeting/clock pill in the
  same shell; the mini pill now carries the live synced lyric line (honest
  no-lyrics/unsynced/intro/instrumental/position-unavailable); a notch row
  (clock, greeting, Ask, More) on hover/pin and in the full dock; More =
  vinyl/cassette visual, honest weather empty state, native CPU/RAM and
  battery-if-exposed, auto-minimizing after 12 s; Ask = three-tier router,
  local first and private by default, on-device engine directly
  (answer-only, no tools), Tier B private refused/discarded, approval-class
  parked, nothing executed. One minute timeout for the clock, push for
  music — no polling.
- Not carried from the staged build: its separate shell, state machine and
  duplicate transport (the dock already owns those), dictation (not wired,
  said plainly), weather data (no user-chosen place exists; none guessed),
  top-of-screen notch position (the island keeps its dock position so
  search and work are never covered).
- The native companion island and Kevo float are untouched; this is the
  workspace island. Device, idle CPU, real playback/lyric sync, real local
  answer and Android are UNVERIFIED.
