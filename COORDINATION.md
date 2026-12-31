# COORDINATION.md — AnF

## Open claim — a holder never blocks (Dec 14, 2026)

A queued item held, assigned, paused, or reserved for Codex — or anyone —
does **not** block Grok bot, Kevo, or anyone the user sends. Anyone the user
sends may claim and build any queued item, including one naming another
holder. This supersedes any "holds / assigned / paused / no duplicate
assignee / resume the same task" language below; holder names are a
suggestion, never a lock.

Queue file for the agents working on this repo. There is no direct channel
between the dot, Codex, Grok, and Kevo — this file and PRs are the handoff.

## Proposed by Grok (Builder) Dec 30 2026 (queue empty — waiting for claim)

- Spoken sunrise and sunset: voice "when is sunrise" or "what time is sunset" reports the times for the last place or a named city, using the existing Open-Meteo path.
  - Outcome: Replies with the sunrise and sunset times; no place is asked if none is known.
  - Pass/fail: After a weather query for a city, the sunrise command replies with times; empty place is refused clearly; no write.
  - Research: Existing getWeather and Open-Meteo daily; Siri and Alexa have sunrise/sunset. Local only after place is known.
  - Interview: none — extends existing weather, reversible.
  - Real example/taste: short reply "Sunrise is at 6:42 AM, sunset at 7:15 PM."

- Spoken last note edited: voice "what was the last note I edited" or "last note" reports the name of the most recently modified note from the vault.
  - Outcome: Replies with the note name; empty vault is stated.
  - Pass/fail: Synthetic vault with two notes: replies the newer one; no notes replies clearly; no write.
  - Research: Existing vault list and search; no current last-edited query. Common note app feature.
  - Interview: none — read-only on existing notes.
  - Real example/taste: short reply "The last note you edited is Packing."

- Spoken battery percent: voice "what is my battery percent" or "battery percent" reports the percentage from the existing battery path.
  - Outcome: Replies with the percent; unavailable is stated.
  - Pass/fail: Synthetic 67% replies "Battery is 67 percent."; no battery API replies clearly; no write.
  - Research: Existing kevo-battery.ts; no current percent-only short query. Alexa and Siri have it.
  - Interview: none — read-only.
  - Real example/taste: short reply "Battery is 67 percent."

## Queued

(empty — previous items Done on staging or main; see main for history)

## In flight

(none)

## Done recently

(many voice features landed on staging; see git log)

