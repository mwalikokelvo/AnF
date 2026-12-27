from agent_anatomy import AgentRun, demo_run, render_html
try:
    import pytest
except ImportError:  # plain-assert runner on VMs without pytest
    class _Pytest:
        @staticmethod
        def raises(exc):
            import contextlib
            @contextlib.contextmanager
            def cm():
                try:
                    yield
                except exc:
                    return
                raise AssertionError(f"{exc} not raised")
            return cm()
    pytest = _Pytest()

def test_demo_goal_met_and_chips():
    r = demo_run()
    assert r.stop == "goal_met" and r.verified
    assert len(r.memory_chips()) == 2
    assert "GOAL [x]" in r.trace_lines()[0]

def test_unverified_finish_is_not_done():
    r = AgentRun("g"); r.record("r", "t", "o")
    assert r.finish(verified=False) == "unverified"

def test_budget_and_error_stops():
    r = AgentRun("g", max_steps=1); r.record("r", "t", "o")
    with pytest.raises(ValueError): r.record("r", "t", "o")
    assert r.stop == "step_budget"
    r2 = AgentRun("g"); r2.record("r", "t", "boom", ok=False)
    assert r2.stop == "tool_error"

def test_html_shows_goal_loop_memory():
    h = render_html(demo_run())
    for s in ("Agent = model + harness", "umbrella", "Reason", "Observe", "Memory so far"):
        assert s in h


def test_html_mobile_viewport_and_goal_validation():
    assert "viewport" in render_html(demo_run())
    with pytest.raises(ValueError):
        AgentRun("  ")
