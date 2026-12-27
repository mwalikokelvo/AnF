"""Agent anatomy: goal + reason/act/observe trace + memory chips.

Original core inspired by the public ReAct pattern (Yao et al., 2022):
a model alone answers; a harness (tools + loop + step memory) finishes.
Pure stdlib, no network, no model calls — the ledger a UI can render.
"""
import html
from dataclasses import dataclass, field

STOPS = ("goal_met", "step_budget", "tool_error", "user_stop", "unverified")

@dataclass
class Step:
    reason: str
    tool: str
    observation: str
    ok: bool = True

@dataclass
class AgentRun:
    goal: str
    max_steps: int = 8
    steps: list = field(default_factory=list)
    verified: bool = False
    stop: str = ""

    def __post_init__(self):
        if not str(self.goal).strip():
            raise ValueError("goal must not be empty")
        if self.max_steps < 1:
            raise ValueError("max_steps must be >= 1")

    def record(self, reason, tool, observation, ok=True):
        if self.stop:
            raise ValueError(f"run already stopped: {self.stop}")
        if len(self.steps) >= self.max_steps:
            self.stop = "step_budget"
            raise ValueError("step budget reached")
        self.steps.append(Step(reason, tool, observation, ok))
        if not ok:
            self.stop = "tool_error"
        return self.steps[-1]

    def finish(self, verified):
        """Done requires a verification observation, never a bare claim."""
        if self.stop:
            return self.stop
        if not verified:
            self.stop = "unverified"
        else:
            self.verified = True
            self.stop = "goal_met"
        return self.stop

    def memory_chips(self):
        chips = []
        for s in self.steps:
            chips.append(f"{s.tool}: {s.observation}"[:60])
        return chips

    def trace_lines(self):
        lines = [f"GOAL {'[x]' if self.stop=='goal_met' else '[ ]'} {self.goal}"]
        for i, s in enumerate(self.steps, 1):
            lines.append(f"{i}. REASON {s.reason} -> ACT {s.tool} -> OBSERVE {s.observation}")
        lines.append(f"STOP {self.stop or 'running'} ({len(self.steps)}/{self.max_steps} steps, verified={self.verified})")
        return lines

def render_html(run):
    chips = "".join(f"<span class=chip>{html.escape(c)}</span>" for c in run.memory_chips())
    rows = "".join(
        f"<li><b>Reason</b> {html.escape(s.reason)}<br><b>Act</b> {html.escape(s.tool)}<br><b>Observe</b> {html.escape(s.observation)}</li>"
        for s in run.steps)
    done = "checked" if run.stop == "goal_met" else ""
    return f"""<!doctype html><html><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>How an agent works</title><style>
body{{font-family:system-ui;background:#0c1f16;color:#f3ead2;margin:0;padding:24px}}
.card{{max-width:640px;margin:auto;background:#123324;border:1px solid #c9a227;border-radius:16px;padding:20px}}
.goal{{border:1px solid #c9a227;border-radius:999px;padding:8px 14px;display:inline-block}}
.chip{{display:inline-block;border:1px solid #7fae8f;border-radius:8px;padding:4px 8px;margin:3px;font-size:13px}}
li{{margin:10px 0}} .eq{{font-size:20px}} small{{color:#b9cdbd}}
</style></head><body><div class=card>
<p class=eq>Agent = model + harness <small>(tools + loop + memory)</small></p>
<p class=goal>{'✓' if done else '○'} Goal: {html.escape(run.goal)}</p>
<ol>{rows}</ol><p>Memory so far:<br>{chips}</p>
<p><small>Stop: {run.stop or 'running'} · {len(run.steps)}/{run.max_steps} steps · verified: {run.verified}</small></p>
</div></body></html>"""

def demo_run():
    r = AgentRun("umbrella reminder if it rains")
    r.record("need the forecast", "weather", "rain likely tomorrow")
    r.record("rain likely, so a reminder is needed", "calendar", "reminder saved")
    r.finish(verified=True)
    return r

if __name__ == "__main__":
    print("\n".join(demo_run().trace_lines()))
