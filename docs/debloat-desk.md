# Debloat Desk

Check → review → apply, with readback proof. Open the app, see what
Windows is doing, decide for yourself what stays. Nothing is applied
just because the panel was opened.

## The journey

1. **Check this PC** — reads the catalogue's registry values and the
   installed Store-app list. Nothing is changed while it looks.
2. **Review** — rows are grouped *Available changes* / *Already
   applied — tick to restore defaults* / *Ignored*, then by category
   (Ads, AI, Edge, Privacy, Explorer, Taskbar, Appearance, Gaming,
   System, Updates). Selecting a row explains it in plain words and
   shows the exact registry path, value, apply data and restore data.
   Search filters while ticks stay ticked, so a selection can be
   collected across several searches. Variant rows (search box
   hide/icon, dark/light) untick each other.
3. **Apply** — Windows asks you to confirm each change one by one in
   its own dialog (No skips that item); every write is read back; the
   report says what worked, what failed (including which rows need
   AnF run as administrator), the value before each change (the undo
   receipt), and what needs an Explorer or full restart. A failure
   halts the rest of the batch — later items are reported not
   attempted, never applied silently after an unknown. Nothing
   restarts on its own; an Explorer restart is offered as its own
   tap. The report is saved to today's log.

Settings with a documented default can be put back from *Already
applied*. Uninstalled apps are the exception: removal asks a second
time, says there is no undo, and protected / framework / resource /
non-removable packages cannot be selected at all. Apps are never
ticked by default; known bloatware candidates are only marked.

Applying asks for a restore point first by default: **Create
restore point first** (administrator) creates one and verifies a
fresh point actually exists — Windows throttles creation and can
report success without making one, which is reported as failure.
Applying without one needs an explicit second confirmation; it
never happens silently.

## Safety shape

- The native side (`windows/src-tauri/src/debloat.rs`) carries the
  exact catalogue table (id + path + value name + apply/restore
  values). An arbitrary value under an allowlisted key is refused;
  there is no general registry or shell command for a script in an
  AnF window to abuse, and persistence values (Run, RunOnce, Winlogon
  logon values, …) are not in the table.
- Every native mutation first shows a native Windows confirmation
  naming that one exact target, defaulting to No: settings are
  confirmed per item (a whole-batch dialog could overflow and hide
  targets), as are app removal, Explorer restart and restore
  point. That one answer is the grant for that one item; it is
  never stored or reused, and no panel script can answer it.
  Duplicate or conflicting requests in one batch are refused, and
  a missing native result is a failure, never a silent success.
- Check is a dry run: it only reads. Ticked rows are a proposal;
  apps are never pre-ticked, not even by an imported profile, and
  unreadable rows cannot be ticked at all. If the native scan
  fails on a real PC the panel says so — it never downgrades to
  the fixture and mixes pretend rows with real changes.
- Fail closed on the unknown: a registry read that fails for any
  reason other than "not found" (access denied, unsupported type,
  unparseable output) is an error, stops that write before it starts,
  and can never read back as success. Delete failure is accepted
  only when the value was already absent, and the checked readback
  must still confirm absence.
- Machine-wide rows fail honestly without administrator rights
  instead of pretending.
- A Store-app package name reaches PowerShell through an environment
  variable, never interpolated into a script, and protected packages
  are refused natively as well as in the panel.
- Off Windows or in a plain browser, the same journey runs against a
  clearly labelled fixture PC. It is never presented as your machine.

## Profiles, plugins, portable export

- **Profile**: plain JSON `{name, tweaks: [entryIds], apps:
  [packageFamilies]}`. "Save this PC as a profile" records the state
  the PC reached (every applied entry), not only what one run
  changed; the app list can only hold what a run removed, because an
  app already gone is invisible to the inventory. Hand the file to
  the next machine and its settings check arrives ticked; its apps are
  listed for hand-ticking, never pre-ticked. Ignored entries can
  never be ticked, so a profile cannot apply one behind your back.
- **Plugin**: a plain JSON array of entries in the catalogue shape.
  An entry whose id already exists replaces the built-in one, so a
  plugin can correct an entry instead of only adding. A file that
  cannot be read is one missing plugin, not a crash. Plugin entries
  are not in the native catalogue table, so they can be reviewed and
  exported as a .reg file, never read or applied directly.
- **.reg export**: the ticked selection as a portable registry file
  to carry to another PC, review, and merge by hand.
- **AI explanations**: off by default. Turning them on shows the
  exact payload for the selected entry (its name and technical
  details only — never a scan of the PC); AnF sends nothing by
  itself.

## Honest limits

- Required diagnostic data cannot be turned fully off on Windows
  Home/Pro; the catalogue sets the required level and says so.
- Windows moves settings between builds; a value that works today
  can be ignored tomorrow. Readback failure is reported, not hidden.
- Classic Win32 program uninstall is not offered; only Store apps
  for the current user. A classic program means its maker's
  uninstaller, which AnF does not launch behind your back.
- UNVERIFIED on a real Windows laptop until the owner runs it:
  registry read/write, administrator rows, and app removal.
