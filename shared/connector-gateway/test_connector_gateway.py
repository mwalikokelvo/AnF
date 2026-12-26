import unittest

from connector_gateway import Action, Connector, Gateway


def make():
    return Gateway([
        Connector("mail", "hosted", (
            Action("search", "read", "search mail messages"),
            Action("send", "send", "send a mail message"),
        )),
        Connector("notes", "local", (
            Action("search", "read", "search notes"),
            Action("delete", "delete", "delete a note"),
        )),
        Connector("off", "local", (
            Action("search", "read", "search off"),
        ), enabled=False),
    ])


class GatewayTests(unittest.TestCase):
    def test_discover_ranks_and_skips_disabled(self):
        hits = make().discover("search mail")
        self.assertEqual(hits[0]["connector"], "mail")
        self.assertNotIn("off", [h["connector"] for h in hits])

    def test_read_runs(self):
        p = make().plan("notes", "search")
        self.assertEqual(p.verdict, "run")

    def test_voice_never_sends_alone(self):
        p = make().plan("mail", "send", source="voice", ears_confidence=0.99)
        self.assertEqual(p.verdict, "confirm")

    def test_low_ears_confidence_asks_first(self):
        p = make().plan("notes", "search", source="voice",
                        ears_confidence=0.4)
        self.assertEqual(p.verdict, "confirm")

    def test_private_blocked_from_hosted_without_opt_in(self):
        p = make().plan("mail", "search", private=True)
        self.assertEqual(p.verdict, "blocked")

    def test_private_ok_on_local(self):
        p = make().plan("notes", "search", private=True)
        self.assertEqual(p.verdict, "run")

    def test_unknown_blocked_and_receipt(self):
        g = make()
        p = g.plan("nope", "search")
        self.assertEqual(p.verdict, "blocked")
        r = g.receipt(g.plan("notes", "search"), ok=True, detail="3 hits")
        self.assertTrue(r["ok"])
        self.assertEqual(r["detail"], "3 hits")


if __name__ == "__main__":
    unittest.main()
