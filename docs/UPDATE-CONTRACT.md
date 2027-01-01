# Update contract

How an Always&Forever app may notice, fetch and offer a newer release. Written
in AnF first, to be copied into AnFBooks and AnFSpanish when they grow an update
check — the point is that no app ever invents its own shapes again.

Why this file exists: AnF's checker filtered for `windows-v*` tags and skipped
prereleases, while `.github/workflows/release.yml` has always published plain
`vX.Y.Z` prereleases. The checker was well built, well tested against invented
fixtures, and could never find a release. A contract, plus a test that reads
the workflow, is the fix that keeps that from recurring silently.

## The rules, every app

1. **Checking is automatic, acting is not** (user, Dec 22, 2026, replacing
   the earlier tap-only check): the app checks GitHub's public API on launch,
   on close (window hidden to the tray, app backgrounded) and every 6 hours
   and pops the update screen up by itself — version, date,
   What's new as at most 3 brief plain bullets (<=240 chars) for this
   platform only (markdown/HTML stripped; other platforms' sections and
   lines and download/checksum/licence/asset walls dropped; a line naming
   this platform is kept),
   the download size, and the install-over warning — with
   **Download now / Remind me later (snooze 24 hours) / Skip version** (a newer
   version still pops). A failed check — offline, rate-limited, malformed —
   is silent and never blocks use. No silent download, no auto-install, no
   new permissions, no telemetry, no account. CI releases still run only on
   the user's tap. Note the endpoint: AnF publishes prereleases, which
   GitHub's `/releases/latest` excludes, so the check reads the releases
   list and applies the tag rules below; `/latest` would never fire.
   A manual **Check for updates** click in Settings always
   answers honestly — newer release, latest already, ahead, no verified
   file for this device yet, or could not check — even for a version the
   automatic popup was told to skip or remind about later. With no
   verified file, Download is shown disabled with the reason up front,
   never a browser reroute. Decluttered detail (filename, checksum,
   publisher, previous version, full notes) stays folded under a labelled
   Details disclosure, never deleted.
2. **Download and open stay separate taps**: Download now downloads **inside
   AnF** (user, Dec 28, 2026: one click, download starts in-app, never a
   browser/Hugging Face reroute) — the button carries the size, a real
   progress panel shows at once with measured bytes, Pause/Cancel keep the partial and Resume
   continues it (Range), a free-space check refuses plainly before bytes
   move, and SHA-256 must match before anything is offered. Opening the
   installer is its own tap after verification. The app never runs what it
   downloaded.
3. **Tag is `vX.Y.Z`, or a preview of it** — three numeric parts, no prefix,
   no leading zeros. Drafts are never offered. Prefixed tags (`anf-test-v*`
   and any legacy shape) and non-preview suffixes (`-beta`) are never
   offered, whatever their numbers say. A preview prerelease carries a
   suffix with a `preview` identifier (`v0.1.67-christmas-preview.2`,
   published by the same workflow with base-version asset names so the
   proper tag is not burned) and **is** offered, labelled with its full
   preview name, to installs older than it — the newest preview wins
   (`preview.2` over `preview`), and the plain release of a base always
   beats a preview of it. Every build reports the plain base version, so
   the release workflow stamps the full shipped identity into the binary
   (`ANF_BUILD_IDENTITY`: `0.1.67` or `0.1.67-christmas-preview.2`) and the
   first check persists it on the device: a preview install is offered the
   plain release of its base (and a later preview of it), a plain install
   is never offered its own base again, and skipping a preview does not
   skip the plain release of its base. Installs from before the stamp are
   unknown-identity: the automatic check offers them the plain release of
   their base (no marker is burned at check time; Remind me later /
   Skip version govern repeats, and a manual check always answers
   honestly) and never a same-base preview. (Until Dec 26, 2026
   previews were invisible to the checker, so the newest publishes could
   never be detected — the user's "did the update detection really work?"
   was answered no for previews, yes for plain releases.)
4. **Prerelease policy is stated per app**, below, and follows what the
   workflow actually publishes. Changing publishing semantics is the user's
   call, never a side effect of a checker fix.
5. **Asset names are a contract.** The checker matches exact templates per
   OS/arch, never substring or glob guessing, and never offers `-debug`,
   `-unsigned`, `-debug-signed` or portable files. Any other OS/arch, a missing
   file, an unfinished upload, a missing or malformed digest, or a download
   address that is not exactly the project's own for that tag and file degrades
   honestly to "no verified file for this machine yet" in-app — never a
   guessed file, never a browser/download-page reroute.
6. **Size is shown before any download tap.** Installers are 100 MB to
   hundreds of MB; a silent or unlabelled download is a data-plan incident.
7. **SHA-256 is verified before the file is offered to open.** Stream to a
   versioned `.part` under a hard cap at the asset's exact size, hash while
   streaming, delete the `.part` and say so on any size or hash mismatch, and
   only then place it under its final name by hard-linking, never renaming: a
   Unix rename silently replaces a target that appeared mid-download, and an
   exists-check first still leaves a race. Linking refuses atomically if the
   name is taken. An existing versioned installer is never overwritten; a
   same-named file already on disk is offered only if it hashes to exactly
   this release's file. What is remembered is path, exact size and digest
   together, and the bytes are re-hashed immediately before opening — a file
   changed, swapped or deleted after verification is refused in plain words,
   because the Downloads folder is writable by anything.
