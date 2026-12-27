"""Full agent harness: the software around a model that gets a task done.

Original slice completing the Dec 25 agent-anatomy ledger. A model alone
answers; this harness enforces, in code (never by prompt politeness):
  stops        step / cost / time budgets, user stop, tool error
  errors       retryable tool failures retried a bounded number of times,
               then the run stops honestly instead of looping forever
  verification finish() claims are refused without evidence a verifier
               accepts (CLAIM = PROOF); repeated bare claims stop the run
  permissions  tool allowlist + per-tool permission tier; write/dangerous
               tools can require explicit approval before they run
  cost         every model turn and tool call is metered in tokens;
               the run stops before the budget is exceeded, not after
  pattern gate deterministic holds on proposed actions (secret shapes,
               destructive commands, path escape) — no model in the gate
  observer     append-only event log; instincts carry confidence +
               evidence fields, auto-trusted only at >= 0.7 (manual,
               no daemon)
  gan loop     generator/critic rounds, bounded, for draft-then-check
               work (Santa-lite: critic must pass, rounds capped)
  team defaults planner / worker / reviewer roles with default budgets;
               the reviewer role cannot write
  click-path   receipt() emits the spine click-path receipt shape
               (tier/steps/token budget/sensitive_paths) so a finished
               run can be filed as proof, panels never counting

Pure stdlib, no network, no model calls: the model is any callable
(state) -> decision dict, so a scripted synthetic agent runs end to end
in tests and the same loop can front a real local model later.
ReAct pattern reference: Yao et al. 2022, arXiv:2210.03629.
Honest limits: this loop cannot make a weak model smart; reasoning
quality, tool-result truth, and long-horizon planning stay the model's
problem. What the harness guarantees is bounded, permitted, metered,
verified-or-honestly-stopped execution.
"""
from __future__ import annotations

import html
import re
import time
from dataclasses import dataclass, field

from agent_anatomy import AgentRun

STOPS = ("goal_met", "step_budget", "cost_budget", "time_budget",
         "tool_error", "user_stop", "unverified", "permission_denied",
         "needs_approval", "pattern_blocked", "model_error")

_SECRET = re.compile(
    r"(sk-[A-Za-z0-9]|gh[pousr]_[A-Za-z0-9]{8,}|AKIA[0-9A-Z]{16}|"
    r"-----BEGIN|api[ _-]?key\s*[:=]|password\s*[:=]|bearer\s+[A-Za-z0-9._-]{8,})",
    re.I)
_DESTRUCTIVE = re.compile(
    r"(rm\s+-rf|del\s+/[sq]|format\s+[a-z]:|mkfs|dd\s+if=|"
    r"curl[^|]*\|\s*(sh|bash)|wget[^|]*\|\s*(sh|bash)|shutdown|reboot)",
    re.I)


class ToolError(Exception):
    """Tool failure; retryable=True gets bounded retries, else stop."""

    def __init__(self, message, retryable=False):
        super().__init__(message)
        self.retryable = retryable


@dataclass
class ToolSpec:
    name: str
    fn: object                       # callable(args: dict) -> str observation
    permission: str = "read"         # read | write | dangerous
    cost_tokens: int = 50            # metered per call

    def __post_init__(self):
        if self.permission not in ("read", "write", "dangerous"):
            raise ValueError(f"unknown permission {self.permission!r}")
        if self.cost_tokens < 0:
            raise ValueError("cost_tokens must be >= 0")


@dataclass
class Policy:
    max_steps: int = 8
    max_cost_tokens: int = 4000
    model_turn_tokens: int = 200     # metered per model decision
    max_seconds: float = 120.0
    max_retries: int = 2             # per tool call, retryable errors only
    max_verify_fails: int = 2
    max_pattern_holds: int = 2
    allowed_tools: object = None     # None = every registered tool
    approval_for: tuple = ("dangerous",)   # permission tiers needing a yes

    def __post_init__(self):
        for name in ("max_steps", "max_cost_tokens", "model_turn_tokens"):
            if getattr(self, name) < 1:
                raise ValueError(f"{name} must be >= 1")
        if self.max_seconds <= 0 or self.max_retries < 0:
            raise ValueError("max_seconds must be > 0, max_retries >= 0")


