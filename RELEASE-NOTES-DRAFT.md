# AnF 0.1.67 — release notes (DRAFT)

**Status: draft. Release 0.1.67 is paused by Kelvin and nothing here has been published.**
Source: pull requests merged to `main` up to #362 (Dec 10, 2026). Items on `integration/grok-kevo` that are not merged are left out.

"Tested" below means automated tests passed (the suite stood at 1,385 passing when this was drafted). Nothing in the music or download items has been run on a real desktop yet; those are marked UNVERIFIED.

## New: Kevo by voice

- Productivity: Pomodoro, alarms, a to-do list, habits with streaks, a stopwatch, days-until date math (#333, #336).
- Weather and time: seven-day forecast, rain chance, sunrise and sunset, air quality, next holiday (#332, #343).
- Markets, scores and news: crypto prices, stock quotes, football scores, Hacker News top stories (#339, #348).
- System: battery and system status, advanced calculator, clipboard read and write (#340).
- One sentence can run two actions, for example "pause the music and tell me the time" (#343). A trailing volume wish such as ", but not too loud" now runs as a volume step instead of being glued onto the request (#362).
- Named routines by voice ("run my morning routine", "activate study mode") run their steps in order and name any step that failed (#362). Test-covered; not tried by voice on a real desktop.
- Tell-a-joke is wired into the live voice path (#358).
- Online answers use no-key public services and say so when a service is unreachable instead of guessing.

## New: Music

- Voice playlist builder, shuffle and repeat, listening stats (#337); lyrics, podcast search, Spotify web search (#338).
- Mood and DJ queue, internet radio search, online discovery (#344); local artist radio from the track now playing (#349).
- Live internet radio streams chunk by chunk in the desktop app (#350). UNVERIFIED: no station has been listened to on a real machine.
- The next stream track is warmed while the current one plays (#345). UNVERIFIED: audible track-to-track gap not checked on a real desktop.
- Streamed tracks survive a reload (#331) and direct streams are checked to be audio before playback (#351).
- 30-second preview clips are gone; only full songs play (#354).

## New: First-run setup

- A "Set up offline AI" card offers the one-time 5.78 GB model download with progress, Cancel and Resume (#346). UNVERIFIED: the real download has not been run on Windows.
- Qwen3 0.6B and 1.7B can be downloaded in Settings > Offline models (see CHANGELOG).

## New: Kevo is faster on small laptops

- A request now carries 12 ranked tools instead of the whole registry (about 800 tokens instead of about 7,800), with a wider retry if Kevo cannot act, and a stray llama-server from a crashed AnF is cleaned up at start (#389).
- 44 of 44 routine and look-alike benchmark requests (alarms, sleep timer, Pomodoro, currency, Audius, open site/app/view, battery, dictionary, timers, reminders) are now answered instantly with no model; refused or quoted timer commands no longer start a timer (#392). UNVERIFIED: real-voice behaviour; online lookups still take their network time.
- The offline model is pinned in memory where it fits, with smaller caches and a periodic keep-warm (#391). UNVERIFIED: cold-call latency on Kelvin's 8 GB laptop has not been re-measured; do not treat the slowness as fixed.
- First-run readiness gate: hardware-aware brain choice, one setup flow with repair, and a self-test before the app says Ready (#378); on integrated GPUs the model falls back to CPU if Vulkan dies at startup (#376). UNVERIFIED: in-app fallback and the full gate on real hardware.

## Fixes

- Speech no longer fails silently: if a voice never starts, Kevo says so after 5 seconds instead of sticking on "Speaking…" (#356). UNVERIFIED: not heard on a real machine with missing voices.
- Music: prefetch guard release is scoped to its own id (#353).
- A workspace window hidden on a removed monitor is brought back on reopen (#366). UNVERIFIED on a physical Windows monitor change.
- Feedback: the no-GitHub fallback now uses the dedicated apps email address (#390). UNVERIFIED: link clicked on a real desktop.
- Music: SponsorBlock skips in YouTube music (#368) and crossfade between tracks (#370). UNVERIFIED: not heard on a real desktop.
- Build: Tauri 2.13 with gtk 0.19 (#335); `prepare-linux` works as a non-root user (#334).
- CI only (no user-facing change): phrase-gate and perf-gate harness fixes (#341, #342, #357). #361 narrows the model's switch_view tool description so a remark like "that was a movie playing" is not treated as a view change (gate-driven; not re-checked outside CI).

## Still open before release

- Hear music and radio on a real desktop; run the model download on Windows (both in `COORDINATION.md` Queued).
- Kelvin lifts the 0.1.67 pause.
