# CONTEXT — AnF (root routing)

Folder structure is the architecture: this file routes, it stores
almost nothing. Read `AGENTS.md` for working rules first, then only
the tree you touch.

| Need | Go to |
|---|---|
| Working rules, gates | `AGENTS.md`, `ARCHITECTURE.md` |
| Live coordination | `COORDINATION.md`, `HANDOFF.md` |
| Core code | `_core/`, `crates/`, `android/` |
| Contracts | `contracts/` |
| Docs/design | `docs/`, `design/` |

Stage-folder workspaces (numbered stages, per-stage `CONTEXT.md`
contracts with working/reference inputs, outputs, check, human
gate; walk-test validator; context router) are the shared core in
KevoRoom `kevoroom/stagefolders.py` — AnF consumes that contract,
never a copied fork. In-app scaffold surface: spine queue card
`shared-stagefolders-anf-slice`, device UNVERIFIED until proven.
