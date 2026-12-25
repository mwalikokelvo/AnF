# Bot fleet health receipt

Dashboard panel (**Bot fleet health receipt**) that judges a pasted bot
roster snapshot locally and exports a receipt. It contacts no live fleet,
network, or account; unknown stays unknown.

## Roster shape (JSON array, or `{"bots": [...]}`)

```json
[{
  "name": "Master", "model": "auto:mausbot",
  "workspacePath": "bots/master", "promptChars": 4200, "skillsCount": 0,
  "briefAck": true, "appsLocked": true,
  "routine": { "cron": "48 6 * * *", "tz": "America/Chicago",
               "nextRun": "2026-12-26T12:48:00Z", "paused": false },
  "lastRunStatus": "completed", "lastRunAt": "2026-12-25T12:48:00Z"
}]
```

Fields outside this shape (tokens, keys, webhook URLs) are dropped by the
whitelist parser and never reach the receipt. Cap: 200 bots.

## Verdicts

- `healthy` — nothing flagged (a paused routine is noted, not failed).
- `stale-path` — no workspace path, a retired/archived-looking path, or
  outside the expected root when one is set.
- `wrong-tz` — routine timezone is not the expected one
  (default `America/Chicago`).
- `no-ACK` — the bot has not acknowledged its brief; setup is unproven.
- `oversized-prompt` — prompt/brief over 12,000 chars.
- `needs-attention` — wrong model chain (default `auto:mausbot`), apps
  unlocked, failed/never run, overdue or missing next run, duplicate
  name, or more than 20 skills.

Primary verdict is the most severe flag; every issue is listed. The
receipt (Markdown download, save to today's log, or JSON from the domain
API) leads with the snapshot-only honesty line.

A synthetic 14-bot roster (10 healthy, one of each named failure) loads
from the panel for a demo. Code: `shared/domain/fleet-health.ts`,
`windows/src/workspace/fleet-health-panel.ts`; tests
`windows/tests/fleet-health.test.ts`; QA `scripts/app-qa/fleet-health.mjs`.
UNVERIFIED against any real fleet export and on device.