8. **Say what the hash proves.** A checksum fetched from the same GitHub
   release as the file proves the download was not truncated or corrupted. It
   does not prove the repo or account was not compromised, and an unsigned
   Windows installer has no publisher identity to check. The short words are
   "Downloaded and checked", never "safe"; the folded Details name
   the SHA-256 and what it does and does not prove. On Android, install-over's same-signer
   rule is the stronger identity check.
9. **Install-over guidance in the app, at the moment it matters** — not only in
   release notes the user may never open — and correct for the system asking.
10. **Keep-previous, honestly scoped.** Versioned filenames mean the prior
    installer stays on disk, and the previous version is named as text in
    the folded Details (no browser link). No app promises that downgrading
    preserves data; that is untested everywhere.
11. **Ahead is named.** An installed version newer than the latest release is
    told so ("You have 0.1.67; the latest published release is 0.1.66"), never
    called "the latest published version".
12. **A contract test reads the release workflow** and asserts the tag and
    asset-name templates the checker expects still appear in it. Drift fails in
    CI, not on the user's machine. Fixtures use the real published shapes.

Deliberate shortcuts, named: a machine with no verified file for its OS/arch
is told so in-app and offered nothing to download — never rerouted to a
browser or download page; installing itself is always the operating
system's step (Windows/Linux installer, Android installer) and stays the
user's tap there.

## AnF

- Workflow: `gh release create "$TAG" … --prerelease`, where `$TAG` is
  `v<version>` from the check job. So for AnF a strict `vX.Y.Z`
  **prerelease is the release channel** and is accepted; a preview version
  (`0.1.67-christmas-preview.2`) publishes under its full preview tag with
  base-version asset names and is offered, labelled preview, to installs
  older than the base version (rule 3). If the
  user would rather drop `--prerelease`, that is one line in the workflow, one
  line here, and the contract test updated in the same PR — flagged, not
  decided here.
- Files the desktop app may offer, exact names from `release.yml`:
  - Windows x86_64: `AnF-Windows-{version}-setup.exe`
  - Linux x86_64: `AnF-Linux-{version}-x86_64.AppImage`
  - Anything else: no in-app download offered. The `.deb`, `.rpm` and
    portable zip are never offered by the popup.
  - Android: the same popup, picking exactly `AnF-Android-{version}.apk`
    (never `-debug`/`-unsigned`) with a digest present. Download now downloads
    that exact file **inside AnF** (progress, Pause/Resume, free-space
    check), verifies its SHA-256 against the release digest, and only then
    offers "Install update (Android installer)" — Android's own installer,
    over the existing app, never uninstall first. Android may first ask the
    user to allow AnF to install updates (REQUEST_INSTALL_PACKAGES, an OS
    setting, labelled as such); install-over's same-signer rule still
    applies. No browser is opened for the update file.
- Verified against reality on Dec 17, 2026: live `v0.1.66` and `v0.1.65` are
  published prereleases carrying `AnF-Windows-0.1.66-setup.exe` (99,757,037
  bytes, with GitHub's `sha256:` digest), a portable zip, a debug APK beside the
  real APK, and no Linux file at all — so Linux honestly gets no in-app download for that
  release. The Linux names above come from the workflow's matrix check and
  publish list, not from a release that has shipped yet.
- Guidance: Windows — quit from the tray first, the installer keeps data, do
  not uninstall first, Windows may warn it does not know the publisher.
  Linux — quit first, open the AppImage, data kept.
- Implementation: `windows/src-tauri/src/updates.rs` (selection, artifact pick,
  verified download, contract test), `windows/src/workspace/updates.ts`
  (panel + desktop popup wiring), `windows/src/workspace/update-popup.ts`
  (shared popup, semver, skip/snooze persistence, Android pick) and
  `android/web/main.ts` (Android check; the Java bridge opens only the exact
  contract APK address, preview tags included).
  The download command re-asks GitHub and proceeds only if the contract pick is
  still exactly the file, size and digest the user saw, so no address is ever
  taken on the front end's word; "Open installer" can open only the file
  verified in that session, re-hashed at the moment of the tap.

## Not yet, deliberately

- AnFBooks Android in-app install (install permission, unknown-sources flow, a
  private library at stake — device-only verdict; do it second, on the existing
  verified-model-download pattern, with the install-over warning in-app).
- AnFSpanish native updates (a ~342 MB APK argues for content packs first).
- Pinned Android certificate fingerprints in CI (small separate PR, all repos).
- AnFRoom: no releases, the PWA already picks up fixes on reload.

UNVERIFIED until real devices say so: a real Windows install over the existing
app (tray quit, SmartScreen, data kept), the Linux AppImage path, Downloads
resolution on the user's laptop, full-disk wording in the wild, and a future
release carrying a digest on every asset (observed on the current ones).
