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

## Queued

(empty — previous items Done on staging or main; see main for history)

## Done recently

- Spoken last note edited: voice "what was the last note I edited" or "last note" reports the name of the most recently modified note from the vault. Status: Done on integration/grok-kevo (Grok (Builder), Dec 30). UNVERIFIED on a real desktop.
- Spoken note count: voice "how many notes do I have" reports the count. Status: Done on integration/grok-kevo (Grok (Builder), Dec 30). UNVERIFIED on a real desktop.
- Spoken battery percent: extended existing battery request to catch "battery percent". Status: Done on integration/grok-kevo (Grok (Builder), Dec 30). UNVERIFIED on a real desktop.
- Spoken sunrise and sunset: already present in jarvis-voice-agent.ts (fetchSunTimes). Status: already on staging.


## In flight

(none)

## Done recently

(many voice features landed on staging; see git log)

## Proposed by Grok (Builder) Dec 30 2026 (queue empty — waiting for claim)

- Spoken next alarm: voice "when is my next alarm" or "what is the next alarm" reports the soonest upcoming alarm time and label.
  - Outcome: Replies with the next alarm from the existing reminder store; none is stated clearly.
  - Pass/fail: Synthetic alarm at 7 AM replies "Your next alarm is at 7 AM."; empty replies "You have no alarms."; no write.
  - Research: Existing kevo-alarm.ts and firstAlarmTomorrow; Alexa "when is my next alarm". Local only. Cite in PR.
  - Interview: none — read-only on existing alarms.
  - Real example/taste: the user's calm local preference; short reply "Your next alarm is at 7 AM."

- Spoken shopping list count: voice "how many items on my shopping list" reports the number of items.
  - Outcome: Replies with the count from the existing shopping list store; zero stated.
  - Pass/fail: Synthetic 4 items replies "You have 4 items on your shopping list."; empty replies "Your shopping list is empty."; no write.
  - Research: Existing kevo-shopping.ts listShoppingList; Alexa shopping list. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "You have 4 items on your shopping list."

- Spoken current playlist name: voice "what playlist is this" or "what playlist am I listening to" reports the name if one is active.
  - Outcome: Replies with the playlist name from Music Hub state or "No playlist is playing."; no change.
  - Pass/fail: Synthetic active "Chill Mix" replies "This is the Chill Mix playlist."; none replies clearly; no write.
  - Research: Existing playlist and Music Hub state; Alexa "what playlist is this". Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "This is the Chill Mix playlist."