TEAM_DEFAULTS = {
    # role -> (policy overrides, may_write). Reviewer can never write:
    # the checker must not be able to quietly fix (or break) the work.
    "planner": ({"max_steps": 4, "max_cost_tokens": 1500}, False),
    "worker": ({"max_steps": 12, "max_cost_tokens": 6000}, True),
    "reviewer": ({"max_steps": 6, "max_cost_tokens": 2500}, False),
}


def policy_for_role(role, **overrides):
    if role not in TEAM_DEFAULTS:
        raise ValueError(f"unknown role {role!r}; roles: {sorted(TEAM_DEFAULTS)}")
    base, _may_write = TEAM_DEFAULTS[role]
    return Policy(**{**base, **overrides})


def role_may_write(role):
    return TEAM_DEFAULTS[role][1]


def pattern_gate(tool, args):
    """Deterministic holds on a proposed action. Empty list = pass."""
    holds, text = [], f"{tool} {args!r}"
    if _SECRET.search(text):
        holds.append("secret-like value in action; secrets never enter a run")
    if _DESTRUCTIVE.search(text):
        holds.append("destructive command pattern held for a human")
    def strings(v):
        if isinstance(v, str):
            yield v
        elif isinstance(v, dict):
            for x in v.values():
                yield from strings(x)
        elif isinstance(v, (list, tuple)):
            for x in v:
                yield from strings(x)
    if any("../" in s or "..\\" in s for s in strings(args or {})):
        holds.append("path escape (../) held")
    return holds


@dataclass
class Observer:
    """Append-only event log + manual instincts (confidence + evidence)."""
    events: list = field(default_factory=list)
    instincts: list = field(default_factory=list)

    def log(self, kind, detail):
        self.events.append({"kind": kind, "detail": str(detail)[:200]})

    def instinct(self, note, confidence, evidence):
        if not 0.0 <= confidence <= 1.0:
            raise ValueError("confidence must be 0..1")
        if confidence >= 0.7 and not str(evidence).strip():
            raise ValueError("trusted instinct (>=0.7) needs evidence")
        entry = {"note": note, "confidence": confidence,
                 "evidence": evidence, "trusted": confidence >= 0.7}
        self.instincts.append(entry)
        return entry

    def summary(self):
        kinds = {}
        for e in self.events:
            kinds[e["kind"]] = kinds.get(e["kind"], 0) + 1
        return {"events": len(self.events), "by_kind": kinds,
                "instincts": len(self.instincts),
                "trusted_instincts": sum(1 for i in self.instincts if i["trusted"])}


def gan_loop(generate, critique, max_rounds=3):
    """Generator/critic: revise until the critic passes or rounds run out.

    generate(feedback_or_None) -> draft; critique(draft) -> (ok, feedback).
    Returns (draft, rounds_used, passed). Bounded by construction.
    """
    if max_rounds < 1:
        raise ValueError("max_rounds must be >= 1")
    feedback, draft = None, None
    for round_no in range(1, max_rounds + 1):
        draft = generate(feedback)
        ok, feedback = critique(draft)
        if ok:
            return draft, round_no, True
    return draft, max_rounds, False


