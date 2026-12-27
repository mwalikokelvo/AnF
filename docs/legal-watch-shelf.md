# Legal Watch Shelf

Dashboard panel: type a movie / TV / anime title, get ranked legal
routes, open the official site. The honest version of "cancel
everything and watch free": free means your own shelf, ads, an antenna, a library card, or public
domain — never an unofficial aggregator. Unofficial aggregators are
never bundled, linked, or opened by the app.

- **Routes** (`shared/domain/legal-watch.ts`, 23 providers, every legal
  route class ranked owned-first to paid-last): your own shelf
  (discs/bought downloads/your files, fully offline), free with ads or
  broadcast (Tubi, Pluto TV, The Roku Channel, Plex free section,
  RetroCrush for classic anime, official YouTube uploads, antenna TV,
  PBS), free with a participating library card (Kanopy, hoopla) or a
  school/institution library, public domain (Internet Archive — check
  the item licence before keeping a copy), creator-direct (official
  channel/Patreon), rent/buy per title (Apple TV, Prime Video,
  Fandango at Home), and official paid subscriptions last (Netflix,
  Disney+/Hulu, Max, Paramount+/Peacock, Crunchyroll, HIDIVE). Each
  route states its real cost and offline truth; downloads are only
  ever where a service or licence allows. Catalogues rotate by
  licence and region; no legal free service guarantees a specific
  current title.
- **Opening**: official hosts only (allowlist in code). Deep search
  links only where proven (Archive, YouTube); elsewhere the panel
  opens the official site and copies the title for its search box.
  Availability changes by licence and region — the official title
  page is the final check, and the panel says so.
- **Watchlist journey**: want → watching → done (tap the status),
  plus find-routes and remove per title. **Subscription audit**: local storage only
  (`anf-legal-watch-v1`); the audit shows monthly/yearly totals and
  what cancelling subscriptions not used this month would save.
  Nothing is fetched, synced, or sent anywhere by the panel.
- Tests: `windows/tests/legal-watch.test.ts` (7) + synthetic QA
  `scripts/app-qa/legal-watch.mjs` (desktop+mobile screenshots,
  anime route + watchlist + audit asserted). Device UNVERIFIED.
