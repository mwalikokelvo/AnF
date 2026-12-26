# Legal Watch Shelf

Dashboard panel: type a movie / TV / anime title, get ranked legal
routes, open the official site. The honest version of "cancel
everything and watch free": free means ads, a library card, or public
domain — never an unofficial aggregator.

- **Routes** (`shared/domain/legal-watch.ts`, 10 providers): free with
  ads (Tubi, Pluto TV, The Roku Channel, Plex free section, RetroCrush
  for classic anime, official YouTube uploads), free with a
  participating library card (Kanopy, hoopla), public domain (Internet
  Archive — check the item licence before keeping a copy), official
  paid last (Crunchyroll). Each route states its real cost and offline
  truth; downloads are only ever where a service or licence allows.
- **Opening**: official hosts only (allowlist in code). Deep search
  links only where proven (Archive, YouTube); elsewhere the panel
  opens the official site and copies the title for its search box.
  Availability changes by licence and region — the official title
  page is the final check, and the panel says so.
- **Watchlist + subscription audit**: local storage only
  (`anf-legal-watch-v1`); the audit shows monthly/yearly totals and
  what cancelling subscriptions not used this month would save.
  Nothing is fetched, synced, or sent anywhere by the panel.
- Tests: `windows/tests/legal-watch.test.ts` (5) + synthetic QA
  `scripts/app-qa/legal-watch.mjs` (desktop+mobile screenshots,
  anime route + watchlist + audit asserted). Device UNVERIFIED.