class AgentHarness:
    """ReAct loop with enforced stops/permissions/cost/verification."""

    def __init__(self, tools, policy=None, role="worker", approver=None,
                 verifier=None, clock=time.monotonic):
        if role not in TEAM_DEFAULTS:
            raise ValueError(f"unknown role {role!r}; roles: {sorted(TEAM_DEFAULTS)}")
        names = [t.name for t in tools]
        if len(names) != len(set(names)):
            raise ValueError(f"duplicate tool names: {sorted(names)}")
        self.tools = {t.name: t for t in tools}
        self.policy = policy or policy_for_role(role)
        self.role = role
        self.approver = approver      # callable(tool, args) -> bool
        self.verifier = verifier      # callable(claim, evidence, run) -> bool
        self.clock = clock
        self.observer = Observer()
        self.cost_tokens = 0
        self.run = None

    def _charge(self, tokens):
        if self.cost_tokens + tokens > self.policy.max_cost_tokens:
            return False          # stop BEFORE overrun; receipt never lies
        self.cost_tokens += tokens
        return True

    def run_goal(self, goal, model, stop_flag=None):
        """model(state) -> {"reason","tool","args"} or {"finish","evidence"}."""
        p = self.policy
        self.run = AgentRun(goal, max_steps=p.max_steps)
        self.cost_tokens = 0
        started = self.clock()
        verify_fails = pattern_holds = 0
        state = {"goal": goal, "steps": [], "feedback": None}

        def stop(reason):
            self.run.stop = reason
            self.observer.log("stop", reason)
            return self.receipt()

        while True:
            if stop_flag is not None and stop_flag():
                return stop("user_stop")
            if self.clock() - started > p.max_seconds:
                return stop("time_budget")
            if len(self.run.steps) >= p.max_steps:
                return stop("step_budget")
            if not self._charge(p.model_turn_tokens):
                return stop("cost_budget")
            try:
                decision = model(state)
            except Exception as exc:            # model blew up: honest stop
                self.observer.log("model_error", exc)
                return stop("model_error")
            if not isinstance(decision, dict):
                self.observer.log("model_error", "decision not a dict")
                return stop("model_error")

            if "finish" in decision:
                claim, evidence = decision["finish"], decision.get("evidence", "")
                try:
                    cited = any(s.observation and s.observation in str(evidence)
                                for s in self.run.steps)
                    ok = bool(str(evidence).strip()) and (
                        self.verifier(claim, evidence, self.run)
                        if self.verifier else cited)
                except Exception as exc:    # broken verifier never passes
                    self.observer.log("verify_error", exc)
                    ok = False
                self.observer.log("verify", f"{claim!r} evidence={bool(evidence)} ok={ok}")
                if ok:
                    self.run.verified = True
                    return stop("goal_met")
                verify_fails += 1
                state["feedback"] = ("finish refused: claim needs evidence "
                                     "the verifier accepts")
                if verify_fails > p.max_verify_fails:
                    return stop("unverified")
                continue

            tool_name = decision.get("tool", "")
            args = decision.get("args") or {}
            if not isinstance(args, dict):
                self.observer.log("model_error", "args not a dict")
                return stop("model_error")
            reason = str(decision.get("reason", ""))[:200]
            spec = self.tools.get(tool_name)
            if spec is None or (p.allowed_tools is not None
                                and tool_name not in p.allowed_tools):
                self.observer.log("permission_denied", tool_name)
                return stop("permission_denied")
            if spec.permission != "read" and not role_may_write(self.role):
                self.observer.log("permission_denied",
                                  f"{self.role} may not {spec.permission} via {tool_name}")
                return stop("permission_denied")
            holds = pattern_gate(tool_name, args)
            if holds:
                pattern_holds += 1
                self.observer.log("pattern_hold", "; ".join(holds))
                state["feedback"] = "held by pattern gate: " + "; ".join(holds)
                if pattern_holds > p.max_pattern_holds:
                    return stop("pattern_blocked")
                continue
            if spec.permission in p.approval_for:
                try:
                    approved = bool(self.approver
                                    and self.approver(tool_name, args))
                except Exception as exc:    # approver crash = not approved
                    self.observer.log("approval_error", exc)
                    approved = False
                self.observer.log("approval", f"{tool_name} approved={approved}")
                if not approved:
                    return stop("needs_approval")
            if not self._charge(spec.cost_tokens):
                return stop("cost_budget")

            observation, ok, attempt = "", False, 0
            while True:
                attempt += 1
                try:
                    observation, ok = str(spec.fn(args)), True
                    break
                except ToolError as exc:
                    observation = f"tool error: {exc}"
                    if exc.retryable and attempt <= p.max_retries:
                        self.observer.log("retry", f"{tool_name} attempt {attempt}")
                        if not self._charge(spec.cost_tokens):
                            return stop("cost_budget")
                        continue
                    break
                except Exception as exc:        # unknown tool bug = stop
                    observation = f"tool error: {exc}"
                    break
            self.run.steps.append(_step(reason, tool_name, observation, ok))
            state["steps"] = [vars(s) for s in self.run.steps]
            state["feedback"] = None if ok else observation
            self.observer.log("act", f"{tool_name} ok={ok} attempts={attempt}")
            if not ok:
                return stop("tool_error")

    def receipt(self):
        """Run receipt + spine click-path receipt shape for filing proof."""
        run = self.run
        steps = [{"action": f"step {i}: {s.tool}",
                  "expected": s.reason or "tool returns an observation",
                  "observed": s.observation[:200],
                  "evidence": "shared/agent-anatomy/harness.py",
                  "surface": "desktop",
                  "verdict": "pass" if s.ok else "fail"}
                 for i, s in enumerate(run.steps, 1)]
        # Honest steps only: never pad a receipt to pass a gate
        # (CLAIM = PROOF; a short run files a short receipt).
        return {
            "goal": run.goal, "stop": run.stop, "verified": run.verified,
            "steps": [vars(s) for s in run.steps],
            "cost_tokens": self.cost_tokens,
            "cost_budget_tokens": self.policy.max_cost_tokens,
            "observer": self.observer.summary(),
            "click_path": {
                "app": "AnF", "tier": "slice", "ui": False,
                "journey": f"synthetic agent run: {run.goal}",
                "token_budget": self.policy.max_cost_tokens,
                "tokens_used": self.cost_tokens,
                "sensitive_paths": [], "steps": steps,
            },
        }


