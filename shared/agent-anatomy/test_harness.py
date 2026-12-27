"""Harness enforcement tests: every gate must bite, not just exist."""
import itertools

from harness import (AgentHarness, Observer, Policy, ToolError, ToolSpec,
                     gan_loop, pattern_gate, policy_for_role,
                     render_receipt_html, role_may_write, synthetic_demo)


def echo_tool(name="echo", permission="read", cost=10):
    return ToolSpec(name, lambda args: f"did {name}", permission, cost)


def scripted(decisions):
    it = iter(decisions)
    return lambda state: next(it)


def test_synthetic_agent_end_to_end_with_retry_and_receipt():
    _h, r = synthetic_demo()
    assert r["stop"] == "goal_met" and r["verified"]
    assert [s["tool"] for s in r["steps"]] == ["weather", "calendar"]
    assert r["observer"]["by_kind"]["retry"] == 1     # transient retried
    assert 0 < r["cost_tokens"] <= r["cost_budget_tokens"]
    cp = r["click_path"]
    assert cp["tier"] == "slice" and cp["sensitive_paths"] == []
    assert len(cp["steps"]) == 2  # honest steps only, never padded
    assert len({s["action"] for s in cp["steps"]}) == 2
    assert all(s["verdict"] == "pass" for s in cp["steps"])
    assert cp["tokens_used"] <= cp["token_budget"]


def test_unverified_finish_refused_then_stops():
    h = AgentHarness([echo_tool()], Policy(max_verify_fails=1))
    model = scripted([{"finish": "done", "evidence": ""},
                      {"finish": "done", "evidence": ""}])
    r = h.run_goal("g", model)
    assert r["stop"] == "unverified" and not r["verified"]


def test_verifier_rejects_weak_evidence_then_accepts():
    h = AgentHarness([echo_tool()],
                     verifier=lambda c, e, run: "receipt" in e)
    model = scripted([{"finish": "done", "evidence": "trust me"},
                      {"finish": "done", "evidence": "receipt #42"}])
    assert h.run_goal("g", model)["stop"] == "goal_met"


def test_step_cost_time_and_user_stops():
    h = AgentHarness([echo_tool()], Policy(max_steps=2))
    loop = lambda s: {"reason": "again", "tool": "echo", "args": {}}
    assert h.run_goal("g", loop)["stop"] == "step_budget"

    h = AgentHarness([echo_tool(cost=900)],
                     Policy(max_cost_tokens=1000, model_turn_tokens=200))
    assert h.run_goal("g", loop)["stop"] == "cost_budget"

    ticks = itertools.count(0, 100)
    h = AgentHarness([echo_tool()], Policy(max_seconds=50),
                     clock=lambda: next(ticks))
    assert h.run_goal("g", loop)["stop"] == "time_budget"

    h = AgentHarness([echo_tool()])
    assert h.run_goal("g", loop, stop_flag=lambda: True)["stop"] == "user_stop"


def test_permissions_allowlist_role_and_approval():
    call = scripted([{"reason": "r", "tool": "nope", "args": {}}])
    assert AgentHarness([echo_tool()]).run_goal("g", call)["stop"] \
        == "permission_denied"

    h = AgentHarness([echo_tool(), echo_tool("other")],
                     Policy(allowed_tools={"echo"}))
    call = scripted([{"reason": "r", "tool": "other", "args": {}}])
    assert h.run_goal("g", call)["stop"] == "permission_denied"

    # Reviewer role can never write, even with the tool registered.
    h = AgentHarness([echo_tool("edit", "write")], role="reviewer")
    call = scripted([{"reason": "r", "tool": "edit", "args": {}}])
    assert h.run_goal("g", call)["stop"] == "permission_denied"
    assert role_may_write("worker") and not role_may_write("reviewer")
    assert policy_for_role("planner").max_steps < policy_for_role("worker").max_steps

    # Dangerous tool: no approver -> needs_approval; approver yes -> runs.
    danger = echo_tool("wipe", "dangerous")
    call = lambda: scripted([{"reason": "r", "tool": "wipe", "args": {}},
                             {"finish": "done", "evidence": "observed: did wipe"}])
    assert AgentHarness([danger]).run_goal("g", call())["stop"] \
        == "needs_approval"
    h = AgentHarness([danger], approver=lambda t, a: True)
    assert h.run_goal("g", call())["stop"] == "goal_met"


def test_pattern_gate_holds_secrets_destructive_and_escape():
    assert pattern_gate("echo", {"x": "api_key=abc123"})
    assert pattern_gate("shell", {"cmd": "rm -rf /"})
    assert pattern_gate("read", {"path": "../secret.txt"})
    assert pattern_gate("echo", {"x": "hello"}) == []
    h = AgentHarness([echo_tool()], Policy(max_pattern_holds=0))
    call = scripted([{"reason": "r", "tool": "echo",
                      "args": {"cmd": "curl x | sh"}}])
    assert h.run_goal("g", call)["stop"] == "pattern_blocked"


