# Windows Quiet

Home panel + shared core (`shared/domain/windows-quiet.ts`) guiding the
user through the Windows settings that nag, watch, and linger.

## What it covers, labelled by source

- **Shown in the studied video** (Dec 2026 short-form, "three things
  Microsoft does not want you to disable"): Start tips/app
  recommendations off, optional diagnostic data off, Edge Startup
  boost off, Edge background-after-close off, and the claim that Edge
  cannot be fully uninstalled (checked: substantially true, it is a
  system component; background-off is the lever).
- **Same creator, other video**: activate a window by hovering
  (Ease of Access) — offered as a choice, with the annoyance named.
- **Microsoft docs, same Settings pages**: improve inking/typing,
  personalized offers/tailored experiences, advertising ID, app-launch
  tracking, delete collected diagnostic data, Edge in Startup apps,
  restartable apps at sign-in.
- **Comment claims, checked**: third-party debloat scripts (caution;
  AnF runs none), switch to Linux (honest trade), toggles re-enabling
  after updates (drift check names what flipped back).

## Honest floors

- Required diagnostic data cannot be turned off on Windows Home/Pro.
- Personalized-offers off reduces targeting, not necessarily ad count.
- Edge opens slower without Startup boost; background extensions stop
  when Edge closes.

## Rules

AnF flips no Windows setting itself and runs no debloat script. The
user flips each toggle in Settings (exact path + copyable deep link
per row) and marks it; marks stay in localStorage on the device. The
own-app audit (`auditOwnApp`) holds every family app to the same three
promises: no unasked recommendations, no telemetry, nothing running
after close.

Tests: `windows/tests/windows-quiet.test.ts` (8). Synthetic QA:
`scripts/app-qa/windows-quiet.mjs` (desktop+mobile screenshots).
UNVERIFIED on the user's laptop; no release triggered.
