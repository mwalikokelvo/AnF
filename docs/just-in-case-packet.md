# Just-in-case packet (locator/checklist only)

A guided set of questions on the dashboard so family can find people,
things, accounts that exist, and where the original documents live.
Eight sections (who to call, where things are, accounts, documents
checklist, wishes, people and pets, digital life, notes); the user
chooses which sections print/export.

- **Not legal drafting or advice.** The documents checklist records
  existence and location only (present / missing / unknown) for will,
  beneficiary designations, power of attorney, healthcare directive,
  insurance, and identity documents. Every printed/exported page is
  labelled "Locator summary, not a legal document".
- **Local only.** Answers live in this device's local storage
  (`anf-just-in-case-packet-v1`). Nothing is synced, bundled, uploaded,
  or sent to any model. Export/print happens only on the user's tap.
  Local browser storage is not an encrypted vault. The two-tap removal
  verifies the local record is absent before confirming; a failed or
  unreadable store is reported honestly. A corrupt (unparseable) record
  blocks editing/preview so it is never silently overwritten, and the same
  two-tap removal deletes that exact record. Printed and exported copies
  are separate and are not removed by this action.
- Prompts ask for names/institutions/locations, never passwords,
  passcodes, or full account numbers.
- Pure logic in `shared/domain/just-in-case-packet.ts`; panel in
  `windows/src/workspace/just-in-case-panel.ts`; fixture tests in
  `windows/tests/just-in-case-packet.test.ts` (chosen sections exact,
  checklist correct, zero network calls, delete verified).