def _step(reason, tool, observation, ok):
    from agent_anatomy import Step
    return Step(reason, tool, observation, ok)


# --- Runnable synthetic agent: scripted model, fake tools, real harness ---

def synthetic_demo():
    """Weather -> reminder -> verified finish, end to end, with receipt."""
    calls = {"weather": 0}

    def weather(args):
        calls["weather"] += 1
        if calls["weather"] == 1:
            raise ToolError("forecast service busy", retryable=True)
        return "rain likely tomorrow"

    def calendar(args):
        return f"reminder saved: {args.get('text', '')}"

    harness = AgentHarness(
        [ToolSpec("weather", weather, "read", 40),
         ToolSpec("calendar", calendar, "write", 60)],
        policy=Policy(max_steps=6, max_cost_tokens=2000,
                      approval_for=("dangerous",)),
        verifier=lambda claim, evidence, run: "reminder saved" in evidence)
    script = iter([
        {"reason": "need the forecast first", "tool": "weather", "args": {}},
        {"reason": "rain likely, so a reminder is needed", "tool": "calendar",
         "args": {"text": "take an umbrella"}},
        {"finish": "umbrella reminder set",
         "evidence": "calendar observation: reminder saved: take an umbrella"},
    ])
    return harness, harness.run_goal(
        "umbrella reminder if it rains", lambda state: next(script))


def render_receipt_html(receipt):
    rows = "".join(
        f"<li><b>Reason</b> {html.escape(s['reason'])}<br>"
        f"<b>Act</b> {html.escape(s['tool'])}<br>"
        f"<b>Observe</b> {html.escape(s['observation'])}</li>"
        for s in receipt["steps"])
    return f"""<!doctype html><html><head><meta charset=utf-8>
<meta name=viewport content="width=device-width,initial-scale=1">
<title>Agent harness run</title><style>
body{{font-family:system-ui;background:#0c1f16;color:#f3ead2;margin:0;padding:24px}}
.card{{max-width:640px;margin:auto;background:#123324;border:1px solid #c9a227;border-radius:16px;padding:20px}}
li{{margin:10px 0}} small{{color:#b9cdbd}}
</style></head><body><div class=card>
<p><b>Agent = model + harness</b> <small>(tools + loop + memory + gates)</small></p>
<p>Goal: {html.escape(receipt['goal'])}</p><ol>{rows}</ol>
<p><small>Stop: {html.escape(receipt['stop'])} · verified: {receipt['verified']}
· cost {receipt['cost_tokens']}/{receipt['cost_budget_tokens']} tokens
· observer events {receipt['observer']['events']}</small></p>
</div></body></html>"""


if __name__ == "__main__":
    _h, receipt = synthetic_demo()
    for line in _h.run.trace_lines():
        print(line)
    print(f"cost {receipt['cost_tokens']}/{receipt['cost_budget_tokens']} "
          f"tokens, observer {receipt['observer']}")