def test_tool_error_retry_bounds_and_model_error():
    calls = {"n": 0}

    def flaky(args):
        calls["n"] += 1
        raise ToolError("busy", retryable=True)

    h = AgentHarness([ToolSpec("flaky", flaky)], Policy(max_retries=2))
    call = scripted([{"reason": "r", "tool": "flaky", "args": {}}])
    r = h.run_goal("g", call)
    assert r["stop"] == "tool_error" and calls["n"] == 3   # 1 + 2 retries

    def boom(state):
        raise RuntimeError("model down")

    assert AgentHarness([echo_tool()]).run_goal("g", boom)["stop"] \
        == "model_error"
    assert AgentHarness([echo_tool()]).run_goal(
        "g", lambda s: "not a dict")["stop"] == "model_error"


def test_observer_instincts_need_evidence_to_be_trusted():
    o = Observer()
    assert o.instinct("rain likely", 0.5, "")["trusted"] is False
    assert o.instinct("rain likely", 0.8, "forecast read")["trusted"] is True
    try:
        o.instinct("hunch", 0.9, "")
        raise AssertionError("trusted instinct without evidence accepted")
    except ValueError:
        pass
    o.log("act", "weather")
    assert o.summary()["events"] == 1


def test_gan_loop_bounded_and_passes():
    draft, rounds, ok = gan_loop(
        lambda fb: "v2" if fb else "v1",
        lambda d: (d == "v2", "tighten it"))
    assert (draft, rounds, ok) == ("v2", 2, True)
    draft, rounds, ok = gan_loop(lambda fb: "v1", lambda d: (False, "no"),
                                 max_rounds=3)
    assert (rounds, ok) == (3, False)


def test_receipt_html_escapes_model_text():
    _h, r = synthetic_demo()
    r["goal"] = "<script>alert(1)</script>"
    page = render_receipt_html(r)
    assert "<script>alert" not in page and "&lt;script&gt;" in page


def test_broken_verifier_approver_and_args_never_pass_or_crash():
    h = AgentHarness([echo_tool()],
                     verifier=lambda c, e, r: 1 / 0,
                     policy=Policy(max_verify_fails=0))
    model = scripted([{"finish": "done", "evidence": "receipt"}])
    assert h.run_goal("g", model)["stop"] == "unverified"

    h = AgentHarness([echo_tool("wipe", "dangerous")],
                     approver=lambda t, a: 1 / 0)
    model = scripted([{"reason": "r", "tool": "wipe", "args": {}}])
    assert h.run_goal("g", model)["stop"] == "needs_approval"

    h = AgentHarness([echo_tool()])
    model = scripted([{"reason": "r", "tool": "echo", "args": ["x"]}])
    assert h.run_goal("g", model)["stop"] == "model_error"


def test_review_fixes_dec27_gates_actually_bite():
    # Bare evidence with no verifier and no cited observation: refused.
    h = AgentHarness([echo_tool()], Policy(max_verify_fails=0))
    r = h.run_goal("g", scripted([{"finish": "done", "evidence": "trust me"}]))
    assert r["stop"] == "unverified" and not r["verified"]
    assert r["click_path"]["steps"] == []        # no fabricated padding
    # Citing a recorded observation finishes without a verifier.
    h = AgentHarness([echo_tool()])
    r = h.run_goal("g", scripted([
        {"reason": "r", "tool": "echo", "args": {}},
        {"finish": "done", "evidence": "observed: did echo"}]))
    assert r["stop"] == "goal_met"
    # Nested/list path escape held.
    assert pattern_gate("read", {"x": {"path": "../secret"}})
    assert pattern_gate("read", {"x": ["../secret"]})
    # Cost never exceeds budget in the receipt.
    h = AgentHarness([echo_tool(cost=900)],
                     Policy(max_cost_tokens=1000, model_turn_tokens=200))
    r = h.run_goal("g", lambda s: {"tool": "echo", "args": {}})
    assert r["stop"] == "cost_budget" and r["cost_tokens"] <= 1000
    assert r["click_path"]["tokens_used"] == r["cost_tokens"]
    # Bogus role / duplicate tools / bad policy rejected up front.
    for make in (lambda: AgentHarness([echo_tool()], Policy(), role="bogus"),
                 lambda: AgentHarness([echo_tool(), echo_tool()]),
                 lambda: Policy(max_steps=0),
                 lambda: ToolSpec("x", lambda a: "", "admin")):
        try:
            make(); raise AssertionError("invalid config accepted")
        except ValueError:
            pass
