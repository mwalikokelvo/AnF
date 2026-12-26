# Connector gateway (local-first)

One door to many apps, without handing the house keys to a hosted
middleman. Original slice from a Dec 25, 2026 study round (Jarvis-style
assistant + one-connector-to-many-apps pattern).

Three meta-tools, pure stdlib, no network, no accounts:

- `discover(query)` — find actions across enabled connectors by plain
  words, ranked.
- `plan(connector, action, source=..., private=..., ears_confidence=...)`
  — the gate: reads run; writes/sends/deletes confirm; a voice command
  alone never sends or deletes; unsure ears ask first; private work is
  blocked from hosted connectors unless the user opted that connector in.
- `receipt(plan, ok=..., detail=...)` — every executed plan leaves proof.

Execution stays with the host app; this module only decides what may
run. Wake/ears/local tie-in: the voice path is a first-class source with
its own confidence gate, and locality is declared per connector so the
assistant can say plainly when data would leave the device.

Tests: `python3 -m unittest test_connector_gateway -v`
Status: core logic + tests only; host wiring and device proof pending.
