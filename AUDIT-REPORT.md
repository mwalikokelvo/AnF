# AUDIT-REPORT.md — AnF (weekly audit and cleanup)

## Week of Dec 12, 2026 (Grok, Audit and Cleanup)

Run: Saturday Dec 12, 2026 (America/Los_Angeles). Branch `integration/grok-kevo`. Audited staging at `0a958cc6`
and `main` at `9b94f8e6`. Nothing was deleted except the one file in "Cleanup landed". No branch was deleted.
Workflows, licences, prices, paywalls and secrets were not touched.

**Staging vs main drift:** staging is 20 commits behind main (build-loop design skills, queue-only docs #375-#388,
first-run readiness gate #378) and 11 commits ahead (Grok voice batches, PR #381). Main was not merged into staging
(COORDINATION does not ask for it); all tests below are on staging as is.

### Tests (cd windows)
- Before: `tsc --noEmit` 0 errors, `npm test` 1665 pass / 0 fail.
- After the cleanup: `tsc --noEmit` 0 errors, `vite build` OK, `npm test` 1665 pass / 0 fail.
- Not run: `cargo test`, `npm run test:e2e`.

### Cleanup landed
| Commit | Cleanup | Tests |
|---|---|---|
| `160ddce3` | Removed `windows/src/workspace/answer-evidence.ts`, a 2-line re-export of `shared/domain/answer-evidence` that nothing imports (the tests import the shared file directly). | tsc 0, vite OK, 1665/0 |

### New since Dec 9
- Decided and done on main: `scripts/fix-domain-imports.py`, `graphify-out/` and `continuations/` were deleted (#374).
  Dice duplicate consolidated on staging (`kevo-fun.ts` kept). `kevo-routines.ts` is now wired (#362), so it is no longer dead.
- Dead island in the old domain folders: **47 files** now (was 44), regenerated with a path-resolving importer scan
  (includes `audio/music-hub.ts`, `audio-studio.ts`, `reader/reader.ts`, `library.ts`, `storage/vault-panel.ts` and others;
  three exact copies `audio-library.ts`, `lyrics.ts`, `encrypted-pack.ts` remain). Count grew because of the stricter scan, not new files.
- `grok/*` branches: 104 (unchanged), 96 with commits not in main. No new `grok/*` branch since Dec 9.
- Open PRs: #381 (staging batch), #389 (tool-schema pruning), #375 (queue). None touched.
- `build-loop/` is no longer byte-identical between AnF and AnFBooks (11 differences found with `diff -rq`, for example `NOTICE.md`, `scripts/install.py`). AnF main also adopted new design skills (#383, #388), so the two copies will drift further. Dedup now means picking one source of truth.
- New unreferenced file: `windows/src/workspace/writing-guard.ts` is 12 lines of live-looking code (2 MB writing limit filter) that nothing imports; an older copy sits in `editor/writing-guard.ts`. Not removed: it may be an unwired safeguard. **Proposed:** wire it into the editor or delete both.
- Generated 16 MB `.codebase-memory/graph.db.zst` is tracked (since Nov 9). Not removed: user decides.

### Still pending (not re-proposed; user has not decided)
1. Remove the 47-file dead island in the old domain folders (and the 3 exact copies in it).
2. Audius: one client (`audius.ts` vs `jarvis/voice/audius-search.ts`, each with its own `AudiusTrack`).
3. `KevoVisionCard.ts`, `reader/bionic-spotlight.ts`, `reader/concept-simulator.ts`, `reader/spatial-scrubber.ts`, `audio/audius-provider.ts`: wire or remove.
4. `build-loop/` duplicated across AnF and AnFBooks.
5. The 96 unlanded `grok/*` branches (delete the superseded ones?); stranded `grok/rust-vault-callout-blocks` and `grok/kevo-focus-dj-context-2026-12`; never merge `grok/kevo-random-fact-v2` or `grok/kevo-weather-20261120`.

---

# Previous report: Dec 9, 2026 (kept for history; statuses above are current)

Run: Grok (Audit and Cleanup), Dec 9, 2026 (America/Los_Angeles). Branch: `integration/grok-kevo`.
Audited: `main` at `52c46803` and staging `integration/grok-kevo`. Nothing was deleted except the
files in "Cleanups landed". No branch was deleted. Workflows, licences, prices, paywalls and
secrets were not touched.

## Test suite used

- `cd windows && npm ci && npx tsc --noEmit && npx vite build && npm test`
- Before the run (staging): typecheck 0 errors, `npm test` 1444 pass / 0 fail.
- After each cleanup: typecheck 0 errors, `vite build` OK, `npm test` 1449 pass / 0 fail
  (the count rose because Gap Recovery pushed 5 shopping tests during this run).
- Not run: Rust `cargo test` (no Rust code was changed), `npm run test:e2e`.

## Cleanups landed (one per commit, tests green before each push)

| Commit | Cleanup | Tests |
|---|---|---|
| `7a796eff` | Removed the unused barrel files `windows/src/workspace/index.ts` and `{ai,audio,editor,marketplace,reader,storage}/index.ts`. Nothing imports them; ARCHITECTURE.md already says they were removed. | tsc 0, vite build OK, 1449/0 |
| `19755467` | Removed `audio/audio-engine.ts`, `audio/music-flow.ts`, `marketplace/addons.ts`: exact copies of the live flat files that nothing imports. | tsc 0, vite build OK, 1449/0 |

## Findings

### 1. Duplicate features

- **Dice rolled by two implementations.** `kevo-fun.ts` `parseDiceRequest`/`rollDice` (main, #276) runs
  first in the dispatcher. Staging also has `kevo-randomizer.ts` `isDiceRollRequest`/`rollDice`, imported as
  `rollDiceRoll`, plus a `roll_dice` action in `kevo-actions.ts`. The second path only catches what the
  first one misses (for example "roll 15 dice": kevo-fun caps at 10, kevo-randomizer at 20), and the
  two give different spoken replies. Not consolidated: merging them changes behaviour. **Proposed.**
- **Two Audius clients.** `windows/src/workspace/audius.ts` (Music Hub: discoveryprovider nodes,
  search and trending) and `jarvis/voice/audius-search.ts` (Kevo: api.audius.co search) each define
  their own `AudiusTrack` type. **Proposed:** Kevo should reuse `audius.ts`.
- **Stale copies in the old domain folders.** ARCHITECTURE.md §2 says the per-domain folders
  `windows/src/workspace/{audio,ai,reader,editor,storage,marketplace}/` were removed, but they are
  still there. After this run's cleanups, **44 files** in them are reachable only from each other.
  Nothing outside the folders imports them. They fall into three groups:
  - re-export shims: `audio/music-hub.ts`, `audio/audio-studio.ts`, `editor/writing.ts` and others;
  - older, diverged copies of live flat files: `audio/streaming-provider.ts` (1,105 lines differ),
    `marketplace/apps-catalog.ts`, `reader/reader.ts`, `ai/local-ai-manager.ts` and others;
  - three exact copies, `audio/audio-library.ts`, `audio/lyrics.ts` and `storage/encrypted-pack.ts`.
    These were kept for now because other stale copies import them.
  The other ~25 files in those folders are real modules that the tests import (for example
  `ai/rope-kernels.ts` and `reader/offline-globe.ts`). They are not dead.
  **Proposed:** remove the 44-file dead island in one PR once Kevo confirms nothing in the diverged
  copies is wanted. The full list can be regenerated with the importer scan described in "Method".
- **Same-family grok branches.** 33 `grok/*` branches each add their own weather module (`kevo-weather.ts`, `weather.ts` or Rust `weather.rs`), and
  40 each add their own `kevo-news.ts`. That is the same capability built again and again. All
  of them are superseded by main (see section 4).
- **Cross-repo duplicates.**
  - `build-loop/` (14 MB) is byte-identical in AnF and AnFBooks.
  - Piper/neural read-aloud exists in both repos: AnF `neural-speech.ts`, AnFBooks `work/tests/readaloud-piper-*`
    and `outputs/ThingsBook/reader.js`. These are separate apps (Tauri and Electron), so the code is
    not shared. Recorded here only.
  - HANDOFF.md (around line 129) says `bionic-spotlight`, `concept-simulator` and `spatial-scrubber`
    were "cross-ported to ThingsBook". No such files exist in AnFBooks, so the claim is inaccurate.

### 2. Dead code (nothing imports it)

- `windows/src/workspace/jarvis/components/KevoVisionCard.ts`: the on-demand vision card is never imported.
- `windows/src/workspace/jarvis/voice/kevo-routines.ts`: TS bindings for Rust commands (routine presets,
  memory recall, shortcut conflicts and more, per OVERNIGHT_NOTES.md). Nothing imports it; the feature is unwired.
- `windows/src/workspace/reader/bionic-spotlight.ts`, `reader/concept-simulator.ts` and
  `reader/spatial-scrubber.ts`: features listed in HANDOFF that are never imported.
- `audio/audius-provider.ts`: a shim with no importers.
These may be features waiting to be wired up rather than dead code, so they were **not removed**. User or Kevo should decide.

### 3. Unused files

- `scripts/fix-domain-imports.py`: a one-off migration script with a hard-coded Windows path
  (`C:\Users\mwali\.gemini\...`). It only rewrites imports inside the stale domain folders.
- `graphify-out/` (91 MB) is a generated code graph. It is still indexed with the deleted files.
- `continuations/` (74 MB) holds Oct 24 continuation snapshots, including build `.log` files.
- `archive/` (4.8 MB) and `OVERNIGHT_NOTES.md`, `TEST_READY.md` are historical notes.
Deleting stored data needs the user, so nothing here was removed.

### 4. `grok/*` branches whose work never landed in main

104 `grok/*` branches in total:
- 8 have landed (`git cherry main <branch>` shows no unique patches, or the branch is an ancestor of main);
- **96 have commits that are not in main**, and none of those commits is on staging either.
Checked by capability against main's `windows/src/workspace/jarvis/voice/` modules and the dispatcher:
- **Superseded** (the capability is on main under another name): 86 branches, plus 5 more noted separately below and in the appendix. These cover
  weather, news, jokes, quotes, dictionary, currency, crypto, units, translation, trivia, Wikipedia,
  today in history, advice, alarms, habits, battery/system status, holidays, sunrise, air quality,
  stopwatch, pomodoro, shopping/to-do, playlists, lyrics, podcasts, radio, Spotify search, stocks,
  sports, volume, previous track, what's playing, multi-action chaining (`splitRequests`), and album
  artist on cards. Do not merge these.
- **Stranded** (not on main): `grok/rust-vault-callout-blocks` (10 vault features) and
  `grok/kevo-focus-dj-context-2026-12`. Also partly `grok/kevo-briefing-recs-shopping-plus`: its
  similar-tracks part is not on main; its shopping part was rebuilt on staging. Gap Recovery listed
  the same set.
- **Hazards**: `grok/kevo-random-fact-v2` and `grok/kevo-weather-20261120` also delete about 700 lines of
  `windows/src-tauri/src/lib.rs`. Never merge them.
- **Notes or ideas only**: `grok/kevo-volume-20261122`, `grok/voice-assistant-research-summary`,
  `grok/kevo-spotify-ideas`.

The full per-branch table is in the appendix.

### 5. Other

- COORDINATION's Proposed item "several actions from one spoken sentence" already exists on main
  (`splitRequests`, `windows/tests/kevo-chaining.test.ts`). Gap Recovery flagged the same thing this run.
- Staging was 5 commits behind main at the start of this run. Gap Recovery has since merged main into it (`912a1d9f`).

## Needs the user's decision before anything is deleted

1. Remove the 44-file dead island in the old domain folders (§1), including the three remaining exact copies.
2. Keep one dice implementation (kevo-fun or kevo-randomizer) and one Audius client.
3. Wire or remove `KevoVisionCard.ts`, `kevo-routines.ts`, `bionic-spotlight.ts`, `concept-simulator.ts`, `spatial-scrubber.ts`.
4. Delete `scripts/fix-domain-imports.py`; prune or regenerate `graphify-out/` (91 MB); archive `continuations/` (74 MB).
5. Deduplicate `build-loop/` across AnF and AnFBooks (keep one copy, or make it a submodule).
6. The 96 unlanded `grok/*` branches: whether to delete the superseded ones (branch deletion is the user's call;
   this run deleted none) and whether to rebuild the stranded features from main.

## Method

- `git cherry main origin/grok/<b>` and `git merge-base --is-ancestor` for landed/unlanded status, plus
  `git diff --name-status main...origin/grok/<b>`, to see which modules each branch adds. Those modules
  were compared against main by capability.
- Importer scan: for each `.ts` file under `windows/src`, `git grep` for an import of its path from
  `windows/`, `android/` and `shared/`. Exact copies were checked with `cmp`.

## Appendix: `grok/*` branches (AnF)

| Branch | Commits not in main | Last commit | Status |
|---|---|---|---|
| `grok/daily-quote` | 1 | 2026-11-22 | Superseded: the capability is already on main under another name |
| `grok/define-word` | 1 | 2026-11-21 | Superseded: the capability is already on main under another name |
| `grok/kevo-air-crypto-localrecs-20261201` | 1 | 2026-12-01 | Superseded: the capability is already on main under another name |
| `grok/kevo-air-news-musicrecs-20261201` | 5 | 2026-12-01 | Superseded: the capability is already on main under another name |
| `grok/kevo-air-quality-news-music-stats` | 1 | 2026-12-01 | Superseded: the capability is already on main under another name |
| `grok/kevo-battery-news-days` | 1 | 2026-11-26 | Superseded: the capability is already on main under another name |
| `grok/kevo-book-music-discovery` | 1 | 2026-11-25 | Superseded: the capability is already on main under another name |
| `grok/kevo-briefing-recs-shopping-plus` | 6 | 2026-11-29 | Partly stranded: shopping part rebuilt on staging (53fd3a57); seed-based similar tracks not on main |
| `grok/kevo-chain-playlist-digest-20261201` | 1 | 2026-12-02 | Superseded: the capability is already on main under another name |
| `grok/kevo-clipboard-playlist-status` | 1 | 2026-12-01 | Superseded: the capability is already on main under another name |
| `grok/kevo-currency-conversion` | 1 | 2026-11-18 | Superseded: the capability is already on main under another name |
| `grok/kevo-currency-news-music` | 1 | 2026-11-29 | Superseded: the capability is already on main under another name |
| `grok/kevo-dictionary` | 3 | 2026-11-18 | Superseded: the capability is already on main under another name |
| `grok/kevo-discovery-features` | 1 | 2026-11-28 | Superseded: the capability is already on main under another name |
| `grok/kevo-enhancements-1` | 1 | 2026-12-01 | Superseded: the capability is already on main under another name |
| `grok/kevo-focus-dj-context-2026-12` | 3 | 2026-12-01 | **Stranded**: focus sessions, local mood DJ, workspace context snapshot (not on main) |
| `grok/kevo-instant-utilities` | 2 | 2026-11-25 | Superseded: the capability is already on main under another name |
| `grok/kevo-joke` | 1 | 2026-11-21 | Superseded: the capability is already on main under another name |
| `grok/kevo-joke-capability` | 1 | 2026-11-17 | Superseded: the capability is already on main under another name |
| `grok/kevo-lyrics-podcasts-recommend` | 1 | 2026-11-24 | Superseded: the capability is already on main under another name |
| `grok/kevo-new-capabilities` | 1 | 2026-11-30 | Superseded: the capability is already on main under another name |
| `grok/kevo-new-voice-features` | 1 | 2026-11-23 | Superseded: the capability is already on main under another name |
| `grok/kevo-news` | 1 | 2026-11-22 | Superseded: the capability is already on main under another name |
| `grok/kevo-news-air-similar` | 4 | 2026-11-27 | Superseded: the capability is already on main under another name |
| `grok/kevo-news-alarms-playlists` | 1 | 2026-11-26 | Superseded: the capability is already on main under another name |
| `grok/kevo-news-battery-pomodoro` | 1 | 2026-11-27 | Superseded: the capability is already on main under another name |
| `grok/kevo-news-battery-recommend` | 1 | 2026-11-29 | Superseded: the capability is already on main under another name |
| `grok/kevo-news-focus-battery` | 1 | 2026-11-26 | Superseded: the capability is already on main under another name |
| `grok/kevo-news-headlines` | 1 | 2026-11-23 | Superseded: the capability is already on main under another name |
| `grok/kevo-news-holidays-battery` | 1 | 2026-11-26 | Superseded: the capability is already on main under another name |
| `grok/kevo-news-holidays-calc` | 1 | 2026-11-27 | Superseded: the capability is already on main under another name |
| `grok/kevo-news-lyrics-briefing` | 1 | 2026-11-29 | Superseded: the capability is already on main under another name |
| `grok/kevo-news-reading-discover` | 5 | 2026-11-29 | Superseded: the capability is already on main under another name |
| `grok/kevo-news-recs-airquality` | 1 | 2026-11-28 | Superseded: the capability is already on main under another name |
| `grok/kevo-news-sports-briefing` | 2 | 2026-11-30 | Superseded: the capability is already on main under another name |
| `grok/kevo-news-spotify-2026` | 1 | 2026-11-26 | Superseded: the capability is already on main under another name |
| `grok/kevo-news-system-playlist` | 1 | 2026-12-01 | Superseded: the capability is already on main under another name |
| `grok/kevo-offline-unit-conversion` | 1 | 2026-11-21 | Superseded: the capability is already on main under another name |
| `grok/kevo-open-meteo-weather` | 2 | 2026-11-17 | Superseded: Rust weather.rs never wired; weather is on main (kevo-weather.ts) |
| `grok/kevo-previous-track` | 1 | 2026-11-20 | Superseded: the capability is already on main under another name |
| `grok/kevo-quote` | 2 | 2026-11-22 | Superseded: the capability is already on main under another name |
| `grok/kevo-radio-weather-briefing-2026` | 1 | 2026-11-28 | Superseded: the capability is already on main under another name |
| `grok/kevo-random-advice` | 1 | 2026-11-22 | Superseded: the capability is already on main under another name |
| `grok/kevo-random-fact-v2` | 1 | 2026-11-20 | Superseded (kevo-fun.ts has random facts). **Hazard**: the commit also deletes 725 lines of src-tauri/src/lib.rs — never merge |
| `grok/kevo-roll-dice` | 3 | 2026-11-21 | Superseded: the capability is already on main under another name |
| `grok/kevo-set-volume` | 4 | 2026-11-22 | Superseded: the capability is already on main under another name |
| `grok/kevo-shopping-todo-pomodoro` | 1 | 2026-11-25 | Superseded: the capability is already on main under another name |
| `grok/kevo-spotify` | 1 | 2026-11-22 | Superseded: the capability is already on main under another name |
| `grok/kevo-spotify-ideas` | 1 | 2026-11-22 | Ideas-only file, never wired; Spotify search is on main (kevo-spotify-search.ts) |
| `grok/kevo-spotify-news-stocks` | 1 | 2026-11-30 | Superseded: the capability is already on main under another name |
| `grok/kevo-spotify-weather-controls` | 1 | 2026-11-25 | Superseded: the capability is already on main under another name |
| `grok/kevo-today-in-history` | 2 | 2026-11-22 | Superseded: the capability is already on main under another name |
| `grok/kevo-translation` | 3 | 2026-11-19 | Superseded: the capability is already on main under another name |
| `grok/kevo-trivia-capability` | 1 | 2026-11-19 | Superseded: the capability is already on main under another name |
| `grok/kevo-unit-conversion` | 2 | 2026-11-18 | Superseded: the capability is already on main under another name |
| `grok/kevo-volume-20261122` | 1 | 2026-11-22 | Notes only (docs/kevo-research-volume.md); volume control is on main |
| `grok/kevo-weather` | 4 | 2026-11-17 | Superseded: the capability is already on main under another name |
| `grok/kevo-weather-20261120` | 1 | 2026-11-20 | Superseded (kevo-weather.ts). **Hazard**: the commit also deletes 630 lines of src-tauri/src/lib.rs — never merge |
| `grok/kevo-weather-20261122` | 1 | 2026-11-21 | Superseded: the capability is already on main under another name |
| `grok/kevo-weather-alarm-habit` | 1 | 2026-11-29 | Superseded: the capability is already on main under another name |
| `grok/kevo-weather-dict-recs` | 1 | 2026-11-27 | Superseded: the capability is already on main under another name |
| `grok/kevo-weather-discover-focus` | 1 | 2026-11-28 | Superseded: the capability is already on main under another name |
| `grok/kevo-weather-joke-news` | 2 | 2026-11-30 | Superseded: the capability is already on main under another name |
| `grok/kevo-weather-joke-translate` | 1 | 2026-11-27 | Superseded: the capability is already on main under another name |
| `grok/kevo-weather-list-music` | 1 | 2026-11-23 | Superseded: the capability is already on main under another name |
| `grok/kevo-weather-lookup` | 1 | 2026-11-21 | Superseded: the capability is already on main under another name |
| `grok/kevo-weather-music-recs-style` | 1 | 2026-12-01 | Superseded: the capability is already on main under another name |
| `grok/kevo-weather-news-and-more` | 1 | 2026-11-30 | Superseded: the capability is already on main under another name |
| `grok/kevo-weather-news-briefing` | 1 | 2026-11-27 | Superseded: the capability is already on main under another name |
| `grok/kevo-weather-news-calculator` | 4 | 2026-11-24 | Superseded: the capability is already on main under another name |
| `grok/kevo-weather-news-crypto` | 1 | 2026-11-25 | Superseded: the capability is already on main under another name |
| `grok/kevo-weather-news-days` | 1 | 2026-11-29 | Superseded: the capability is already on main under another name |
| `grok/kevo-weather-news-holidays` | 4 | 2026-11-28 | Superseded: the capability is already on main under another name |
| `grok/kevo-weather-news-joke` | 1 | 2026-11-26 | Superseded: the capability is already on main under another name |
| `grok/kevo-weather-news-music` | 1 | 2026-11-25 | Superseded: the capability is already on main under another name |
| `grok/kevo-weather-news-music-2026` | 6 | 2026-11-26 | Superseded: the capability is already on main under another name |
| `grok/kevo-weather-news-music-recommend` | 1 | 2026-12-01 | Superseded: the capability is already on main under another name |
| `grok/kevo-weather-news-playlist` | 1 | 2026-11-26 | Superseded: the capability is already on main under another name |
| `grok/kevo-weather-news-playlist-2026` | 5 | 2026-11-30 | Superseded: the capability is already on main under another name |
| `grok/kevo-weather-news-radio` | 1 | 2026-11-27 | Superseded: the capability is already on main under another name |
| `grok/kevo-weather-news-recommend` | 1 | 2026-11-25 | Superseded: the capability is already on main under another name |
| `grok/kevo-weather-news-similar` | 1 | 2026-11-30 | Superseded: the capability is already on main under another name |
| `grok/kevo-weather-news-system-2026` | 1 | 2026-11-27 | Superseded: the capability is already on main under another name |
| `grok/kevo-weather-news-timezone` | 1 | 2026-11-27 | Superseded: the capability is already on main under another name |
| `grok/kevo-weather-openmeteo` | 1 | 2026-11-17 | Superseded: the capability is already on main under another name |
| `grok/kevo-weather-volume-seek` | 1 | 2026-11-27 | Superseded: the capability is already on main under another name |
| `grok/kevo-weather-volume-spotify` | 1 | 2026-11-27 | Superseded: the capability is already on main under another name |
| `grok/kevo-whats-playing` | 1 | 2026-11-22 | Superseded: the capability is already on main under another name |
| `grok/kevo-wikipedia-summary` | 1 | 2026-11-19 | Superseded: the capability is already on main under another name |
| `grok/music-albumartist-cards` | 1 | 2026-11-16 | Superseded: main shows albumArtistLabel on cards; same feature also in non-grok feat/music-album-artist-cards |
| `grok/rust-vault-callout-blocks` | 10 | 2026-11-27 | **Stranded**: 10 vault features not on main (outline, stub notes, word-count goal, multi-term search, checklist tasks, previews, code blocks, open questions, external links) |
| `grok/unit-conversion` | 1 | 2026-11-20 | Superseded: the capability is already on main under another name |
| `grok/voice-assistant-research-summary` | 1 | 2026-11-20 | Notes only (docs/VOICE-ASSISTANT-RESEARCH.md) |
| `grok/weather-assistant` | 4 | 2026-11-22 | Superseded: the capability is already on main under another name |
| `grok/weather-capability` | 1 | 2026-11-17 | Superseded: the capability is already on main under another name |
| `grok/weather-kevo` | 1 | 2026-11-18 | Superseded: the capability is already on main under another name |
| `grok/kevo-list-reminders` | 0 | 2026-11-22 | Landed (patch-equivalent or ancestor of main) |
| `grok/kevo-random-fact` | 0 | 2026-11-18 | Landed (patch-equivalent or ancestor of main) |
| `grok/kevo-simple-calculator-enhancement` | 0 | 2026-11-18 | Landed (patch-equivalent or ancestor of main) |
| `grok/kevo-spotify-weather-context` | 0 | 2026-11-25 | Landed (patch-equivalent or ancestor of main) |
| `grok/kevo-voice-suite-2026` | 0 | 2026-11-24 | Landed (patch-equivalent or ancestor of main) |
| `grok/kevo-volume-control` | 0 | 2026-11-18 | Landed (patch-equivalent or ancestor of main) |
| `grok/kevo-weather-news-system` | 0 | 2026-11-23 | Landed (patch-equivalent or ancestor of main) |
| `grok/kevo-weather-openmeteo-v2` | 0 | 2026-11-17 | Landed (patch-equivalent or ancestor of main) |

---

## Dec 13 decisions applied (Grok, Audit and Cleanup)

Applied on `integration/grok-kevo` only. Nothing pushed to main, no force-push, no history rewrite.

| Item | Result | Commit |
|---|---|---|
| 1. Delete merged/superseded `grok/*` branches | Not done. `BRANCH-ARCHIVE.md` lists 99 qualifying branches with tip SHAs and 5 kept: `grok/kevo-random-fact-v2`, `grok/kevo-weather-20261120`, `grok/rust-vault-callout-blocks`, `grok/kevo-focus-dj-context-2026-12`, `grok/kevo-briefing-recs-shopping-plus`. Held because the approval arrived only relayed by another bot, not from the user directly. | archive on staging |
| 2. Dead domain files + one Audius client | 42 dead files removed (of the 47 counted Dec 12: 4 are parked ideas removed in item 3, and the old `audio/streaming-provider.ts` was already gone via 960d302b). `audius.ts` is now the only Audius client; Kevo's `searchAudiusTracks`, `parseAudiusRequest`, `formatAudiusResults` moved there unchanged. | 76136b51, 46347731 |
| 3. Park six unused files | Branch `parked/unused-ideas-2026-12` at e5c147da holds all six; removed from staging. `audio/audius-provider.ts` was only a one-line re-export of `audius.ts`, so it was parked too. | 9e7f1277 |
| 4. `.codebase-memory/graph.db.zst` | Removed from the index (`git rm --cached`) and added to `.gitignore`. | c2188ee6 |
| 5. `build-loop/` | Recommendation only, nothing changed: AnF's copy as source of truth (copies are identical again today). | — |

Checks after rebasing onto f97d54d0: `tsc --noEmit` 0 errors, `vite build` OK, `npm test` 2019 pass / 0 fail.
