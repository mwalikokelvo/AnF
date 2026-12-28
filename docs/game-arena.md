# Game Arena

Make a multiplayer game by command, from original templates. Dashboard
panel: **Game Arena — make a multiplayer game by command**.

## Build by command

Examples:

- `make a 4 player space collect game to 10 with 4 walls`
- `ocean dodge survive 60 seconds`
- `neon arena tag battle, 2 players, first to 5`
- `big meadow collect, many orbs, fast`

Words choose the template (collect orbs / dodge hazards / arena tag),
theme (meadow / space / ocean / neon), seats (2–8, bots fill empty
seats), target score, duration, arena size, walls, orb/hazard counts
and speed. Move with arrow keys / WASD or the touch pad. Sound is on by
default (WebAudio bleeps + soft ambient) with a mute button.

## Multiplayer, honestly

- **Host on this device** — lobby join code, other AnF windows/tabs on
  the *same device and browser profile* join with the code
  (BroadcastChannel). The host window runs the authoritative 20 Hz tick
  and broadcasts state; guests send inputs only.
- **LAN server** — real other-device play on your Wi-Fi. On one
  computer run `node scripts/games/game-server.mjs` (Node 22.6+,
  zero dependencies), then in the panel create/join with
  `ws://<that computer's LAN IP>:8787` plus the lobby code. The server
  is authoritative and sends every client the same winner receipt.
- No internet multiplayer, no accounts, no ads. The panel only
  connects to private/LAN addresses on port 8787 (checked before
  connecting; the app CSP scopes the port, the panel check scopes the
  address). CSP cannot express private CIDR ranges in a host-source,
  so `connect-src` carries `ws://*:8787` — narrowed to the ws scheme,
  the game port and `connect-src` only — and every connect is gated
  first by a strict parsed-private-IP check (public IPs and all DNS
  names are refused before any socket is created). The server binds all interfaces on its computer, so anyone
  on the LAN who learns a lobby code can try to join — codes are
  crypto-random, joins are throttled, and connections, lobbies and
  messages are capped. Do not port-forward it.

## Adjacent, built in

- **Level editor by command** — `add 4 walls, 12 orbs, 2 hazards,
  bigger`, tap-to-place walls on the arena, level JSON export/import.
- **Leaderboard** — wins/games/best score per human player, stored on
  this device only and labelled as such.
- **Replay + clip export** — every finished match records frames;
  watch the replay, export/import replay JSON, or export a WebM clip.
  The clip always carries the game sound track, even if live sound is
  muted — an exported clip is never silent.
- **Winner receipt** — scores, ticks and state hash; save it to
  today's log from the panel.

Code: `shared/domain/game-arena.ts` (engine/templates/command),
`windows/src/workspace/game-arena-panel.ts` (UI/transports/sound),
`scripts/games/game-server.mjs` (LAN server),
`windows/tests/game-arena.test.ts`,
`scripts/app-qa/game-arena.mjs` (synthetic desktop+mobile QA).
