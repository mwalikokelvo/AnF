"""Local-first connector gateway: one door, many apps, honest gates.

Lesson adopted (original implementation): a single gateway with a few
meta-tools (discover / plan / receipt) beats wiring every app into the
assistant by hand. The twist that keeps it ours: connectors declare
whether they run on this device or on someone else's server, private
work never silently leaves the device, and a voice command alone can
never send or delete anything.

Pure stdlib, no network, no accounts. Execution itself is left to the
host app; this module only decides what may run and writes the receipt.
"""
from dataclasses import dataclass, field

RISKS = ("read", "write", "send", "delete")
LOCALITIES = ("local", "hosted")


@dataclass(frozen=True)
class Action:
    name: str
    risk: str  # one of RISKS
    summary: str

    def __post_init__(self):
        if self.risk not in RISKS:
            raise ValueError(f"unknown risk {self.risk!r}")


@dataclass
class Connector:
    name: str
    locality: str  # "local" (on-device) or "hosted" (third-party server)
    actions: tuple
    enabled: bool = True
    hosted_opt_in: bool = False  # user explicitly allowed private data out

    def __post_init__(self):
        if self.locality not in LOCALITIES:
            raise ValueError(f"unknown locality {self.locality!r}")


@dataclass
class Plan:
    connector: str
    action: str
    verdict: str  # "run" | "confirm" | "blocked"
    reason: str
    receipt: dict = field(default_factory=dict)


class Gateway:
    """Meta-tools over every registered connector."""

    def __init__(self, connectors=()):
        self._connectors = {}
        for c in connectors:
            self.register(c)

    def register(self, connector):
        if connector.name in self._connectors:
            raise ValueError(f"duplicate connector {connector.name!r}")
        self._connectors[connector.name] = connector

    # Meta-tool 1: discover — find actions by plain words, enabled only.
    def discover(self, query):
        words = set(query.lower().split())
        hits = []
        for c in self._connectors.values():
            if not c.enabled:
                continue
            for a in c.actions:
                hay = f"{c.name} {a.name} {a.summary}".lower()
                score = sum(1 for w in words if w in hay)
                if score:
                    hits.append((score, c.name, a))
        hits.sort(key=lambda h: (-h[0], h[1], h[2].name))
        return [{"connector": n, "action": a.name, "risk": a.risk,
                 "summary": a.summary} for _, n, a in hits]

    # Meta-tool 2: plan — the gate. Voice never sends/deletes alone;
    # private work never leaves the device without explicit opt-in.
    def plan(self, connector_name, action_name, *, source="typed",
             private=False, ears_confidence=None):
        c = self._connectors.get(connector_name)
        if c is None or not c.enabled:
            return Plan(connector_name, action_name, "blocked",
                        "connector missing or disabled")
        action = next((a for a in c.actions if a.name == action_name), None)
        if action is None:
            return Plan(connector_name, action_name, "blocked",
                        "unknown action")
        if source == "voice" and (ears_confidence is None
                                  or ears_confidence < 0.7):
            return Plan(connector_name, action_name, "confirm",
                        "ears not sure what was said — ask, don't act")
        if private and c.locality == "hosted" and not c.hosted_opt_in:
            return Plan(connector_name, action_name, "blocked",
                        "private work stays on-device; hosted connector "
                        "needs explicit opt-in")
        if action.risk in ("send", "delete"):
            if source == "voice":
                return Plan(connector_name, action_name, "confirm",
                            "voice alone never sends or deletes — "
                            "confirm on screen")
            return Plan(connector_name, action_name, "confirm",
                        f"{action.risk} needs a tap to confirm")
        if action.risk == "write":
            return Plan(connector_name, action_name, "confirm",
                        "write needs a tap to confirm")
        return Plan(connector_name, action_name, "run",
                    "read-only, safe to run")

    # Meta-tool 3: receipt — every executed plan leaves proof.
    def receipt(self, plan, *, ok, detail=""):
        plan.receipt = {"connector": plan.connector, "action": plan.action,
                        "verdict": plan.verdict, "ok": bool(ok),
                        "detail": detail}
        return plan.receipt
